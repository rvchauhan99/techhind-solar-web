import { validatePAN } from "@/utils/validators";

/** YYYY-MM-DD plus whole months, same day; 31 Jan + 1 month = 28/29 Feb. "" when not possible. */
export function addMonths(dateKey, months) {
  const m = String(dateKey || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  const count = Number(months);
  if (!m || !Number.isInteger(count) || count <= 0) return "";
  const target = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + count, 1));
  const year = target.getUTCFullYear();
  const month = target.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const day = Math.min(Number(m[3]), lastDay);
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export const probationEnd = (f) => addMonths(f.joining_date, f.probation_months);
export const internshipEnd = (f) => addMonths(f.joining_date, f.intern_duration);

/** Fields that are filled from other fields. */
export const AUTO = {
  probation_end_date: probationEnd,
  designation_date: (f) => f.joining_date || "",
  salary_effective_month: (f) => String(f.joining_date || "").slice(0, 7),
  ac_holder_name: (f) => String(f.name || "").trim(),
  name_as_per_aadhar: (f) => String(f.name || "").trim(),
};

/** Apply a change; fields still showing their automatic value (or empty) follow it, typed ones stay. */
export function applyChange(form, patch) {
  const next = { ...form, ...patch };
  for (const [field, valueOf] of Object.entries(AUTO)) {
    if (field in patch) continue;
    const before = valueOf(form);
    const after = valueOf(next);
    if (before !== after && (!form[field] || form[field] === before)) next[field] = after;
  }
  return next;
}

/** Is the field showing its automatic value? */
export const isAuto = (form, field) => Boolean(form[field]) && form[field] === AUTO[field](form);

export const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const digits = (v) => String(v || "").replace(/[\s-]/g, "");

/** Format warnings. They never stop a save, because older records may hold other values. */
export const WARNINGS = {
  pan_no: (v) => (v && !validatePAN(v).isValid ? "PAN is normally like ABCDE1234F" : ""),
  aadhar_no: (v) => (v && !/^\d{12}$/.test(digits(v)) ? "Aadhaar has 12 digits" : ""),
  uan_no: (v) => (v && !/^\d{12}$/.test(digits(v)) ? "UAN has 12 digits" : ""),
  ifsc_code: (v) => (v && !IFSC_PATTERN.test(v) ? "IFSC has 11 characters, like SBIN0001234" : ""),
};
