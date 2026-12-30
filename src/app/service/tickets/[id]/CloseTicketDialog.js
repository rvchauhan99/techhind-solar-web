"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import serviceTicketService from "@/services/serviceTicketService";
import stockService from "@/services/stockService";
import { toastError, toastSuccess } from "@/utils/toast";

const errorText = (err, fallback) => err?.response?.data?.message || fallback;

/** Serial numbers in stock, shown in place. A scanned serial (scanners end with Enter) is selected directly. */
function SerialPicker({ id, options, value, max, onChange }) {
  const [search, setSearch] = useState("");
  const term = search.trim().toLowerCase();
  const visible = options.filter((serial) => serial.toLowerCase().includes(term));
  const full = value.length >= max;

  const toggle = (serial) => {
    if (value.includes(serial)) onChange(value.filter((s) => s !== serial));
    else if (!full) onChange([...value, serial]);
  };

  const handleKeyDown = (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const match = options.find((serial) => serial.toLowerCase() === term);
    if (!match) return;
    if (!value.includes(match)) toggle(match);
    setSearch("");
  };

  return (
    <div>
      <label className="mb-1 block text-xs font-medium" htmlFor={id}>
        Serial numbers used ({value.length} / {max})<span className="ml-0.5 text-destructive">*</span>
      </label>
      <Input
        id={id}
        value={search}
        placeholder="Search or scan serial…"
        autoComplete="off"
        onChange={(e) => setSearch(e.target.value)}
        onKeyDown={handleKeyDown}
      />
      <div className="mt-1.5 max-h-36 overflow-y-auto rounded-md border border-border">
        {visible.length === 0 ? (
          <p className="p-2 text-xs text-muted-foreground">No serial numbers in stock</p>
        ) : (
          visible.map((serial) => {
            const checked = value.includes(serial);
            return (
              <label key={serial} className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm hover:bg-accent">
                <input type="checkbox" checked={checked} disabled={!checked && full} onChange={() => toggle(serial)} />
                <span className="break-all">{serial}</span>
              </label>
            );
          })
        )}
      </div>
    </div>
  );
}

/** One part: how many were used, and which serials when the part is tracked by serial. */
function MaterialRow({ line, onChange }) {
  const [serialOptions, setSerialOptions] = useState([]);
  const { serial_required, product_id, warehouse_id } = line;

  useEffect(() => {
    if (!serial_required || !warehouse_id) return undefined;
    const controller = new AbortController();
    stockService
      .getAvailableSerials(product_id, warehouse_id, { signal: controller.signal })
      .then((res) => {
        const rows = res?.result ?? res?.data ?? res ?? [];
        setSerialOptions((Array.isArray(rows) ? rows : []).map((s) => s.serial_number));
      })
      .catch((err) => {
        if (!controller.signal.aborted) toastError(errorText(err, "Failed to load serial numbers"));
      });
    return () => controller.abort();
  }, [serial_required, product_id, warehouse_id]);

  const used = Number(line.used) || 0;
  return (
    <div className="rounded-md border border-border p-3 space-y-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium text-foreground break-words">{line.product_name || `Product #${product_id}`}</p>
          <p className="text-xs text-muted-foreground">
            {line.warehouse_name || "No warehouse"} · Requested {line.requested_quantity} ·{" "}
            {line.reserved_quantity > 0 ? `Reserved ${line.reserved_quantity}` : "Not reserved"} · In stock {line.quantity_on_hand}
          </p>
        </div>
        <div className="w-24 shrink-0">
          <label className="mb-1 block text-xs font-medium" htmlFor={`used-${line.material_request_item_id}`}>Used</label>
          <Input
            id={`used-${line.material_request_item_id}`}
            type="number"
            min={0}
            max={line.requested_quantity}
            step={1}
            value={line.used}
            onChange={(e) => onChange({ used: e.target.value })}
          />
        </div>
      </div>
      {serial_required && used > 0 && (
        <SerialPicker
          id={`serials-${line.material_request_item_id}`}
          options={serialOptions}
          value={line.serials}
          max={used}
          onChange={(serials) => onChange({ serials })}
        />
      )}
    </div>
  );
}

export default function CloseTicketDialog({ open, onOpenChange, ticketId, ticketNo, onClosed }) {
  const [lines, setLines] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setLines(null);
    serviceTicketService
      .getClosingMaterials(ticketId)
      .then((res) => {
        if (!active) return;
        setLines((res?.result || []).map((line) => ({ ...line, used: String(line.reserved_quantity), serials: [] })));
      })
      .catch((err) => {
        if (!active) return;
        toastError(errorText(err, "Failed to load the parts of this ticket"));
        onOpenChange(false);
      });
    return () => {
      active = false;
    };
  }, [open, ticketId, onOpenChange]);

  const update = (itemId, patch) =>
    setLines((prev) => prev.map((l) => (l.material_request_item_id === itemId ? { ...l, ...patch } : l)));

  const problem = (lines || []).reduce((found, l) => {
    if (found) return found;
    const used = Number(l.used);
    if (l.used === "" || !Number.isInteger(used) || used < 0) return `Enter the used quantity of ${l.product_name}`;
    if (used > l.requested_quantity) return `${l.product_name}: used cannot be more than the requested ${l.requested_quantity}`;
    if (l.serial_required && l.serials.length !== used) return `${l.product_name}: select ${used} serial number(s)`;
    return null;
  }, null);

  const handleClose = async () => {
    setSaving(true);
    try {
      await serviceTicketService.closeServiceTicket(ticketId, {
        materials: lines.map((l) => ({
          material_request_item_id: l.material_request_item_id,
          used_quantity: Number(l.used),
          serial_numbers: l.serial_required ? l.serials : [],
        })),
      });
      toastSuccess("Ticket closed successfully");
      onOpenChange(false);
      onClosed();
    } catch (err) {
      toastError(errorText(err, "Failed to close the ticket"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !saving && onOpenChange(next)}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Close Ticket {ticketNo}</DialogTitle>
          <DialogDescription>
            {lines?.length === 0
              ? "No parts are open on this ticket. Stock will not change."
              : "Enter the parts that were used. They are deducted from stock; the rest of the reserved quantity is given back."}
          </DialogDescription>
        </DialogHeader>
        {lines === null ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading parts…</p>
        ) : (
          lines.length > 0 && (
            <div className="max-h-[55vh] space-y-3 overflow-y-auto pr-1">
              {lines.map((line) => (
                <MaterialRow
                  key={line.material_request_item_id}
                  line={line}
                  onChange={(patch) => update(line.material_request_item_id, patch)}
                />
              ))}
            </div>
          )
        )}
        <DialogFooter className="sm:items-center">
          {problem && <p className="text-xs text-destructive sm:mr-auto">{problem}</p>}
          <Button variant="outline" disabled={saving} onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={saving || lines === null || Boolean(problem)} onClick={handleClose}>
            {saving ? "Closing…" : "Close Ticket"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
