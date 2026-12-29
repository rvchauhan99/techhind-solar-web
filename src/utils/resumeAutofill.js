/**
 * Reads name, email and mobile out of a resume, fully in the browser (no API call, no server load).
 * The file type is taken from its first bytes, because job portals often save HTML or RTF as ".doc".
 * Scanned (image only) resumes hold no text, so nothing is found in them.
 */

const MAX_PDF_PAGES = 5;
const MAX_XML_CHARS = 5_000_000;

/* ---------------------------------- text readers ---------------------------------- */
// Each reader returns { lines: [{ text, size }], links: [] }. `size` is the font size where known.

const toLines = (text) => text.split(/\r\n|[\r\n\u000b\u000c]/).map((t) => ({ text: t, size: 0 }));

async function readPdf(buf) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  if (typeof window !== "undefined") {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  }
  const task = pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, verbosity: 0 });
  try {
    const pdf = await task.promise;
    const lines = [];
    const links = [];
    for (let n = 1; n <= Math.min(pdf.numPages, MAX_PDF_PAGES); n += 1) {
      const page = await pdf.getPage(n);
      const [content, annotations] = await Promise.all([page.getTextContent(), page.getAnnotations()]);
      annotations.forEach((a) => links.push(a.url || a.unsafeUrl || ""));
      let line = null;
      let last = null;
      for (const item of content.items) {
        if (!item.str) continue;
        const size = Math.hypot(item.transform[2], item.transform[3]) || item.height;
        const [x, y] = [item.transform[4], item.transform[5]];
        const gap = last ? x - last.end : 0;
        // A new line, or text placed to the left of the previous piece (another column)
        if (!line || Math.abs(y - last.y) > size * 0.5 || gap < -size) {
          line = { text: "", size: 0 };
          lines.push(line);
        } else if (gap > size * 1.5) {
          line.text += "\t";
        } else if (gap > size * 0.15 && !/\s$/.test(line.text)) {
          line.text += " ";
        }
        // A wide blank is a gap between columns, or between the words of L E T T E R   S P A C E D text
        line.text += !item.str.trim() && item.width > size ? "\t" : item.str;
        if (item.str.trim()) line.size = Math.max(line.size, size);
        last = { y, end: x + item.width };
      }
    }
    return { lines, links };
  } finally {
    task.destroy();
  }
}

/** The named parts of a zip file (a .docx is a zip). Sizes come from its central directory. */
async function unzip(buf, wanted) {
  const view = new DataView(buf);
  let end = buf.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error("Not a zip file");
  const parts = {};
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i -= 1) {
    const nameLength = view.getUint16(at + 28, true);
    const name = new TextDecoder().decode(new Uint8Array(buf, at + 46, nameLength));
    if (wanted.test(name)) {
      const local = view.getUint32(at + 42, true);
      const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      let stream = new Blob([new Uint8Array(buf, start, view.getUint32(at + 20, true))]).stream();
      if (view.getUint16(at + 10, true) === 8) stream = stream.pipeThrough(new DecompressionStream("deflate-raw"));
      const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
      let text = "";
      while (text.length < MAX_XML_CHARS) {
        const { done, value } = await reader.read();
        if (done) break;
        text += value;
      }
      reader.cancel().catch(() => {});
      parts[name] = text;
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return parts;
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decodeEntities = (s) =>
  s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+));/gi, (all, hex, dec, name) => {
    if (name) return ENTITIES[name.toLowerCase()] ?? " ";
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : " ";
  });

async function readDocx(buf) {
  const parts = await unzip(buf, /^word\/(?:document|header\d*|footer\d*|_rels\/(?:document|header\d*)\.xml)\.(?:xml|rels)$/);
  const names = Object.keys(parts);
  const rank = (n) => (n.includes("header") ? 0 : n.includes("document") ? 1 : 2);
  const lines = [];
  names
    .filter((n) => n.endsWith(".xml"))
    .sort((a, b) => rank(a) - rank(b))
    .forEach((n) => {
      const xml = parts[n]
        .replace(/<mc:Fallback>[\s\S]*?<\/mc:Fallback>/g, "") // second copy of every text box
        .replace(/<w:instrText[^>]*>[\s\S]*?<\/w:instrText>/g, "")
        .replace(/<w:tabs>[\s\S]*?<\/w:tabs>/g, "");
      // A text box sits inside a paragraph, so split at paragraph starts as well as ends
      xml.split(/<\/w:p>|<w:p[ >]/).forEach((p) => {
        const size = Math.max(0, ...[...p.matchAll(/<w:sz w:val="(\d+)"/g)].map((m) => m[1] / 2), /<w:pStyle w:val="(?:Title|Heading1)"/.test(p) ? 20 : 0);
        const marked = p.replace(/<w:tab\/>/g, "\t").replace(/<w:(?:br|cr)[^>]*>/g, "\n");
        const text = marked.replace(/^[^<>]*>/, "").replace(/<[^>]*>/g, "");
        decodeEntities(text).split("\n").forEach((t) => lines.push({ text: t, size }));
      });
    });
  const links = names
    .filter((n) => n.endsWith(".rels"))
    .flatMap((n) => [...parts[n].matchAll(/Target="([^"]*)"/g)].map((m) => decodeEntities(m[1])));
  names.forEach((n) => {
    for (const m of decodeEntities(parts[n]).matchAll(/HYPERLINK\s+"([^"]{1,300})"/g)) links.push(m[1]);
  });
  return { lines, links };
}

/** Word 97-2003: the text is stored as plain runs, one or two bytes per character. */
function readDoc(buf) {
  const bytes = new Uint8Array(buf);
  const printable = (c) => c === 9 || c === 13 || c === 7 || c === 11 || (c >= 0x13 && c <= 0x15) || (c >= 32 && c !== 127);
  const decoder = new TextDecoder("windows-1252");
  let text = "";
  for (let i = 0; i < bytes.length; ) {
    let j = i;
    while (j + 1 < bytes.length && bytes[j + 1] === 0 && printable(bytes[j])) j += 2;
    if (j - i >= 12) {
      text += `${decoder.decode(bytes.subarray(i, j)).replace(/\0/g, "")}\r`;
      i = j;
      continue;
    }
    j = i;
    while (j < bytes.length && printable(bytes[j])) j += 1;
    if (j - i >= 6) text += `${decoder.decode(bytes.subarray(i, j))}\r`;
    i = Math.max(j, i + 1);
  }
  const links = [...text.matchAll(/HYPERLINK\s+"([^"]{1,300})"/g)].map((m) => m[1]);
  // \x13 field code \x14 shown text \x15; \x07 ends a table cell
  return { lines: toLines(text.replace(/\x13[^\x14\x15]{0,2000}\x14/g, "").replace(/[\x13-\x15]/g, "").replace(/\x07/g, "\r")), links };
}

function readRtf(raw) {
  const text = raw
    .replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|\*)(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g, "")
    .replace(/\\(?:par|line|cell|row)\b ?/g, "\n")
    .replace(/\\tab\b ?/g, "\t")
    .replace(/\\'([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\[a-z]+-?\d* ?/gi, "")
    .replace(/\\\r?\n/g, "\n")
    .replace(/[{}\\]/g, "");
  return { lines: toLines(text), links: [...raw.matchAll(/HYPERLINK\s+"([^"]{1,300})"/g)].map((m) => m[1]) };
}

function readHtml(raw) {
  const text = raw
    .replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/\s+/g, " ")
    .replace(/<(?:br|\/p|\/div|\/h\d|\/tr|\/td|\/li)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "");
  return { lines: toLines(decodeEntities(text)), links: [...raw.matchAll(/href="([^"]{1,300})"/gi)].map((m) => m[1]) };
}

async function readResume(file) {
  const buf = await file.arrayBuffer();
  const start = new TextDecoder("latin1").decode(buf.slice(0, 1024));
  if (start.includes("%PDF-")) return readPdf(buf);
  if (start.startsWith("PK")) return readDocx(buf);
  if (start.startsWith("\xd0\xcf\x11\xe0")) return readDoc(buf);
  if (start.startsWith("{\\rtf")) return readRtf(new TextDecoder("windows-1252").decode(buf));
  if (/<(?:!doctype|html|body)/i.test(start)) return readHtml(new TextDecoder().decode(buf));
  return { lines: [], links: [] };
}

/* ---------------------------------- finding details ---------------------------------- */

// Contact details of someone else
const OTHER_PERSON = /\b(?:references?|referees?|referred|father|mother|spouse|husband|wife|guardian|emergency|parents?)\b/i;
const OWN_HEADING =
  /^(?:contact|personal|address|career|objective|profile|summary|about|education|academic|qualification|experience|work|employment|skills?|languages?|hobbies|declaration)\b[^@\d]{0,30}$/i;
const NOT_A_PHONE = /\b(?:aadhaa?r|uidai?|account|a\/c|passport|pan)\b/i;
const EMAIL = /[A-Z0-9._%+-]{1,64}\s?@\s?[A-Z0-9-]{1,63}(?:\.[A-Z0-9-]{1,63}){0,4}\.[A-Z]{2,24}/gi;
// Indian mobile, however it is spaced: 9876543210, +91 98765 43210, 098250-12345, (+91) 99090 11223
const MOBILE = /(?<![\d+])(?:\+?\(?\+?(?:00)?91\)?[\s.-]*|0)?\(?([6-9](?:[\s.()-]{0,2}\d){9})(?!\d)/g;

const NOT_NAME_WORDS = new Set(
  `curriculum vitae resume cv bio data biodata profile summary objective career professional personal details information contact
  address email mail mobile phone education educational qualification qualifications experience work employment history skill skills
  technical key project projects language languages known hobbies interests declaration references reference certification
  certifications achievements strengths about me my date place birth gender nationality indian marital status married single male
  female engineer engineering developer manager management executive accountant accounts officer assistant senior junior supervisor
  technician electrician operator analyst consultant designer sales marketing human resource resources hr admin administrator lead
  leader head director associate coordinator specialist intern trainee fresher student teacher driver installer solar energy
  software site field business development customer service support computer university college school institute limited ltd pvt
  private company industries technologies solutions services bachelor master diploma commerce science arts road street nagar society
  india gujarat maharashtra rajasthan ahmedabad surat vadodara rajkot mumbai delhi pune gandhinagar english hindi gujarati
  microsoft office excel tally word page default paragraph font normal table list heading times roman arial calibri present current team the and of for with to in a an is i am`.split(/\s+/)
);

const TITLE = /^(?:(?:mr|mrs|ms|miss|dr|er|shri|smt|kum)\b\.?\s*)+/i;
const NAME_LABEL = /^(?:(?:full|candidate(?:'?s)?|applicant(?:'?s)?|my)\s+)?name(?:\s+in\s+full)?\s*(?:[:\-–—]+|\t|$)\s*/i;

// 079-26301234 or 079 2630 1234: an area code and a landline number, though it has ten digits like a mobile
const isLandline = (matched) => /^\(?0\d{2,3}\)?[\s.-]/.test(matched) || /^\(?\d{2}\)?[\s.-]\d{8}$/.test(matched);

const unspace = (s) =>
  /^\s*(?:\p{L}\.? ){2,}\p{L}?/u.test(s) && !/[^\s]{2}/.test(s) ? s.trim().split(/\s{2,}|\t/).map((w) => w.replace(/ /g, "")).join(" ") : s;

const clean = (s) => unspace(s).normalize("NFKC").replace(/[\u200b-\u200f\u00ad\ufeff]/g, "").replace(/[‘’]/g, "'").replace(/[^\S\t]+/g, " ").trim();

/** The words of a person's name, or null when the text is something else. */
function nameWords(raw, { labelled = false } = {}) {
  let text = raw.replace(/^(?:resume|curriculum vitae|cv|bio-?data)\s*(?:of|[:\-–—])\s*/i, "").split(/[\t|,:;(•/]/)[0].trim();
  text = text.replace(TITLE, "").replace(/\.(?=[A-Za-z]{2})/g, ". ").trim();
  // The form takes English letters only
  if (text.length > 50 || !/^[A-Za-z][A-Za-z .'-]*$/.test(text)) return null;
  const words = text.split(" ").filter((w) => /[A-Za-z]/.test(w));
  if (words.some((w) => w.length > 3 && !/[aeiouy]/i.test(w))) return null;
  if (!words.length || words.length > 5) return null;
  if (!labelled && words.some((w) => NOT_NAME_WORDS.has(w.toLowerCase().replace(/[.'-]+$/, "")))) return null;
  return words;
}

const properCase = (w) =>
  w === w.toUpperCase() || w === w.toLowerCase()
    ? w.toLowerCase().replace(/(^|[.'-])([a-z])/g, (_, before, letter) => before + letter.toUpperCase())
    : w;

/** Marks the lines that are about somebody else: a father's name, or anything under "References". */
function markOthers(lines) {
  let left = 0;
  return lines.map((line) => {
    if (/^(?:professional |personal )?(?:references?|referees?)\s*[:\-]?$/i.test(line.text)) left = 7;
    else if (left && OWN_HEADING.test(line.text)) left = 0;
    else if (left) left -= 1;
    return { ...line, other: left > 0 || OTHER_PERSON.test(line.text) };
  });
}

function findName(lines, email) {
  // "Name : Rahul Sharma", also when the value is in the next table cell
  for (let i = 0; i < lines.length; i += 1) {
    const label = !lines[i].other && lines[i].text.match(NAME_LABEL);
    if (!label) continue;
    const values = [lines[i].text.slice(label[0].length), lines[i + 1]?.text, lines[i + 2]?.text];
    const value = values.map((v) => (v || "").replace(/^[\s:\-–—]+/, "")).find(Boolean);
    const words = value && nameWords(value, { labelled: true });
    if (words) return words;
  }

  const mailbox = (email || "").split("@")[0].toLowerCase().replace(/[^a-z]/g, "");
  const biggest = Math.max(0, ...lines.slice(0, 60).map((l) => l.size));
  let best = null;
  lines.slice(0, 60).forEach((line, i) => {
    let words = line.other ? null : nameWords(line.text);
    if (!words) return;
    // First and last name on lines of their own, in the same large type
    const next = lines[i + 1];
    if (words.length === 1 && next && line.size && next.size === line.size && line.size >= biggest * 0.95) {
      const more = nameWords(next.text);
      if (more?.length === 1) words = [...words, ...more];
    }
    const inMailbox = words.filter((w) => w.length > 2 && mailbox.includes(w.toLowerCase().replace(/[^a-z]/g, ""))).length;
    if (words.length === 1 && !inMailbox) return;
    // All small letters is usually part of a sentence
    if (!inMailbox && words.some((w) => /^[a-z]/.test(w))) return;
    let score = inMailbox * 4 - Math.min(i, 20) * 0.3;
    if (biggest && line.size >= biggest * 0.95) score += 4;
    if (i > 12 && !inMailbox && line.size < biggest * 0.95) return;
    if (!best || score > best.score) best = { words, score };
  });
  return best?.words || null;
}

const tidyEmail = (e) =>
  e
    .replace(/\s/g, "")
    .replace(/(\.(?:com|in|org|net))[A-Z][a-z]+$/, "$1") // "…@gmail.comMobile"
    .replace(/^[._%+-]+/, "")
    .toLowerCase();

/** The match most likely to be the candidate's own: labelled first, someone else's last. */
function pickBest(found) {
  return found.sort((a, b) => b.score - a.score || a.at - b.at)[0]?.value;
}

export function findResumeDetails({ lines: rawLines, links = [] }) {
  const lines = markOthers(rawLines.map((l) => ({ ...l, text: clean(l.text) })).filter((l) => l.text));
  const emails = [];
  const mobiles = [];

  links.forEach((link) => {
    let url = link;
    try {
      url = decodeURIComponent(link);
    } catch (_) {
      /* keep as it is */
    }
    if (/^mailto:/i.test(url)) for (const m of url.slice(7).matchAll(EMAIL)) emails.push({ value: tidyEmail(m[0]), score: 0, at: 500 });
    if (/^(?:tel:|https?:\/\/(?:wa\.me|api\.whatsapp\.com)\/)/i.test(url)) {
      for (const m of url.replace(/^(?:tel:|\D*)/i, (p) => (url.startsWith("tel:") ? "" : p.replace(/\d/g, ""))).matchAll(/(?:91|0)?([6-9]\d{9})(?!\d)/g)) {
        mobiles.push({ value: m[1], score: 0, at: 500 });
      }
    }
  });

  lines.forEach(({ text, other: isOther }, at) => {
    const other = isOther ? -10 : 0;
    for (const m of text.matchAll(EMAIL)) {
      emails.push({ value: tidyEmail(m[0]), score: other + (/e-?mail/i.test(text) ? 1 : 0), at });
    }
    if (NOT_A_PHONE.test(text)) return;
    for (const m of text.matchAll(MOBILE)) {
      if (isLandline(m[0])) continue;
      const before = text.slice(0, m.index);
      if (/\+\d{1,3}[\s.()-]*$/.test(before)) continue; // another country's number
      mobiles.push({ value: m[1].replace(/\D/g, ""), score: other + (/mob|phone|contact|cell|whats/i.test(text) ? 1 : 0), at });
    }
  });

  const out = {};
  const email = pickBest(emails);
  const mobile = pickBest(mobiles);
  const name = findName(lines, email);
  if (email) out.email = email;
  if (mobile) out.mobile = mobile;
  if (name) {
    const [first, ...rest] = name.map(properCase);
    out.first_name = first;
    if (rest.length) out.last_name = rest.join(" ");
  }
  return out;
}

/** @returns {Promise<{first_name?: string, last_name?: string, email?: string, mobile?: string}>} */
export async function readResumeDetails(file) {
  return findResumeDetails(await readResume(file));
}
