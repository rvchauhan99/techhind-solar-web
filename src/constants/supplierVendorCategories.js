/** Must match VENDOR_CATEGORIES in techhind-solar-api supplier.service.js */
export const SUPPLIER_VENDOR_CATEGORIES = [
  "Panel Vendor",
  "Inverter",
  "Support Material Vendor",
  "Structure",
  "Meter Box",
  "Cable Vendor",
  "Pipe Vendor",
  "Goa Project",
  "Earthing Kit",
  "ACDB/DCDB",
  "Fixed Assets",
  "Expense Vendor",
  "Cable Tray",
  "Other",
];

/** 0 days = Advance; null/blank = not set. */
export const formatCreditPeriod = (days) => {
  if (days === null || days === undefined || days === "") return "-";
  const n = Number(days);
  if (Number.isNaN(n)) return "-";
  return n === 0 ? "Advance" : `${n} Days`;
};
