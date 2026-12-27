/** 27 Dec 2026, 4:15 PM, or "—" when there is no date. */
export function formatDateTime(value) {
  const d = value ? new Date(value) : null;
  if (!d || Number.isNaN(d.getTime())) return "—";
  return d
    .toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .replace(/\b[ap]m\b/i, (s) => s.toUpperCase());
}
