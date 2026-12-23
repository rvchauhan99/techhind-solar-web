/** Must match techhind-solar-api/src/common/constants/termsAndConditions.js */
export const B2B_SALES_ORDER_PDF_CLAUSE = "b2b_sales_order_pdf_clause";

/** Numbered terms on the Purchase Order PDF. Must match the API constant of the same name. */
export const PURCHASE_ORDER_PDF_CLAUSE = "purchase_order_pdf_clause";

/** Types every tenant can use. Quotation template types are added from the tenant's own rows. */
const TERMS_TYPE_LABELS = {
  [PURCHASE_ORDER_PDF_CLAUSE]: "Purchase Order PDF",
  [B2B_SALES_ORDER_PDF_CLAUSE]: "B2B Sales Order PDF",
  freight: "Freight",
  payment_terms: "Payment Terms",
  delivery_schedule: "Delivery Schedule",
  other: "Other",
};

const QUOTATION_PDF_PREFIX = "quotation_pdf_";

const titleCase = (value) =>
  value
    .split("_")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

export const termsTypeLabel = (type) => {
  const key = String(type ?? "");
  if (TERMS_TYPE_LABELS[key]) return TERMS_TYPE_LABELS[key];
  if (key.startsWith(QUOTATION_PDF_PREFIX)) {
    return `Quotation PDF – ${titleCase(key.slice(QUOTATION_PDF_PREFIX.length))}`;
  }
  return titleCase(key);
};

/** @param {string[]} [usedTypes] types already present in this tenant's list */
export const buildTermsTypeOptions = (usedTypes = []) =>
  [...new Set([...Object.keys(TERMS_TYPE_LABELS), ...usedTypes.filter(Boolean)])].map((value) => ({
    value,
    label: termsTypeLabel(value),
  }));

/** These types print every active row, so "default" has no meaning for them. */
export const isMultiRowTermsType = (type) => {
  const key = String(type ?? "");
  return (
    key === PURCHASE_ORDER_PDF_CLAUSE ||
    key === B2B_SALES_ORDER_PDF_CLAUSE ||
    key.startsWith(QUOTATION_PDF_PREFIX)
  );
};
