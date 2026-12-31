/** Questions, choices, checks and saved draft of the public interview form. Choice values match the HR candidate screens. */

export const YES_NO = [["yes", "Yes"], ["no", "No"]];
export const GENDERS = [["male", "Male"], ["female", "Female"], ["other", "Other"]];
export const MARITAL = [["unmarried", "Unmarried"], ["married", "Married"]];
export const FRESHER = "Fresher";
export const EXPERIENCE = [
  [FRESHER, "Fresher"],
  ["0-1 Years", "Up to 1 year"],
  ["1-3 Years", "1 to 3 years"],
  ["3-5 Years", "3 to 5 years"],
  ["5+ Years", "More than 5 years"],
];
export const FIELD_EXPERIENCE = [
  ["0-1", "Up to 1 year"],
  ["1-3", "1 to 3 years"],
  ["3-5", "3 to 5 years"],
  ["5+", "More than 5 years"],
];
export const ON_NOTICE = "Notice period";
export const JOB_STATUS = [["Working", "Not yet"], [ON_NOTICE, "On notice period"]];
export const JOIN_TIMELINES = [
  ["immediate", "Immediately"],
  ["15_days", "In 15 days"],
  ["1_month", "In 1 month"],
  ["2_month", "In 2 months"],
];
export const NOTICE_DAYS = [["0", "None"], ...["7", "15", "30", "45", "60", "90"].map((d) => [d, `${d} days`])];
export const STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
  "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
].map((s) => [s, s]);

const CHOICES = {
  gender: GENDERS,
  marital_status: MARITAL,
  state: STATES,
  experience: EXPERIENCE,
  experience_in_field: FIELD_EXPERIENCE,
  previous_job_status: JOB_STATUS,
  join_timeline: JOIN_TIMELINES,
  notice_period_days: NOTICE_DAYS,
  same_field: YES_NO,
  solar_experience: YES_NO,
  currently_working: YES_NO,
  ready_for_travel: YES_NO,
  own_vehicle: YES_NO,
};

/** The choices of a field, plus a value HR saved earlier that is not in the list. */
export function choicesFor(name, saved) {
  const list = CHOICES[name];
  return !saved || list.some(([v]) => v === saved) ? list : [...list, [saved, saved]];
}

export const isFresher = (f) => f.experience === FRESHER;
const hasJob = (f) => !isFresher(f) && f.currently_working === "yes";
const onNotice = (f) => hasJob(f) && f.previous_job_status === ON_NOTICE;
const experienced = (f) => Boolean(f.experience) && !isFresher(f);
const betweenJobs = (f) => experienced(f) && f.currently_working === "no";

/** [field, label, { required, show, type, ... }]. A field whose `show` is false is not asked and not sent. */
export const STEPS = [
  {
    key: "you",
    title: "About you",
    help: "Check your contact details. We use them to reach you.",
    fields: [
      ["first_name", "First name", { required: true, max: 120, autoComplete: "given-name" }],
      ["last_name", "Last name", { required: true, max: 120, autoComplete: "family-name" }],
      ["mobile", "Mobile number", { required: true, type: "digits", max: 10, inputMode: "tel", autoComplete: "tel-national", placeholder: "10 digits" }],
      ["email", "Email", { required: true, type: "email", max: 255, inputMode: "email", autoComplete: "email" }],
      ["date_of_birth", "Date of birth", { required: true, type: "date" }],
      ["gender", "Gender", { required: true, type: "choice" }],
      ["marital_status", "Marital status", { required: true, type: "choice" }],
      ["state", "Current state", { required: true, type: "select" }],
      ["city", "Current city", { required: true, max: 120, autoComplete: "address-level2" }],
      ["address", "Current address", { required: true, type: "area", max: 1000, autoComplete: "street-address" }],
    ],
  },
  {
    key: "work",
    title: "Education and work",
    help: "Tell us what you have studied and where you have worked.",
    fields: [
      ["education", "Highest education", { required: true, max: 255, wide: true, placeholder: "For example B.Com, ITI Electrician" }],
      ["experience", "Total work experience", { required: true, type: "choice", wide: true }],
      ["currently_working", "Are you working now?", { required: true, type: "choice", show: experienced }],
      ["previous_job_status", "Have you resigned?", { type: "choice", show: hasJob }],
      ["days_left", "Days left in notice period", { type: "digits", max: 3, inputMode: "numeric", show: onNotice }],
      ["gap_months", "Months since your last job", { type: "digits", max: 3, inputMode: "numeric", show: betweenJobs }],
      ["current_designation", (f) => (hasJob(f) ? "Current designation" : "Last designation"), { max: 120, show: experienced, autoComplete: "organization-title" }],
      ["same_field", "Is your work in the same field as this position?", { required: true, type: "choice", show: experienced }],
      ["experience_in_field", "Experience in this field", { required: true, type: "choice", wide: true, show: experienced }],
      ["solar_experience", "Have you worked in the solar industry?", { required: true, type: "choice", show: experienced }],
      ["job_responsibilities", (f) => (hasJob(f) ? "What do you do in your current job?" : "What did you do in your last job?"), { type: "area", max: 2000, show: experienced }],
    ],
  },
  {
    key: "joining",
    title: "Salary and joining",
    help: "Enter full amounts in rupees, for example 350000.",
    fields: [
      ["current_ctc", "Current CTC per year", { type: "money", show: experienced }],
      ["in_hand_salary", "Monthly in-hand salary", { required: true, type: "money", show: experienced }],
      ["expected_ctc", "Expected CTC per year", { required: true, type: "money" }],
      ["notice_period_days", "Notice period in your company", { required: true, type: "choice", wide: true, show: hasJob }],
      ["join_timeline", "How soon can you join?", { required: true, type: "choice", wide: true }],
      ["ready_for_travel", "Ready for travel and field work?", { required: true, type: "choice" }],
      ["own_vehicle", "Do you have your own vehicle and licence?", { required: true, type: "choice" }],
    ],
  },
  {
    key: "answers",
    title: "Resume and answers",
    help: "Two or three lines for each answer are enough.",
    fields: [
      ["resume", "Resume", { required: true, type: "resume" }],
      ["describe_yourself", "Describe yourself", { required: true, type: "area", max: 2000 }],
      ["why_this_job", "Why do you want this job?", { required: true, type: "area", max: 2000 }],
      ["reference", "Reference", { max: 255, wide: true, placeholder: "Name of the person who referred you" }],
      ["notes", "Anything else you want to tell us?", { type: "area", max: 2000 }],
    ],
  },
  { key: "review", title: "Check and submit", help: "You cannot change your answers after you submit.", fields: [] },
];

export const visibleFields = (step, form) => step.fields.filter(([, , o]) => !o.show || o.show(form));
export const labelOf = (label, form) => (typeof label === "function" ? label(form) : label);

export const FORM_KEYS = STEPS.flatMap((s) => s.fields.map(([key]) => key)).filter((k) => k !== "resume");
const NUMBERS = new Set(["current_ctc", "expected_ctc", "in_hand_salary", "days_left", "gap_months", "notice_period_days"]);

/** Form values from the saved candidate. "Male" saved earlier selects the choice "male"; 350000.00 becomes 350000. */
export function fromCandidate(row = {}) {
  return Object.fromEntries(
    FORM_KEYS.map((key) => {
      let value = row[key] == null ? "" : String(row[key]).trim();
      if (value && NUMBERS.has(key)) value = String(Math.round(Number(value)) || 0);
      if (key === "date_of_birth") value = value.slice(0, 10);
      if (key === "mobile") value = value.replace(/\D/g, "").slice(-10);
      const match = CHOICES[key]?.find(([v, text]) => [v, text].some((x) => x.toLowerCase() === value.toLowerCase()));
      return [key, match ? match[0] : value];
    })
  );
}

export const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
].map((name, i) => [String(i + 1).padStart(2, "0"), name]);

/** The date of birth is kept as typed ("1998-08-5"). This gives "1998-08-05", or "" while it is not a real date. */
function realDate(typed) {
  const [y, m, d] = String(typed).split("-");
  if (!/^(19|20)\d\d$/.test(y) || !m || !d) return "";
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return date.getMonth() === Number(m) - 1 && date.getDate() === Number(d) ? `${y}-${m}-${d.padStart(2, "0")}` : "";
}

function ageOn(date, today = new Date()) {
  const [y, m, d] = date.split("-").map(Number);
  const before = today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d);
  return today.getFullYear() - y - (before ? 1 : 0);
}

/** { field: message } for one step. */
export function stepErrors(step, form, { hasResume }) {
  const errors = {};
  for (const [key, , o] of visibleFields(step, form)) {
    const value = String(form[key] ?? "").trim();
    if (key === "resume") {
      if (!hasResume) errors.resume = "Add your resume";
    } else if (!value) {
      if (o.required) errors[key] = ["choice", "select"].includes(o.type) ? "Select one" : "This is required";
    } else if (key === "mobile" && !/^[6-9]\d{9}$/.test(value)) {
      errors.mobile = "Enter a 10-digit mobile number";
    } else if (key === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      errors.email = "Enter a valid email address";
    } else if (key === "date_of_birth" && !realDate(value)) {
      errors.date_of_birth = "Enter the day, month and full year";
    } else if (key === "date_of_birth" && ageOn(realDate(value)) < 14) {
      errors.date_of_birth = "Check the year of birth";
    } else if (o.type === "money" && Number(value) < 1000 && (key === "expected_ctc" || Number(value) > 0)) {
      errors[key] = "Enter the full amount in rupees";
    }
  }
  return errors;
}

/** Index of the first step that still needs an answer; the last step (review) when all are complete. */
export function firstOpenStep(form, state) {
  const index = STEPS.findIndex((step) => Object.keys(stepErrors(step, form, state)).length > 0);
  return index < 0 ? STEPS.length - 1 : index;
}

/** The body to send. Questions that were not asked go as empty, apart from the answers that follow from "Fresher". */
export function toPayload(form) {
  const asked = new Set(STEPS.flatMap((s) => visibleFields(s, form).map(([key]) => key)));
  const body = Object.fromEntries(
    FORM_KEYS.map((key) => {
      const value = asked.has(key) ? String(form[key] ?? "").trim() : "";
      if (!value) return [key, null];
      if (key === "date_of_birth") return [key, realDate(value)];
      return [key, NUMBERS.has(key) ? Number(value) : value];
    })
  );
  if (isFresher(form)) {
    body.currently_working = "no";
    body.solar_experience = "no";
  }
  if (!hasJob(form)) body.notice_period_days = 0;
  if (betweenJobs(form) && body.gap_months > 0) body.previous_job_status = "Gap";
  return body;
}

export const rupees = (value) => `₹${Number(value).toLocaleString("en-IN")}`;

export function showValue(key, type, value) {
  if (value == null || value === "") return "";
  if (type === "money") return rupees(value);
  if (type === "date") return realDate(value).split("-").reverse().join("/");
  return CHOICES[key]?.find(([v]) => v === value)?.[1] ?? value;
}

export const RESUME_ACCEPT =
  ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function resumeProblem(file) {
  if (!/\.(pdf|docx?)$/i.test(file.name)) return "Choose a PDF, DOC or DOCX file";
  if (file.size > 2 * 1024 * 1024) return "This file is larger than 2 MB. Choose a smaller file.";
  if (!file.size) return "This file is empty. Choose another file.";
  return "";
}

/** Answers stay in this browser tab until the form is submitted, so a refresh does not lose them. */
const draftKey = (token) => `interview-form:${token}`;
export const draft = {
  read(token) {
    try {
      const saved = JSON.parse(window.sessionStorage.getItem(draftKey(token)) || "{}");
      return Object.fromEntries(FORM_KEYS.filter((k) => typeof saved?.[k] === "string").map((k) => [k, saved[k]]));
    } catch {
      return {};
    }
  },
  save(token, form) {
    try {
      window.sessionStorage.setItem(draftKey(token), JSON.stringify(form));
    } catch {
      // Storage is off in this browser: the form still works.
    }
  },
  clear(token) {
    try {
      window.sessionStorage.removeItem(draftKey(token));
    } catch {
      // Nothing was stored.
    }
  },
};
