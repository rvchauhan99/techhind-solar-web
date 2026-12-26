/** Leave credit rules: choices and plain-language text used by the leave screens. */

export const CREDIT_OPTIONS = [
  { value: "yearly", label: "Once a year, all days at the start" },
  { value: "half_yearly", label: "Every 6 months" },
  { value: "quarterly", label: "Every 3 months" },
  { value: "monthly", label: "Every month" },
];

export const TIMING_OPTIONS = [
  { value: "start", label: "First day of the period" },
  { value: "end", label: "Last day of the period" },
];

export const JOINING_MONTH_OPTIONS = [
  { value: "by_15th", label: "Counts if joined by the 15th" },
  { value: "full", label: "Always counts" },
  { value: "by_days", label: "By days worked in the month" },
  { value: "next_month", label: "Starts from the next month" },
];

export const ROUNDING_OPTIONS = [
  { value: "half", label: "Up to the next half day" },
  { value: "full", label: "Up to the next full day" },
  { value: "none", label: "No rounding" },
];

const CREDIT_SHORT = { yearly: "Once a year", half_yearly: "Every 6 months", quarterly: "Every 3 months", monthly: "Every month" };
const CREDITS_PER_YEAR = { yearly: 1, half_yearly: 2, quarterly: 4, monthly: 12 };

export const yearlyDays = (row) => Math.round((Number(row?.quarterly_leave) || 0) * 4 * 100) / 100;

/** 2026-12-31 as 31/12/2026. */
export const showDate = (value) => (value ? String(value).slice(0, 10).split("-").reverse().join("/") : "");

export const plusMinus = (n) => (Number(n) > 0 ? `+${n}` : String(n));

export const daysText = (n) => `${n} ${Number(n) === 1 ? "day" : "days"}`;

export function creditText(row, yearly = yearlyDays(row)) {
  const frequency = CREDITS_PER_YEAR[row?.credit_frequency] ? row.credit_frequency : "yearly";
  if (frequency === "yearly" || !yearly) return CREDIT_SHORT[frequency];
  const each = Math.round((yearly / CREDITS_PER_YEAR[frequency]) * 100) / 100;
  return `${CREDIT_SHORT[frequency]}, ${daysText(each)}`;
}

export function joiningText(row) {
  if (row?.prorate_joining === false) return "Full days";
  return row?.prorate_added_from ? `Share, if added from ${showDate(row.prorate_added_from)}` : "Share of the year";
}

export function carryText(row) {
  if (!row?.carry_forward) return "No";
  return row.max_carry_forward != null ? `Up to ${daysText(Number(row.max_carry_forward))}` : "Yes, no limit";
}

/** One line about a balance: what it is made of and what comes next. */
export function balanceHint(b) {
  if (!b) return "";
  const parts = [];
  if (b.locked_until) parts.push(`can be used from ${showDate(b.locked_until)}, after probation`);
  if (b.prorated) parts.push(`${daysText(b.entitlement)} this year from the joining date, instead of ${b.yearly_leave}`);
  if (b.next_credit) parts.push(`next ${daysText(b.next_credit.days)} on ${showDate(b.next_credit.date)}`);
  const text = parts.join(" · ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
