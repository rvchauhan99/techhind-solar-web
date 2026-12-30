"use client";

import { useState } from "react";
import BomImpactList from "@/app/bill-of-material/components/BomImpactList";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DIALOG_FORM_XL } from "@/utils/formConstants";

const plural = (n) => `${n} BOM${n > 1 ? "s" : ""}`;

/**
 * Bills of Material linked to an Item Kit, to choose where its items are taken over.
 * While saving a change every BOM is ticked, except one that was left out of an earlier update.
 *
 * @param {{ name: string, rows: Array, isSaving: boolean, onConfirm: (ids: number[]) => void, onClose: () => void,
 *   hasNewItems: boolean }} props `hasNewItems`: opened by saving a change, not from the list.
 */
export default function ItemKitUpdateDialog({ name, rows, hasNewItems, isSaving, onConfirm, onClose }) {
  const [selected, setSelected] = useState(() =>
    rows.filter((row) => row.status === "update" && !(hasNewItems && row.was_outdated)).map((row) => row.id)
  );
  const count = selected.length;
  let action = count ? `Update ${plural(count)}` : "Update";
  if (hasNewItems) action = count ? `Save and update ${plural(count)}` : "Save Item Kit only";

  return (
    <Dialog open onOpenChange={(open) => !open && !isSaving && onClose()}>
      <DialogContent className={DIALOG_FORM_XL} showCloseButton>
        <DialogHeader className="shrink-0">
          <DialogTitle className="text-base font-semibold">
            {hasNewItems ? "Update linked Bills of Material" : `Linked Bills of Material: ${name}`}
          </DialogTitle>
          <DialogDescription>
            The selected Bills of Material get the new items. The others keep their items and show as Not updated. Saved
            quotations, orders and project prices do not change.
          </DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1 [scrollbar-width:thin]">
          <BomImpactList rows={rows} selected={selected} onChange={setSelected} disabled={isSaving} />
        </div>
        <DialogFooter className="shrink-0">
          <Button variant="outline" size="sm" onClick={onClose} disabled={isSaving}>
            {hasNewItems ? "Back" : "Close"}
          </Button>
          <Button size="sm" onClick={() => onConfirm(selected)} disabled={isSaving || (!hasNewItems && !count)} loading={isSaving}>
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
