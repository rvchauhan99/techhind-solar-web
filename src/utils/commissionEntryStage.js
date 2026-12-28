import { ORDER_STAGE_META } from "@/utils/orderStageUtils";

/** Platform Config rows that set at which order stage a role's commission goes into Unsettled. */
const CONFIG_PREFIX = "commission.entry_stage.";

export const NOT_CONFIGURED = "default";

const ROLES = {
  handled_by: { label: "Handled by", asBefore: "Order Completed" },
  channel_partner: { label: "Channel partner", asBefore: "Order Completed" },
  inquiry_by: { label: "Inquiry by", asBefore: "Order Completed" },
  project_commission: { label: "Project commission", asBefore: "Order Completed" },
  fabricator: { label: "Fabricator", asBefore: "Netmeter Installed", isWork: true },
  installer: { label: "Installer", asBefore: "Netmeter Installed", isWork: true },
  fabricator_installer: { label: "Fabricator & installer", asBefore: "Netmeter Installed", isWork: true },
};

const FIRST_WORK_STAGE = "assign_fabricator_and_installer";

/** The order moves on from Delivery with its first challan; commission waits until everything is delivered. */
const optionLabel = (stage) => (stage.key === "delivery" ? "Delivery (all material delivered)" : stage.label);

export const orderStageLabel = (key) => ORDER_STAGE_META.find((s) => s.key === key)?.label ?? key ?? "";

/** { role, label, options } for such a row, else null. */
export function getEntryStageConfig(configKey) {
  const key = String(configKey || "").trim();
  if (!key.startsWith(CONFIG_PREFIX)) return null;
  const role = key.slice(CONFIG_PREFIX.length);
  const meta = ROLES[role];
  if (!meta) return null;
  // Nobody is assigned to the work before this stage, so there is nobody to pay.
  const from = meta.isWork ? ORDER_STAGE_META.findIndex((s) => s.key === FIRST_WORK_STAGE) : 0;
  return {
    role,
    label: meta.label,
    options: [
      { value: NOT_CONFIGURED, label: `Default: ${meta.asBefore}` },
      ...ORDER_STAGE_META.slice(from).map((s) => ({ value: s.key, label: optionLabel(s) })),
    ],
  };
}

export const entryStageValueLabel = (configKey, value) =>
  getEntryStageConfig(configKey)?.options.find((o) => o.value === String(value ?? "").trim())?.label ?? String(value ?? "");
