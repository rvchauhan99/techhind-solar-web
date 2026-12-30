"use client";

import { Box, Grid, Typography } from "@mui/material";
import { IconPlus, IconTrash } from "@tabler/icons-react";
import productService from "@/services/productService";
import { formatProductAutocompleteLabel } from "@/utils/productAutocompleteLabel";
import Input from "@/components/common/Input";
import AutocompleteField from "@/components/common/AutocompleteField";
import { Button } from "@/components/ui/button";
import { COMPACT_FORM_SPACING, COMPACT_SECTION_HEADER_STYLE } from "@/utils/formConstants";
import {
  syncTotalFromCapacityAndRate,
  syncRateFromCapacityAndTotal,
  roundToRupee,
  roundToPaise,
  toWholeRupeeOrEmpty,
} from "@/app/quotation/components/quotation/quotationCalculations";

/** Any active product can be a special item. */
const searchProducts = async (q) => {
  const res = await productService.getProducts({ q: q || undefined, page: 1, limit: 20, is_active: true });
  return (res?.result?.data || []).map((p) => ({ id: p.id, name: formatProductAutocompleteLabel(p) }));
};

const isBlank = (v) => v === "" || v === null || v === undefined;
const toNumber = (v) => (isBlank(v) ? null : Number(v));
const comboKey = (row) => row.project_options.map((o) => Number(o.id)).sort((a, b) => a - b).join(",");

/** [rate field, total field] of the price and of the base price. */
const PRICE = ["price_per_kwa", "total_project_value"];
const BASE = ["base_price_per_kw", "base_total_value"];

const emptyRow = () => ({
  project_options: [],
  price_per_kwa: "",
  total_project_value: "",
  base_price_per_kw: "",
  base_total_value: "",
  special_items: [],
});

export const toOptionRows = (priceOptions) =>
  (Array.isArray(priceOptions) ? priceOptions : []).map((o) => ({
    project_options: o.options.map(({ id, name }) => ({ id, name })),
    price_per_kwa: isBlank(o.price_per_kwa) ? "" : roundToPaise(o.price_per_kwa),
    total_project_value: toWholeRupeeOrEmpty(o.total_project_value),
    base_price_per_kw: isBlank(o.base_price_per_kw) ? "" : roundToPaise(o.base_price_per_kw),
    base_total_value: toWholeRupeeOrEmpty(o.base_total_value),
    special_items: o.special_items.map((i) => ({
      product: { id: i.product_id, name: i.product_name || `#${i.product_id}` },
      quantity: Number(i.quantity),
    })),
  }));

/** The capacity changed: rates stay, totals follow. */
export const withCapacity = (rows, capacity) =>
  rows.map((row) => {
    const next = { ...row };
    [PRICE, BASE].forEach(([rateKey, totalKey]) => {
      if (isBlank(row[rateKey])) return;
      const total = syncTotalFromCapacityAndRate({ project_capacity: capacity, price_per_kw: row[rateKey] });
      if (total != null) next[totalKey] = total;
    });
    return next;
  });

export const toOptionsPayload = (rows, basePriceEnabled) =>
  rows.map((row) => ({
    project_option_ids: row.project_options.map((o) => Number(o.id)),
    price_per_kwa: toNumber(row.price_per_kwa),
    total_project_value: toNumber(row.total_project_value),
    ...(basePriceEnabled
      ? { base_price_per_kw: toNumber(row.base_price_per_kw), base_total_value: toNumber(row.base_total_value) }
      : {}),
    special_items: row.special_items.map((i) => ({ product_id: Number(i.product.id), quantity: Number(i.quantity) })),
  }));

/** @returns {Record<string, string>} errors by `<row>.<field>` or `<row>.item.<item>` */
export const validateOptionRows = (rows) => {
  const errors = {};
  const seen = new Set();
  rows.forEach((row, index) => {
    const key = comboKey(row);
    if (!key) errors[`${index}.project_options`] = "Select an option";
    else if (seen.has(key)) errors[`${index}.project_options`] = "This option or combination is already added";
    seen.add(key);
    if (!(Number(row.total_project_value) > 0)) errors[`${index}.total_project_value`] = "Enter the price";
    if (!isBlank(row.base_total_value) && !(Number(row.base_total_value) > 0)) {
      errors[`${index}.base_total_value`] = "Base price must be greater than 0";
    }
    const products = new Set();
    row.special_items.forEach((item, i) => {
      const id = item.product?.id;
      if (!id) errors[`${index}.item.${i}`] = "Select the item";
      else if (products.has(id)) errors[`${index}.item.${i}`] = "This item is already added";
      else if (!(Number(item.quantity) > 0)) errors[`${index}.item.${i}`] = "Enter the quantity";
      products.add(id);
    });
  });
  return errors;
};

/** Options and combinations of a project price, each with its own price, base price and special items. */
export default function ProjectPriceOptions({ masterOptions, rows, onChange, capacity, basePriceEnabled, errors = {} }) {
  const noCapacity = !(Number(capacity) > 0);
  const patchRow = (index, patch) => onChange(rows.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  const patchItem = (index, itemIndex, patch) =>
    patchRow(index, {
      special_items: rows[index].special_items.map((item, i) => (i === itemIndex ? { ...item, ...patch } : item)),
    });

  const changeRate = (index, [rateKey, totalKey], raw) => {
    const total = syncTotalFromCapacityAndRate({ project_capacity: capacity, price_per_kw: raw });
    patchRow(index, { [rateKey]: raw === "" ? "" : Number(raw), [totalKey]: raw === "" ? "" : (total ?? rows[index][totalKey]) });
  };
  const changeTotal = (index, [rateKey, totalKey], raw) => {
    if (raw === "" || Number.isNaN(Number(raw))) {
      patchRow(index, { [totalKey]: "", [rateKey]: "" });
      return;
    }
    const total = roundToRupee(raw);
    const rate = syncRateFromCapacityAndTotal({ project_capacity: capacity, total_project_value: total });
    patchRow(index, { [totalKey]: total, ...(rate != null ? { [rateKey]: rate } : {}) });
  };

  const priceFields = (index, pair, rateLabel, totalLabel, required) =>
    [
      [pair[0], rateLabel, "0.01", changeRate],
      [pair[1], totalLabel, "1", changeTotal],
    ].map(([field, label, step, change]) => (
      <Grid item size={{ xs: 12, sm: 6, md: 3 }} key={field}>
        <Input
          fullWidth
          size="small"
          type="number"
          label={label}
          name={`option_${index}_${field}`}
          value={rows[index][field]}
          onChange={(e) => change(index, pair, e.target.value)}
          error={!!errors[`${index}.${field}`]}
          helperText={errors[`${index}.${field}`]}
          required={required}
          disabled={noCapacity}
          inputProps={{ step }}
        />
      </Grid>
    ));

  // Companies that sell only full projects have no active option in the master: nothing to show.
  if (!masterOptions.length && !rows.length) return null;

  return (
    <>
      <Box sx={COMPACT_SECTION_HEADER_STYLE}>
        <Typography variant="subtitle1" fontWeight={600}>Project Options</Typography>
      </Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1 }}>
        The price above is for the full project. Add a price here for each option or combination you want to sell. It can then be chosen in the quotation.
      </Typography>
      {rows.map((row, index) => (
        <div key={index} className="mb-2 rounded-md border border-border p-2" data-testid={`project-option-${index}`}>
          <div className="flex items-start gap-2">
            <div className="flex-1 min-w-0">
              <AutocompleteField
                name={`option_${index}_project_options`}
                label="Option (select more than one for a combination)"
                multiple
                required
                usePortal
                options={masterOptions}
                getOptionLabel={(o) => o?.name ?? ""}
                value={row.project_options}
                onChange={(e, list) => patchRow(index, { project_options: list || [] })}
                error={!!errors[`${index}.project_options`]}
                helperText={errors[`${index}.project_options`]}
                placeholder="Select option"
              />
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="mt-6 size-8 text-destructive hover:text-destructive"
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
              title="Remove option"
              aria-label="Remove option"
            >
              <IconTrash className="size-4" />
            </Button>
          </div>
          <Grid container spacing={COMPACT_FORM_SPACING} sx={{ mt: 0.5 }}>
            {priceFields(index, PRICE, "Price per KWA", "Total Project Value", true)}
            {basePriceEnabled && priceFields(index, BASE, "Base Price per KW", "Base Total Value", false)}
          </Grid>
          {row.special_items.length > 0 && (
            <p className="mt-2 text-xs font-semibold text-muted-foreground">Special items (their cost is included in this price)</p>
          )}
          {row.special_items.map((item, itemIndex) => (
            <div key={itemIndex} className="mt-1 flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <AutocompleteField
                  name={`option_${index}_item_${itemIndex}`}
                  usePortal
                  asyncLoadOptions={searchProducts}
                  getOptionLabel={(o) => o?.name ?? ""}
                  value={item.product}
                  onChange={(e, product) => patchItem(index, itemIndex, { product: product || null })}
                  placeholder="Type to search item..."
                  error={!!errors[`${index}.item.${itemIndex}`]}
                  helperText={errors[`${index}.item.${itemIndex}`]}
                />
              </div>
              <div className="w-28">
                <Input
                  fullWidth
                  size="small"
                  type="number"
                  name={`option_${index}_item_${itemIndex}_quantity`}
                  value={item.quantity}
                  onChange={(e) => patchItem(index, itemIndex, { quantity: e.target.value })}
                  placeholder="Quantity"
                  inputProps={{ min: 0, "aria-label": "Quantity" }}
                />
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-8"
                onClick={() => patchRow(index, { special_items: row.special_items.filter((_, i) => i !== itemIndex) })}
                title="Remove item"
                aria-label="Remove item"
              >
                <IconTrash className="size-4" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="mt-1"
            onClick={() => patchRow(index, { special_items: [...row.special_items, { product: null, quantity: "" }] })}
          >
            <IconPlus className="size-4" /> Add special item
          </Button>
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" disabled={noCapacity} onClick={() => onChange([...rows, emptyRow()])}>
        <IconPlus className="size-4" /> Add option
      </Button>
      {noCapacity && (
        <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
          Enter the project capacity first
        </Typography>
      )}
    </>
  );
}
