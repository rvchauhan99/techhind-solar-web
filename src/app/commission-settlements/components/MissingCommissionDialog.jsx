"use client";

import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import commissionSettlementService from "@/services/commissionSettlementService";
import { orderStageLabel } from "@/utils/commissionEntryStage";
import { formatDate } from "@/utils/dataTableUtils";
import { fmtMoney } from "../utils/settlementMoney";
import { roleLabel } from "../utils/roleFilters";

const SCOPES = [
  { value: "running", label: "Running orders" },
  { value: "completed", label: "Completed orders" },
];

const HINTS = {
  running: "Orders already past the stage set for the role. They also get their entry by themselves the next time the order is saved.",
  completed: "Completed orders without an entry. Check that the commission was not already paid outside the system before adding.",
};

const keyOf = (e) => `${e.order_id}:${e.role}`;

/** Orders whose commission should be in Unsettled by now but is not. The user picks what to add. */
export default function MissingCommissionDialog({ open, canAdd, onClose, onAdded }) {
  const [scope, setScope] = useState("running");
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async (nextScope) => {
    setLoading(true);
    setSelected(new Set());
    try {
      setData(await commissionSettlementService.listMissingEntries(nextScope));
    } catch (e) {
      setData(null);
      toast.error(e?.response?.data?.message || "Could not load missing entries");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) load(scope);
  }, [open, scope, load]);

  const rows = data?.entries ?? [];
  const noRate = data?.no_rate ?? [];
  const picked = rows.filter((e) => selected.has(keyOf(e)));
  const allPicked = rows.length > 0 && picked.length === rows.length;

  const toggle = (key) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const add = async () => {
    setSaving(true);
    try {
      const res = await commissionSettlementService.addMissingEntries(
        scope,
        picked.map(({ order_id, role }) => ({ order_id, role }))
      );
      toast.success(`${res?.count ?? picked.length} commission ${res?.count === 1 ? "entry" : "entries"} added to Unsettled`);
      onAdded?.();
      // The request is committed just after it answers.
      setTimeout(() => load(scope), 300);
    } catch (e) {
      toast.error(e?.response?.data?.message || "Could not add the entries");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose?.()}>
      <DialogContent className="flex max-h-[85vh] max-w-4xl flex-col gap-3 sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>Missing commission entries</DialogTitle>
          <DialogDescription className="text-xs">{HINTS[scope]}</DialogDescription>
        </DialogHeader>

        <div className="flex items-center gap-1">
          {SCOPES.map((s) => (
            <Button
              key={s.value}
              type="button"
              size="sm"
              variant={scope === s.value ? "default" : "outline"}
              className="h-7 px-2 text-xs"
              disabled={loading || saving}
              onClick={() => setScope(s.value)}
            >
              {s.label}
            </Button>
          ))}
          {!loading && data && (
            <span className="ml-auto text-xs text-muted-foreground">
              {data.count} {data.count === 1 ? "entry" : "entries"} · ₹{fmtMoney(data.amount)}
              {data.count > rows.length ? ` · first ${rows.length} shown` : ""}
            </span>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-auto rounded-lg border">
          {loading ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Loading…</p>
          ) : rows.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted-foreground">Nothing is missing here.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="w-8 px-2 py-1.5">
                    {canAdd && (
                      <Checkbox
                        checked={allPicked}
                        onCheckedChange={(v) => setSelected(v ? new Set(rows.map(keyOf)) : new Set())}
                        aria-label="Select all"
                      />
                    )}
                  </th>
                  <th className="px-2 py-1.5 font-semibold">Order</th>
                  <th className="px-2 py-1.5 font-semibold">Date</th>
                  <th className="px-2 py-1.5 font-semibold">Customer</th>
                  <th className="px-2 py-1.5 font-semibold">Order stage</th>
                  <th className="px-2 py-1.5 font-semibold">Role</th>
                  <th className="px-2 py-1.5 font-semibold">User</th>
                  <th className="px-2 py-1.5 text-right font-semibold">Amount</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr key={keyOf(e)} className="border-t">
                    <td className="px-2 py-1">
                      {canAdd && (
                        <Checkbox
                          checked={selected.has(keyOf(e))}
                          onCheckedChange={() => toggle(keyOf(e))}
                          aria-label={`Select ${e.order_number} ${roleLabel(e.role)}`}
                        />
                      )}
                    </td>
                    <td className="px-2 py-1 whitespace-nowrap">{e.order_number || `#${e.order_id}`}</td>
                    <td className="px-2 py-1 whitespace-nowrap">{formatDate(e.order_date)}</td>
                    <td className="px-2 py-1">{e.customer_name || "-"}</td>
                    <td className="px-2 py-1">{orderStageLabel(e.current_stage_key) || "-"}</td>
                    <td className="px-2 py-1 whitespace-nowrap">{roleLabel(e.role)}</td>
                    <td className="px-2 py-1">{e.beneficiary_name || "-"}</td>
                    <td className="px-2 py-1 text-right whitespace-nowrap">₹{fmtMoney(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {!loading && noRate.length > 0 && (
          <details className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <summary className="cursor-pointer font-medium">
              {noRate.length} {noRate.length === 1 ? "person has" : "people have"} no rate in the commission master, so no entry can be
              made
            </summary>
            <ul className="mt-1.5 max-h-32 space-y-0.5 overflow-auto">
              {noRate.map((p) => (
                <li key={`${p.user_id}:${p.role}`}>
                  {p.name || `User ${p.user_id}`} · {roleLabel(p.role)} · {p.orders} {p.orders === 1 ? "order" : "orders"}
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
          {canAdd && (
            <Button type="button" size="sm" onClick={add} disabled={!picked.length || saving || loading}>
              {saving
                ? "Adding…"
                : `Add selected (${picked.length})${picked.length ? ` · ₹${fmtMoney(picked.reduce((s, e) => s + Number(e.amount), 0))}` : ""}`}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
