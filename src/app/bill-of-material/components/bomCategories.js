import { TECHNICAL_SECTIONS, sortTechnicalSections } from "@/app/quotation/components/quotation/quotationConfig";
import { TYPE_TO_SECTION, normType } from "@/app/quotation/components/quotation/bomSubstituteSelection";

const TYPE_SEQUENCE = Object.keys(TYPE_TO_SECTION);

/**
 * BOM rows by category, with the categories and sequence of the quotation form.
 * For display only: every row keeps its `index` in `bom_detail`, and that list is never re-ordered,
 * because saved quotations remember a chosen substitute by the position of its row.
 *
 * @param {Array} bomDetail
 * @param {{ allProducts: Array, productTypes: Array<{ id: number, name: string, display_order: number }> }} masters
 * @returns {Array<{ key: string, title: string, rows: Array<{ detail: object, index: number, typeName: string }> }>}
 *   `typeName` is set only where one category holds several product types (Cable).
 */
export function groupBomByCategory(bomDetail, { allProducts, productTypes }) {
  const typesById = new Map((productTypes || []).map((type) => [Number(type.id), type]));
  const productsById = new Map((allProducts || []).map((product) => [Number(product.id), product]));
  const typeOf = (product) =>
    typesById.get(Number(product?.product_type_id)) || { name: product?.product_type_name || "" };

  const rowsBySection = {};
  const ownSections = {};
  (bomDetail || []).forEach((detail, index) => {
    const typeName = typeOf(productsById.get(Number(detail.product_id)) || detail).name || "";
    const type = normType(typeName);
    let key = TYPE_TO_SECTION[type];
    if (!key) {
      // A type the quotation form has no section for gets a category of its own.
      key = type ? `type:${type}` : "other";
      if (type) ownSections[key] = { key, typeNames: [type], title: typeName };
    }
    if (!rowsBySection[key]) rowsBySection[key] = [];
    rowsBySection[key].push({ detail, index, type, typeName });
  });

  const typesInUse = (allProducts || []).filter((product) => product.is_active !== false).map(typeOf);
  return [
    ...sortTechnicalSections(typesInUse, [...TECHNICAL_SECTIONS, ...Object.values(ownSections)]),
    { key: "other", title: "Other", typeNames: [] },
  ]
    .filter((section) => rowsBySection[section.key])
    .map(({ key, title, typeNames }) => ({
      key,
      title,
      rows: rowsBySection[key]
        .sort((a, b) => TYPE_SEQUENCE.indexOf(a.type) - TYPE_SEQUENCE.indexOf(b.type) || a.index - b.index)
        .map(({ detail, index, typeName }) => ({ detail, index, typeName: typeNames.length > 1 ? typeName : "" })),
    }));
}
