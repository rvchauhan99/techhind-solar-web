/** Labels and formatting shared by the candidate list and the candidate page. */

export const STEP_TABS = [
  { key: "open", label: "All open" },
  { key: "application", label: "Application" },
  { key: "screening", label: "HR screening" },
  { key: "interview", label: "Interview" },
  { key: "decision", label: "Final decision" },
  { key: "offer", label: "Offer" },
  { key: "joining", label: "Joining" },
  { key: "joined", label: "Joined" },
  { key: "rejected", label: "Rejected" },
];

/** Days in the same step before the list marks it. */
export const LATE_DAYS = 3;

const YES_NO = { yes: "Yes", no: "No" };
const RESULTS = { pass: "Passed", fail: "Failed", hold: "On hold" };
export const JOIN_TIMELINES = { immediate: "Immediate", "15_days": "15 days", "1_month": "1 month", "2_month": "2 months" };
export const FIELD_EXPERIENCE = { "0-1": "0 to 1 year", "1-3": "1 to 3 years", "3-5": "3 to 5 years", "5+": "More than 5 years" };

/** [field, label, how to show it] */
export const APPLICATION_ROWS = [
  ["experience", "Work experience"],
  ["education", "Education"],
  ["current_designation", "Current designation"],
  ["date_of_birth", "Date of birth", formatDate],
  ["gender", "Gender", capital],
  ["marital_status", "Marital status", capital],
];
export const SCREENING_ROWS = [
  ["current_ctc", "Current CTC", formatMoney],
  ["expected_ctc", "Expected CTC", formatMoney],
  ["in_hand_salary", "Monthly in-hand salary", formatMoney],
  ["notice_period_days", "Notice period", (v) => `${v} days`],
  ["join_timeline", "Can join in", (v) => JOIN_TIMELINES[v] || v],
  ["why_this_job", "Reason for change"],
  ["same_field", "Works in the same field", yesNo],
  ["experience_in_field", "Experience in this field", (v) => FIELD_EXPERIENCE[v] || v],
  ["solar_experience", "Solar experience", yesNo],
  ["job_responsibilities", "Current work"],
  ["currently_working", "Currently working", yesNo],
  ["previous_job_status", "Previous job status"],
  ["gap_months", "Gap", (v) => `${v} months`],
  ["days_left", "Days left in current job"],
  ["relocation", "Ready to relocate"],
  ["ready_for_travel", "Ready to travel", yesNo],
  ["own_vehicle", "Own vehicle", yesNo],
  ["describe_yourself", "About the candidate"],
  ["manager_feedback", "HR remarks"],
];
export const DECISION_ROWS = [
  ["salary", "Offered salary per month", formatMoney],
  ["joining_date", "Joining date", formatDate],
  ["policy_understanding", "Company policy explained", yesNo],
  ["probation_understanding", "Probation explained", yesNo],
  ["notice_understanding", "Notice period explained", yesNo],
  ["time_rules_understanding", "Working time and rules explained", yesNo],
  ["aptitude_status", "Aptitude test", (v) => RESULTS[v] || capital(v)],
  ["aptitude_mark", "Aptitude marks"],
  ["practical_status", "Practical test", (v) => RESULTS[v] || capital(v)],
  ["practical_comments_others", "Practical test remarks"],
];

const FIELD_LABELS = {
  ...Object.fromEntries([...APPLICATION_ROWS, ...SCREENING_ROWS, ...DECISION_ROWS].map(([k, label]) => [k, label])),
  first_name: "First name",
  last_name: "Last name",
  email: "Email",
  mobile: "Mobile",
  address: "Address",
  state: "State",
  city: "City",
  reference: "Reference",
  notes: "Notes",
  position_id: "Open position",
  resume_url: "Resume",
  job_desc_snapshot: "Job description",
  onboarding_checklist: "Joining checklist",
};

export function capital(v) {
  const s = String(v || "").replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function yesNo(v) {
  return YES_NO[v] || capital(v);
}

export function formatDate(value) {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatDateTime(value) {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

export function formatMoney(value) {
  return `₹${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function fullName(row) {
  return [row?.first_name, row?.last_name].filter(Boolean).join(" ") || "Candidate";
}

export function waitingText(days) {
  if (days == null) return "—";
  if (days === 0) return "Today";
  return days === 1 ? "1 day" : `${days} days`;
}

/** Rows of a completed step that have a value. */
export function filledRows(candidate, rows) {
  return rows
    .filter(([key]) => candidate?.[key] != null && candidate[key] !== "" && candidate[key] !== "pending")
    .map(([key, label, show]) => ({ label, value: show ? show(candidate[key]) : String(candidate[key]) }));
}

const STAGE_TEXT = {
  2: "Application checked",
  3: "HR screening passed",
  5: "Interview round 1 passed",
  6: "Interviews passed",
  7: "Selected",
};
const SKIP_WITH_STAGE = new Set(["eval_updated", "imported"]);

/** One plain line per history entry, or null when another entry already says it. */
export function historyLine(a) {
  const to = a.to_value ?? a.to;
  const round = a.meta?.round;
  if (SKIP_WITH_STAGE.has(a.action) && !/^(aptitude|practical)_/.test(a.field || "")) return null;
  switch (a.action) {
    case "created":
      return a.meta?.source === "public" ? "Applied from the website" : "Candidate added";
    case "stage_changed":
      if (Number(to) === 0) return `Rejected: ${a.reason || "no reason"}`;
      return STAGE_TEXT[Number(to)] || null;
    case "eval_updated":
      return `${/^apt/.test(a.field) ? "Aptitude" : "Practical"} test: ${RESULTS[to] || to}`;
    case "scheduled":
      return `Interview round ${round} scheduled`;
    case "rescheduled":
      return `Interview round ${round} time changed`;
    case "cancelled":
      return `Interview round ${round} cancelled`;
    case "evaluated":
      return to === "hold" ? `Interview round ${round}: on hold` : null;
    case "held":
      return `Put on hold${a.reason ? `: ${a.reason}` : ""}`;
    case "resumed":
      return "Resumed";
    case "reopened":
      return `Reopened: ${a.reason || ""}`;
    case "offer_sent":
      return "Offer letter sent";
    case "offer_revised":
      return "Offer revised and sent again";
    case "offer_accepted":
      return "Offer accepted";
    case "onboarded":
      return "Joined as employee";
    case "form_filled":
      return "Candidate filled the interview form";
    case "updated":
      return `Changed: ${(a.fields || [a.field]).filter(Boolean).map((f) => FIELD_LABELS[f] || capital(f)).join(", ") || "details"}`;
    case "deleted":
      return a.meta?.entity ? "Interview deleted" : "Candidate deleted";
    default:
      return capital(a.action);
  }
}

const TOGETHER_MS = 60 * 1000;

/** History for the screen, newest first: fields saved together become one line. */
export function historyLines(activities) {
  const rows = [];
  for (const a of activities || []) {
    const last = rows[rows.length - 1];
    if (
      a.action === "updated" &&
      last?.action === "updated" &&
      last.actor_id === a.actor_id &&
      new Date(last.created_at) - new Date(a.created_at) < TOGETHER_MS
    ) {
      if (!last.fields.includes(a.field)) last.fields.push(a.field);
    } else {
      rows.push({ ...a, fields: [a.field] });
    }
  }
  return rows.map((a) => ({ ...a, line: historyLine(a) })).filter((a) => a.line);
}
