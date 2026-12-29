/**
 * Choosing a substitute item for a project BOM line on the quotation form.
 * `formData.bom_lines` holds only the lines that have a choice:
 *   { bom_line_index, original_product_id, product_id, quantity, type, sectionKey, options[] }
 * The server re-checks every choice and takes the price effect from the BOM master.
 */
import { computeProjectCapacityFromPanel, rateFromTotalAndCapacity } from "./quotationCalculations";

export const TYPE_TO_SECTION = {
    structure: "structure",
    panel: "panel",
    inverter: "inverter",
    battery: "battery",
    "hybrid inverter": "hybridInverter",
    acdb: "acdb",
    dcdb: "dcdb",
    "ac cable": "cable",
    "dc cable": "cable",
    "la cable": "cable",
    "earthing cable": "cable",
    accessories: "accessories",
    accessory: "accessories",
    earthing: "earthing",
    la: "la",
};

/** Form fields per product type: single-product prefix and / or multi-row list. */
const TYPE_TO_FIELDS = {
    structure: { prefix: "structure", list: "structure_items" },
    panel: { prefix: "panel", makes: true, size: true, props: "panel", fallback: "panel" },
    inverter: { prefix: "inverter", makes: true, size: true, props: "inverter", fallback: "inverter" },
    battery: { prefix: "battery", makes: true, size: true, props: "battery", fallback: "battery" },
    "hybrid inverter": { prefix: "hybrid_inverter", makes: true, size: true, props: "hybrid_inverter", fallback: "hybridInverter" },
    acdb: { prefix: "acdb" },
    dcdb: { prefix: "dcdb" },
    "ac cable": { prefix: "cable_ac", list: "cable_ac_items", makes: true, fallback: "cable_ac" },
    "dc cable": { prefix: "cable_dc", list: "cable_dc_items", makes: true, fallback: "cable_dc" },
    "la cable": { list: "cable_la_items" },
    "earthing cable": { list: "cable_earthing_items" },
    accessories: { list: "accessories_items" },
    accessory: { list: "accessories_items" },
    earthing: { prefix: "earthing", makes: true, fallback: "earthing" },
    la: { prefix: "la", makes: true, fallback: "la" },
};

export const normType = (v) => (v || "").toString().toLowerCase().trim().replace(/\s+/g, " ");
const toEffect = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const isBlank = (v) => v === "" || v === null || v === undefined;

const toOption = (p, isMain) => ({
    id: Number(p.id),
    product_name: p.product_name || `Product #${p.id}`,
    product_make_id: p.product_make_id ?? p.productMake?.id ?? null,
    product_make_name: p.product_make_name ?? p.productMake?.name ?? null,
    capacity: p.capacity ?? null,
    price_effect: isMain ? 0 : toEffect(p.price_effect),
    is_main: isMain,
});

const toLine = ({ index, originalId, productId, quantity, typeName, options }) => {
    const type = normType(typeName);
    return {
        bom_line_index: index,
        original_product_id: Number(originalId),
        product_id: Number(productId),
        quantity,
        type,
        sectionKey: TYPE_TO_SECTION[type] || "accessories",
        options,
    };
};

/** From the project's BOM (project selected on the form). */
export function buildBomLinesFromProject(bomDetails) {
    return (Array.isArray(bomDetails) ? bomDetails : [])
        .map((item, index) => {
            const main = item?.product;
            const subs = (item?.substitute_products || []).filter((p) => p?.id != null);
            if (!main?.id || subs.length === 0) return null;
            return toLine({
                // With a project option some lines are left out; the server sends the position in the full BOM.
                index: item.bom_line_index ?? index,
                originalId: main.id,
                productId: main.id,
                quantity: item.quantity,
                typeName: main.productType?.name,
                options: [toOption(main, true), ...subs.map((p) => toOption(p, false))],
            });
        })
        .filter(Boolean);
}

/** From a saved quotation (edit). */
export function buildBomLinesFromSnapshot(bomSnapshot) {
    return (Array.isArray(bomSnapshot) ? bomSnapshot : [])
        .map((line) => {
            const saved = line?.substitute_options;
            if (!Array.isArray(saved) || saved.length < 2) return null;
            return toLine({
                index: line.bom_line_index ?? null,
                originalId: line.original_product_id ?? line.product_id,
                productId: line.product_id,
                quantity: line.quantity,
                typeName: line.product_type_name,
                options: saved.map((p) => toOption(p, !!p.is_main)),
            });
        })
        .filter(Boolean);
}

export const getSelectedOption = (line) =>
    line.options.find((o) => o.id === line.product_id) || line.options.find((o) => o.is_main) || null;

export const isLineSwapped = (line) => line.product_id !== line.original_product_id;

export const getTotalPriceEffect = (lines) =>
    (Array.isArray(lines) ? lines : [])
        .filter(isLineSwapped)
        .reduce((sum, line) => sum + toEffect(getSelectedOption(line)?.price_effect), 0);

/** Every line with a choice is sent, so the server never has to guess. */
export const toSubstituteSelections = (lines) =>
    (Array.isArray(lines) ? lines : []).map((line) => ({
        bom_line_index: line.bom_line_index,
        original_product_id: line.original_product_id,
        product_id: line.product_id,
    }));

/**
 * Form patch for choosing `optionId` on a line: product fields, capacity (panel) and project / base price.
 * @param {Array} products - full product list (has warranty, type and make)
 * @returns {{ patch: Record<string, unknown>, fallback: { key: string, product: object } | null } | null}
 */
export function buildSubstitutePatch(formData, line, optionId, products) {
    const option = line.options.find((o) => o.id === Number(optionId));
    if (!option || option.id === line.product_id) return null;

    const full = (products || []).find((p) => Number(p.id) === option.id);
    const product = { ...option, ...(full || {}) };
    const makeId = product.product_make_id ?? product.productMake?.id ?? null;
    const makeName = product.product_make_name ?? product.productMake?.name ?? null;
    const oldId = line.product_id;
    const fields = TYPE_TO_FIELDS[line.type] || {};
    const patch = {
        bom_lines: formData.bom_lines.map((l) => (l === line ? { ...l, product_id: option.id } : l)),
    };

    if (fields.list && Array.isArray(formData[fields.list])) {
        let replaced = false;
        patch[fields.list] = formData[fields.list].map((row) => {
            if (replaced || Number(row?.product_id) !== oldId) return row;
            replaced = true;
            return {
                ...row,
                product_id: option.id,
                description: product.properties?.structure?.material ?? product.product_description ?? row.description ?? "",
            };
        });
    }

    const { prefix } = fields;
    if (prefix && (isBlank(formData[`${prefix}_product`]) || Number(formData[`${prefix}_product`]) === oldId)) {
        patch[`${prefix}_product`] = option.id;
        if (fields.makes) patch[`${prefix}_make_ids`] = makeId != null ? [Number(makeId)] : [];
        if (fields.size) patch[`${prefix}_size`] = product.capacity ?? "";
        if (line.type === "structure") {
            patch.structure_material =
                product.properties?.structure?.material ?? product.product_description ?? product.product_name ?? "";
        }
        if (fields.props) {
            // Details that are not known are cleared, never kept from the previous item.
            const own = product.properties?.[fields.props];
            const extra = product.properties?.additional;
            patch[`${prefix}_warranty`] = extra?.warranty ?? own?.warranty ?? "";
            if (prefix === "panel" || prefix === "battery") patch[`${prefix}_type`] = own?.type ?? "";
            if (prefix === "panel") {
                patch.panel_performance_warranty = extra?.performance_warranty ?? own?.performance_warranty ?? "";
            }
        }
    }

    let capacity = formData.project_capacity;
    if (line.type === "panel") {
        const next = computeProjectCapacityFromPanel(product.capacity, line.quantity);
        if (next !== "") {
            capacity = next;
            patch.project_capacity = next;
        }
    }

    // Move project and base price by the difference, so a manually edited price is kept.
    const delta = toEffect(option.price_effect) - toEffect(getSelectedOption(line)?.price_effect);
    [
        ["total_project_value", "price_per_kw"],
        ["base_total_value", "base_price_per_kw"],
    ].forEach(([totalKey, rateKey]) => {
        if (isBlank(formData[totalKey])) return;
        const total = Number(formData[totalKey]) + delta;
        patch[totalKey] = total;
        const rate = rateFromTotalAndCapacity(total, capacity);
        if (rate != null) patch[rateKey] = rate;
    });

    return {
        patch,
        fallback: fields.fallback
            ? { key: fields.fallback, product: { ...product, product_make_id: makeId, product_make_name: makeName } }
            : null,
    };
}
