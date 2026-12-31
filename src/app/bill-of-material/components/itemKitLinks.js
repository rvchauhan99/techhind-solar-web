/**
 * Item Kits used on a Bill of Material: [{ item_kit_id, name, is_outdated, lines }]. `lines` are the Item Kit's lines as
 * taken over. A BOM row belongs to an Item Kit when its product is one of those lines; the rows themselves stay as before.
 */

export const toLinks = (bom) =>
  (bom?.item_kit_links || []).map((link) => {
    const info = (bom.item_kits || []).find((s) => Number(s.id) === Number(link.item_kit_id));
    return { ...link, name: info?.name || `#${link.item_kit_id}`, is_outdated: !!info?.is_outdated };
  });

export const toLinksPayload = (links) => links.map(({ item_kit_id, lines }) => ({ item_kit_id, lines }));

const toRow = (line, takenIds) => {
  const substituteIds = (line.substitute_product_ids || []).map(Number).filter((id) => !takenIds.has(id));
  return {
    product_id: Number(line.product_id),
    quantity: Number(line.quantity),
    description: line.description || null,
    product_name: line.product_name || "",
    substitute_product_ids: substituteIds,
    substitute_products: (line.substitute_products || []).filter((p) => substituteIds.includes(Number(p.id))),
    substitute_price_effects: { ...(line.substitute_price_effects || {}) },
  };
};

/**
 * Take an Item Kit into the rows of a BOM. An item that is already there keeps its row and quantity.
 * @returns {{ error?: string, rows?: Array, link?: object, kept?: string[], skipped?: string[] }}
 */
export function attachItemKit({ rows, links, itemKit, productTypeOf }) {
  const items = itemKit.items || [];
  const other = links.find((link) =>
    link.lines.some((l) => items.some((i) => Number(i.product_id) === Number(l.product_id)))
  );
  if (other) {
    const item = items.find((i) => other.lines.some((l) => Number(l.product_id) === Number(i.product_id)));
    return { error: `${item.product_name} is also in Item Kit "${other.name}". Only one of them can be used here.` };
  }

  const rowIds = new Set(rows.map((r) => Number(r.product_id)));
  const isSubstitute = (id) => rows.some((r) => (r.substitute_product_ids || []).some((s) => Number(s) === id));
  const kept = [];
  const skipped = [];
  const added = [];
  items.forEach((item) => {
    const id = Number(item.product_id);
    if (rowIds.has(id)) kept.push(item.product_name);
    else if (isSubstitute(id)) skipped.push(item.product_name);
    else added.push(item);
  });
  const takenIds = new Set([...rowIds, ...added.map((i) => Number(i.product_id))]);
  return {
    rows: [...rows, ...added.map((item) => ({ ...toRow(item, takenIds), product_type_id: productTypeOf(item.product_id) }))],
    link: {
      item_kit_id: itemKit.id,
      name: itemKit.name,
      is_outdated: false,
      lines: items.map(({ line_key, product_id, quantity, description, substitute_product_ids, substitute_price_effects }) => ({
        line_key,
        product_id,
        quantity,
        description,
        substitute_product_ids,
        substitute_price_effects,
      })),
    },
    kept,
    skipped,
  };
}

/** The Item Kit a row comes from and its line there, or null for the BOM's own item. */
export function findRowLink(links, productId) {
  for (const link of links) {
    const line = link.lines.find((l) => Number(l.product_id) === Number(productId));
    if (line) return { link, line };
  }
  return null;
}
