import { formatDateTime } from "@/utils/dateTime";

const pad = (n) => String(n).padStart(2, "0");

export const typeLabel = (row) =>
  ({ check_in: "Punch in", check_out: "Punch out", break_in: "Break in", break_out: "Break out" })[row?.request_type] ||
  String(row?.request_type || "").replace(/_/g, " ");

export const isAuto = (row) => row?.source === "system_auto_checkout";

/** { date: "2026-12-30", time: "18:45" } in the viewer's time zone. */
export function toParts(value) {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return { date: "", time: "" };
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}

export function fromParts({ date, time }) {
  if (!date || !time) return null;
  const d = new Date(`${date}T${time}`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** The auto punch-out time is never filled in: only its day is. */
export const startParts = (row) =>
  row?.needs_actual_time
    ? { date: toParts(row.attendance?.check_in_at || row.request_at).date, time: "" }
    : toParts(row?.request_at);

const hoursText = (ms) => {
  const min = Math.floor(ms / 60000);
  return `${Math.floor(min / 60)} h ${min % 60} min`;
};

/** What the typed time means: { error } or { text }. The server checks it again. */
export function checkTime(row, at) {
  if (!at) return {};
  if (at.getTime() > Date.now() + 60 * 60 * 1000) return { error: "This time is in the future" };
  const { check_in_at: cin, check_out_at: cout, break_seconds: breakSeconds } = row.attendance || {};
  if (row.request_type === "check_in") {
    return cout && at >= new Date(cout) ? { error: `Must be before the punch out (${formatDateTime(cout)})` } : {};
  }
  if (row.request_type !== "check_out" || !cin) return {};
  const span = at - new Date(cin);
  if (span <= 0) return { error: `Must be after the punch in (${formatDateTime(cin)})` };
  if (span > 24 * 60 * 60 * 1000) return { error: "Must be within 24 hours of the punch in" };
  const rest = (Number(breakSeconds) || 0) * 1000;
  return { text: `Worked ${hoursText(Math.max(0, span - rest))}${rest ? `, without the ${hoursText(rest)} break` : ""}` };
}
