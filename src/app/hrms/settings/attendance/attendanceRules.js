/** Values, checks and plain-language texts of the Attendance Settings screen. */

export const FALLBACK_DEFAULTS = {
  shift_start: "09:30",
  grace_minutes: 15,
  half_day_checkin_after: "11:30",
  full_day_hours: 8,
  half_day_below_hours: 8,
  absent_below_hours: 4.5,
  late_penalty_mode: "flat",
  late_penalty_rate: 200,
  late_penalty_cap: 0,
  late_penalty_min_salary: 0,
  absent_is_lwp: true,
  half_day_lwp_factor: 0.5,
  paid_leave_type_ids: [],
  unpaid_leave_type_ids: [],
  late_waiver_leave_type_ids: [],
  monthly_correction_limit: 4,
  default_break_minutes: 45,
  block_punch_on_leave: true,
  block_punch_on_holiday: true,
  weekoff_days: ["Sunday"],
  saturday_policy: "first_third",
  use_holiday_calendar: true,
  auto_checkout_enabled: true,
  auto_checkout_time: "23:30",
  manager_scope: "both",
  mobile_manager_team_view: true,
};

const TIME_KEYS = ["shift_start", "half_day_checkin_after", "auto_checkout_time"];

/** Number boxes: tab, allowed range and the name used in messages. */
const NUMBER_FIELDS = {
  grace_minutes: { tab: "shift", min: 0, max: 240, whole: true },
  half_day_below_hours: { tab: "shift", min: 0, max: 24 },
  absent_below_hours: { tab: "shift", min: 0, max: 24 },
  late_penalty_rate: { tab: "late", min: 0 },
  late_penalty_cap: { tab: "late", min: 0 },
  late_penalty_min_salary: { tab: "late", min: 0 },
  half_day_lwp_factor: { tab: "pay", min: 0, max: 1 },
  monthly_correction_limit: { tab: "rules", min: 0, whole: true },
  default_break_minutes: { tab: "rules", min: 1, max: 480, whole: true },
};

/** Saved settings → form values. Only the fields of this screen are kept. */
export function toForm(settings) {
  const form = {};
  for (const [key, fallback] of Object.entries(FALLBACK_DEFAULTS)) form[key] = settings?.[key] ?? fallback;
  for (const key of TIME_KEYS) form[key] = String(form[key]).padStart(5, "0").slice(0, 5);
  return form;
}

/** Form values → what is saved. "Late from" is worked out again by the server. */
export function toPayload(form) {
  const payload = { ...form };
  for (const key of Object.keys(NUMBER_FIELDS)) payload[key] = Number(form[key]);
  return payload;
}

function toMinutes(time) {
  const match = String(time || "").match(/^(\d{1,2}):(\d{2})/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** Minutes after midnight → "9:45 AM". */
function clock(minutes) {
  if (minutes == null) return "—";
  const day = ((minutes % 1440) + 1440) % 1440;
  const hour = Math.floor(day / 60);
  return `${hour % 12 || 12}:${String(day % 60).padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`;
}

export const showTime = (time) => clock(toMinutes(time));

/** Last minute that is on time, or null while shift start or grace is not filled in. */
function graceEnd(form) {
  const start = toMinutes(form.shift_start);
  const grace = form.grace_minutes === "" ? NaN : Number(form.grace_minutes);
  return start == null || !(grace >= 0) ? null : start + grace;
}

export const onTimeUntil = (form) => clock(graceEnd(form));
export const lateFrom = (form) => {
  const end = graceEnd(form);
  return clock(end == null ? null : end + 1);
};

export const rupees = (value) => `₹${(Number(value) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const hours = (value) => `${Number(value) || 0} ${Number(value) === 1 ? "hour" : "hours"}`;

/** { field: { tab, message } } for everything that has to be corrected before saving. */
export function findErrors(form) {
  const errors = {};
  const add = (key, tab, message) => {
    if (!errors[key]) errors[key] = { tab, message };
  };

  for (const [key, { tab, min, max, whole }] of Object.entries(NUMBER_FIELDS)) {
    const raw = form[key];
    const value = Number(raw);
    if (raw === "" || raw == null || !Number.isFinite(value)) add(key, tab, "Enter a number");
    else if (value < min) add(key, tab, `Must be ${min} or more`);
    else if (max != null && value > max) add(key, tab, `Must be ${max} or less`);
    else if (whole && !Number.isInteger(value)) add(key, tab, "Enter a whole number");
  }

  if (toMinutes(form.shift_start) == null) add("shift_start", "shift", "Select a time");
  if (toMinutes(form.half_day_checkin_after) == null) add("half_day_checkin_after", "shift", "Select a time");
  if (toMinutes(form.auto_checkout_time) == null) add("auto_checkout_time", "auto", "Select a time");

  const end = graceEnd(form);
  if (end != null && toMinutes(form.half_day_checkin_after) < end) {
    add("half_day_checkin_after", "shift", `Must be ${clock(end)} or later, when the grace time ends`);
  }
  if (Number(form.absent_below_hours) > Number(form.half_day_below_hours)) {
    add("absent_below_hours", "shift", "Cannot be more than the half-day hours");
  }
  return errors;
}

/** Weekly off dates of a month, for the preview. */
export function weekOffDates(form, year, month) {
  const dates = [];
  const last = new Date(year, month + 1, 0).getDate();
  let saturday = 0;
  for (let day = 1; day <= last; day += 1) {
    const name = new Date(year, month, day).toLocaleDateString("en-US", { weekday: "long" });
    if (name === "Saturday") saturday += 1;
    const saturdayOff =
      name === "Saturday" &&
      (form.saturday_policy === "all" ||
        (form.saturday_policy === "first_third" && (saturday === 1 || saturday === 3)));
    if (form.weekoff_days.includes(name) || saturdayOff) dates.push({ day, name });
  }
  return dates;
}
