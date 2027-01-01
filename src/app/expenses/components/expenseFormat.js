export const rupees = (v) =>
  v == null
    ? "—"
    : `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function formatDate(v) {
  if (!v) return "—";
  const [y, m, d] = String(v).slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

export const formatDateTime = (v) =>
  v ? new Date(v).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—";

export function formatPeriod(claim) {
  if (!claim?.period_from) return "—";
  return claim.period_from === claim.period_to
    ? formatDate(claim.period_from)
    : `${formatDate(claim.period_from)} → ${formatDate(claim.period_to)}`;
}

export const STATUS_OPTIONS = [
  { value: "draft", label: "Draft" },
  { value: "pending_l1", label: "With manager" },
  { value: "pending_l2", label: "With HR Manager" },
  { value: "returned", label: "Sent back" },
  { value: "approved", label: "Approved" },
  { value: "partially_paid", label: "Partly paid" },
  { value: "paid", label: "Paid" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
];

export const statusLabel = (status) => STATUS_OPTIONS.find((o) => o.value === status)?.label;

/** "₹500.00 per day · ₹5,000.00 per month" or null when no limit applies. */
export function describeLimits(policy) {
  if (!policy) return null;
  const parts = [
    [policy.limit_per_day, "per day"],
    [policy.limit_per_claim, "per claim"],
    [policy.limit_per_month, "per month"],
  ]
    .filter(([v]) => v != null)
    .map(([v, label]) => `${rupees(v)} ${label}`);
  return parts.length ? parts.join(" · ") : null;
}
