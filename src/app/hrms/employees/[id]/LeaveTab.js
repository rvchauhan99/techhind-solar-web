"use client";

import { useCallback, useEffect, useState } from "react";
import { IconAdjustments, IconList, IconPencil, IconRestore } from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import Input from "@/components/common/Input";
import Loader from "@/components/common/Loader";
import { balanceHint, daysText, plusMinus, showDate, yearlyDays } from "@/app/hrms/leave-types/leaveRules";
import useModulePermission from "@/hooks/useModulePermission";
import { formatDateTime } from "@/utils/dateTime";
import { unwrap } from "@/lib/apiUnwrap";
import { getApiErrorMessage, toastErrorFromApi, toastSuccess } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";

const badgeFor = (n) => (n < 0 ? "destructive" : n === 0 ? "secondary" : "success");

function StatementTable({ statement }) {
  return (
    <div className="max-h-[60vh] overflow-auto">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-background">
          <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
            <th className="py-2 pr-3">Date</th>
            <th className="py-2 pr-3">Details</th>
            <th className="py-2 pr-3 text-right">Days</th>
            <th className="py-2 text-right">Balance</th>
          </tr>
        </thead>
        <tbody>
          {statement.data.length === 0 ? (
            <tr><td colSpan={4} className="py-3 text-muted-foreground">Nothing credited or used this year.</td></tr>
          ) : null}
          {statement.data.map((row, i) => (
            <tr key={i} className="border-b border-border/60 align-top">
              <td className="whitespace-nowrap py-2 pr-3">{showDate(row.date)}</td>
              <td className="py-2 pr-3">
                {row.text}
                {row.note || row.by ? (
                  <div className="text-xs text-muted-foreground">{[row.note, row.by, row.by && formatDateTime(row.at)].filter(Boolean).join(" · ")}</div>
                ) : null}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums">{plusMinus(row.days)}</td>
              <td className="py-2 text-right font-medium tabular-nums">{row.balance}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Leave balances of one employee: how each is made up, days set for this person, HR corrections. */
export default function LeaveTab({ employee }) {
  const perm = useModulePermission("hrms_employees");
  const [state, setState] = useState({ loading: true, error: "", balances: [], quotas: [], year: "" });
  const [dialog, setDialog] = useState(null); // { kind: "statement" | "adjust" | "yearly", row }
  const [statement, setStatement] = useState(null);
  const [form, setForm] = useState({ days: "", note: "" });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = unwrap(await hrmsService.listEmployeeLeaveQuotas(employee.id)) || {};
      setState({ loading: false, error: "", balances: res.balances || [], quotas: res.data || [], year: res.fy?.label });
    } catch (err) {
      setState((s) => ({ ...s, loading: false, error: getApiErrorMessage(err, "Leave balances could not be loaded") }));
    }
  }, [employee.id]);

  useEffect(() => {
    load();
  }, [load]);

  /** The person's own days, only when they differ from the leave type. */
  const ownQuota = (row) => {
    const quota = state.quotas.find((q) => q.leave_type_id === row.leave_type_id);
    return quota && yearlyDays(quota) !== yearlyDays(quota.leaveType) ? quota : null;
  };

  const open = async (kind, row) => {
    setError("");
    setForm({ days: kind === "yearly" ? String(row.yearly_leave) : "", note: "" });
    setStatement(null);
    setDialog({ kind, row });
    if (kind !== "statement") return;
    try {
      setStatement(unwrap(await hrmsService.getEmployeeLeaveStatement(employee.id, { leave_type_id: row.leave_type_id })));
    } catch (err) {
      setDialog(null);
      toastErrorFromApi(err, "Leave statement could not be loaded");
    }
  };

  const run = async (action, message) => {
    setSaving(true);
    setError("");
    try {
      await action();
      toastSuccess(message);
      setDialog(null);
      await load();
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not save"));
    } finally {
      setSaving(false);
    }
  };

  const save = (e) => {
    e.preventDefault();
    const leave_type_id = dialog.row.leave_type_id;
    if (dialog.kind === "yearly") {
      run(
        () => hrmsService.upsertEmployeeLeaveQuota(employee.id, { leave_type_id, yearly_leave: form.days }),
        "Days per year saved"
      );
      return;
    }
    if (!Number(form.days)) return setError("Enter the days to add or remove");
    if (!form.note.trim()) return setError("Enter the reason");
    run(
      () => hrmsService.adjustEmployeeLeave(employee.id, { leave_type_id, days: Number(form.days), note: form.note.trim() }),
      "Leave balance updated"
    );
  };

  const { loading, balances, year } = state;
  if (loading) return <Card className="flex min-h-[160px] items-center justify-center p-4"><Loader /></Card>;

  const isForm = dialog?.kind === "adjust" || dialog?.kind === "yearly";
  const override = dialog?.kind === "yearly" ? ownQuota(dialog.row) : null;

  return (
    <Card className="space-y-3 p-4">
      <div>
        <div className="text-sm font-semibold">Leave balance{year ? ` · ${year}` : ""}</div>
        {employee.joining_date ? (
          <div className="text-xs text-muted-foreground">Joined {showDate(employee.joining_date)}</div>
        ) : null}
      </div>
      {state.error ? <p className="text-sm text-destructive">{state.error}</p> : null}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <th className="py-2 pr-3">Leave type</th>
              <th className="py-2 pr-3 text-right">This year</th>
              <th className="py-2 pr-3 text-right">Credited</th>
              <th className="py-2 pr-3 text-right">Added</th>
              <th className="py-2 pr-3 text-right">Used</th>
              <th className="py-2 pr-3 text-right">Available</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {balances.length === 0 && !state.error ? (
              <tr><td colSpan={7} className="py-3 text-muted-foreground">No leave types yet. Add them in Leave Types.</td></tr>
            ) : null}
            {balances.map((row) => (
              <tr key={row.leave_type_id} className="border-b border-border/60 align-top">
                <td className="py-2 pr-3">
                  <span className="font-medium">{row.title}</span>
                  {ownQuota(row) ? <Badge variant="secondary" className="ml-2">Set for this employee</Badge> : null}
                  <div className="text-xs text-muted-foreground">{balanceHint(row)}</div>
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">{row.entitlement}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{row.credited}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{row.added}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{row.used}</td>
                <td className="py-2 pr-3 text-right"><Badge variant={badgeFor(row.remaining)}>{row.remaining}</Badge></td>
                <td className="whitespace-nowrap py-2 text-right">
                  <Button variant="ghost" size="sm" title="Statement" aria-label={`Statement for ${row.title}`} onClick={() => open("statement", row)}>
                    <IconList className="h-4 w-4" />
                  </Button>
                  {perm.can_update ? (
                    <>
                      <Button variant="ghost" size="sm" title="Add or remove days" aria-label={`Add or remove days for ${row.title}`} onClick={() => open("adjust", row)}>
                        <IconAdjustments className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" title="Change days per year" aria-label={`Change days per year for ${row.title}`} onClick={() => open("yearly", row)}>
                        <IconPencil className="h-4 w-4" />
                      </Button>
                    </>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={dialog?.kind === "statement"} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogTitle>{dialog?.row?.title} statement</DialogTitle>
          {statement ? <StatementTable statement={statement} /> : <div className="flex min-h-[120px] items-center justify-center"><Loader /></div>}
        </DialogContent>
      </Dialog>

      <Dialog open={isForm} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>
            {dialog?.kind === "yearly" ? "Days per year for this employee" : "Add or remove days"}
          </DialogTitle>
          <form onSubmit={save} className="space-y-3" noValidate>
            <p className="text-sm text-muted-foreground">
              {dialog?.row?.title}
              {dialog?.kind === "adjust" ? `, ${daysText(dialog.row.balance)} in the balance now` : ""}
            </p>
            <Input
              label={dialog?.kind === "yearly" ? "Days per year" : "Days (use minus to remove)"}
              name="days"
              type="number"
              inputProps={{ step: 0.5 }}
              value={form.days}
              onChange={(e) => setForm((f) => ({ ...f, days: e.target.value }))}
            />
            {dialog?.kind === "adjust" ? (
              <Input
                label="Reason"
                name="note"
                placeholder="e.g. Opening balance, agreed at joining"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              />
            ) : (
              <p className="text-xs text-muted-foreground">
                Enter the full-year days. The share from the joining date is worked out from it.
              </p>
            )}
            {error ? <p className="text-sm text-destructive">{error}</p> : null}
            <DialogFooter>
              {override ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="mr-auto"
                  disabled={saving}
                  onClick={() => run(() => hrmsService.deleteEmployeeLeaveQuota(employee.id, override.id), "Leave type days restored")}
                >
                  <IconRestore className="h-4 w-4" /> Use {daysText(yearlyDays(override.leaveType))}
                </Button>
              ) : null}
              <Button type="button" size="sm" variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
              <Button type="submit" size="sm" loading={saving}>Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
