"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import AutocompleteField from "@/components/common/AutocompleteField";
import Loader from "@/components/common/Loader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import billOfMaterialService from "@/services/billOfMaterialService";
import productService from "@/services/productService";
import { DIALOG_FORM_XL } from "@/utils/formConstants";
import { formatProductAutocompleteLabel } from "@/utils/productAutocompleteLabel";
import BomImpactList, { selectableIds } from "./BomImpactList";

const errorText = (error, fallback) => error?.response?.data?.message || error?.message || fallback;

const productLabel = (p) =>
  p ? [formatProductAutocompleteLabel(p), p.product_type_name && `(${p.product_type_name})`].filter(Boolean).join(" ") : "";

/** Replace one item by another in many Bills of Material at once. */
export default function ReplaceItemDialog({ onClose, onReplaced }) {
  const [products, setProducts] = useState(null);
  const [current, setCurrent] = useState(null);
  const [replacement, setReplacement] = useState(null);
  const [rows, setRows] = useState(null);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    // Also the inactive ones: a BOM can still hold them.
    productService
      .getProducts({ limit: 10000, visibility: "all" })
      .then((res) => setProducts((res?.result || res)?.data || []))
      .catch((err) => {
        setProducts([]);
        setError(errorText(err, "Failed to load products"));
      });
  }, []);

  const replacements = useMemo(
    () =>
      (products || []).filter(
        (p) =>
          p.is_active !== false &&
          !p.deleted_at &&
          current &&
          p.id !== current.id &&
          Number(p.product_type_id) === Number(current.product_type_id)
      ),
    [products, current]
  );

  useEffect(() => {
    if (!current || !replacement) return undefined;
    let ignore = false;
    billOfMaterialService
      .previewItemReplace({ from_product_id: current.id, to_product_id: replacement.id })
      .then(({ boms }) => {
        if (ignore) return;
        setRows(boms);
        setSelected(selectableIds(boms));
      })
      .catch((err) => {
        if (!ignore) setError(errorText(err, "Failed to load Bills of Material"));
      });
    return () => {
      ignore = true;
    };
  }, [current, replacement, reload]);

  const clearList = () => {
    setRows(null);
    setSelected([]);
    setError(null);
  };

  const handleReplace = async () => {
    setSaving(true);
    try {
      const { updated } = await billOfMaterialService.replaceItem({
        from_product_id: current.id,
        to_product_id: replacement.id,
        bom_ids: selected,
      });
      toast.success(`Item replaced in ${updated} Bill${updated > 1 ? "s" : ""} of Material`);
      onReplaced();
    } catch (err) {
      clearList();
      setError(errorText(err, "Failed to replace the item"));
      setReload((n) => n + 1);
    } finally {
      setSaving(false);
    }
  };

  const units = current && replacement && current.measurement_unit_name !== replacement.measurement_unit_name;

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className={DIALOG_FORM_XL} showCloseButton>
        <DialogHeader className="shrink-0">
          <DialogTitle className="text-base font-semibold">Replace Item</DialogTitle>
          <DialogDescription>
            Select the current item and the new item, then the Bills of Material to change. Saved quotations, orders and
            project prices do not change.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]">
          {products === null ? (
            <Loader />
          ) : (
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              <AutocompleteField
                name="replace_current"
                label="Current Item"
                required
                options={products}
                getOptionLabel={productLabel}
                value={current}
                onChange={(e, value) => {
                  setCurrent(value || null);
                  setReplacement(null);
                  clearList();
                }}
                placeholder="Type to search..."
                disabled={saving}
                usePortal
              />
              <AutocompleteField
                name="replace_new"
                label="New Item"
                required
                options={replacements}
                getOptionLabel={productLabel}
                value={replacement}
                onChange={(e, value) => {
                  setReplacement(value || null);
                  clearList();
                }}
                placeholder="Type to search..."
                disabled={saving || !current}
                usePortal
                helperText="Items of the same product type"
              />
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          )}
          {units && (
            <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm">
              The unit is different: {current.measurement_unit_name || "none"} → {replacement.measurement_unit_name || "none"}.
              The quantity stays the same, please check it.
            </p>
          )}
          {current && replacement && !rows && !error && <Loader />}
          {rows && !rows.length && <p className="text-sm text-muted-foreground">No Bill of Material has this item.</p>}
          {rows?.length > 0 && (
            <BomImpactList
              rows={rows}
              selected={selected}
              onChange={setSelected}
              disabled={saving}
              changeText={(row) => `Qty ${row.quantity} stays the same`}
            />
          )}
        </div>
        <DialogFooter className="shrink-0">
          <Button variant="outline" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button size="sm" onClick={handleReplace} disabled={saving || !selected.length} loading={saving}>
            {selected.length ? `Replace in ${selected.length} BOM${selected.length > 1 ? "s" : ""}` : "Replace"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
