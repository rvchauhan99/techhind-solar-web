/** Default window of the sales listings: today and the 6 calendar months before it. */

/** `reminder_view` of the lead follow-up queues; the API works out the dates. */
export const LAST_6_MONTHS_VIEW = "last_6_months";

/** `range` value in the URL: the dates are the automatic window, not picked by the user. */
export const LAST_6_MONTHS_RANGE = "last6m";

const toYmd = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Local calendar dates (YYYY-MM-DD). 31 Aug goes back to the last day of February, not 3 March. */
export function getLast6Months(now = new Date()) {
  const lastDay = new Date(now.getFullYear(), now.getMonth() - 5, 0).getDate();
  const from = new Date(now.getFullYear(), now.getMonth() - 6, Math.min(now.getDate(), lastDay));
  return { from: toYmd(from), to: toYmd(now) };
}

/** True when from/to are exactly the 6 months window that ends on `to`. */
export function isLast6Months(from, to) {
  if (!from || !to) return false;
  return getLast6Months(new Date(`${to}T00:00:00`)).from === from;
}
