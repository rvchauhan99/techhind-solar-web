/**
 * Project (extra) commission — mirrors API src/common/utils/projectCommission.js.
 *   commission = max(0, project value − base total) ÷ (1 + rate/100), paise-rounded.
 * INTERNAL ONLY: never render on customer-facing documents.
 */

const toFiniteOrNull = (v) => {
  if (v === undefined || v === null || v === "") return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

export function computeProjectCommission({ projectValue, baseTotal, ratePercent }) {
  const pv = toFiniteOrNull(projectValue)
  const base = toFiniteOrNull(baseTotal)
  const rate = toFiniteOrNull(ratePercent)
  if (pv == null || base == null || rate == null || !(rate > 0)) return null
  const diff = pv - base
  if (!(diff > 0)) return 0
  return Math.round((diff / (1 + rate / 100) + Number.EPSILON) * 100) / 100
}

export const PROJECT_COMMISSION_ROLE_LABELS = {
  channel_partner: "Channel Partner",
  handled_by: "Handled By",
}

/** "₹9,182.74 → Ravi (Channel Partner)" style label pieces. */
export function formatProjectCommissionBeneficiary(name, role) {
  const roleLabel = PROJECT_COMMISSION_ROLE_LABELS[role] || ""
  if (!name && !roleLabel) return ""
  if (!name) return roleLabel
  return roleLabel ? `${name} (${roleLabel})` : name
}

export function formatInr(value) {
  const n = toFiniteOrNull(value)
  if (n == null) return "-"
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/**
 * Order-level label: "₹9,182.74 → Ravi (Channel Partner)", or null when the order has no project commission.
 * @param {{ project_commission_amount?: any, project_commission_user_name?: string, project_commission_role?: string }} order
 */
export function formatOrderProjectCommission(order) {
  if (!order || order.project_commission_amount == null || order.project_commission_amount === "") return null
  const who = formatProjectCommissionBeneficiary(order.project_commission_user_name, order.project_commission_role)
  return `${formatInr(order.project_commission_amount)}${who ? ` → ${who}` : ""}`
}
