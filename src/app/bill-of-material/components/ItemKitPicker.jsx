"use client";

import { useState } from "react";
import { toast } from "sonner";
import { IconTrash, IconUnlink } from "@tabler/icons-react";
import AutocompleteField from "@/components/common/AutocompleteField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { getItemKitById, searchItemKits } from "@/services/itemKitService";
import { attachItemKit } from "./itemKitLinks";

const label = (row) => (row ? [row.code, row.name].filter(Boolean).join(" - ") : "");

/** Take common items from one or more Item Kits, and the list of those used on this BOM. */
export default function ItemKitPicker({ rows, links, onChange, productTypeOf, disabled = false }) {
  const [picked, setPicked] = useState(null);

  const loadOptions = async (q) =>
    (await searchItemKits({ q })).filter((row) => !links.some((link) => Number(link.item_kit_id) === Number(row.id)));

  const handlePick = async (e, value) => {
    if (!value?.id) return;
    setPicked(value);
    try {
      const itemKit = await getItemKitById(value.id);
      const result = attachItemKit({ rows, links, itemKit, productTypeOf });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      onChange({ rows: result.rows, links: [...links, result.link] });
      toast.success(`${result.rows.length - rows.length} items added from ${itemKit.name}`);
      if (result.kept.length) toast.info(`Already here, quantity kept: ${result.kept.join(", ")}`);
      if (result.skipped.length) toast.info(`Not added, already a substitute here: ${result.skipped.join(", ")}`);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to load the Item Kit");
    } finally {
      setPicked(null);
    }
  };

  const unlink = (link, removeItems) =>
    onChange({
      links: links.filter((l) => l !== link),
      rows: removeItems
        ? rows.filter((row) => !link.lines.some((l) => Number(l.product_id) === Number(row.product_id)))
        : rows,
    });

  return (
    <div className="mb-2 grid grid-cols-1 gap-2 md:grid-cols-3">
      <AutocompleteField
        name="add_item_kit"
        label="Add Item Kit"
        asyncLoadOptions={loadOptions}
        getOptionLabel={label}
        value={picked}
        onChange={handlePick}
        placeholder="Search Item Kit..."
        disabled={disabled || !!picked}
        loading={!!picked}
        usePortal
        helperText="Its items are added below. You can add more than one."
      />
      {links.length > 0 && (
        <ul className="space-y-1 md:col-span-2" aria-label="Item Kits used here">
          {links.map((link) => {
            const used = link.lines.filter((l) => rows.some((row) => Number(row.product_id) === Number(l.product_id)));
            return (
              <li
                key={link.item_kit_id}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/20 px-2 py-1 text-sm"
              >
                <span className="font-medium">{link.name}</span>
                <span className="text-xs text-muted-foreground">
                  {used.length} of {link.lines.length} items
                </span>
                {link.is_outdated && (
                  <Badge variant="accent" title="Open the Item Kit and press Linked BOMs to update">
                    Not updated
                  </Badge>
                )}
                <span className="ml-auto flex gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 gap-1"
                    onClick={() => unlink(link, false)}
                    disabled={disabled}
                    title="Items stay in this BOM and no longer follow the Item Kit"
                  >
                    <IconUnlink className="size-4" />
                    Unlink
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 gap-1 text-destructive hover:text-destructive"
                    onClick={() => unlink(link, true)}
                    disabled={disabled}
                    title="Remove the Item Kit and its items from this BOM"
                  >
                    <IconTrash className="size-4" />
                    Remove items
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
