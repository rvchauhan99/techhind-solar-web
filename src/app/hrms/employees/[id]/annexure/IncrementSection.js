"use client";

import { useMemo, useState } from "react";
import { IconTrendingUp } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
import FormField from "@/components/common/FormField";
import Input from "@/components/common/Input";
import Select, { MenuItem } from "@/components/common/Select";
import Checkbox from "@/components/common/Checkbox";
import SalaryBreakup from "@/app/hrms/components/salary/SalaryBreakup";
import SalaryNotice from "@/app/hrms/components/salary/SalaryNotice";
import SalaryRuleNotices from "@/app/hrms/components/salary/SalaryRuleNotices";
import useSalaryPreview from "@/app/hrms/components/salary/useSalaryPreview";
import { labelOf, monthLabel, num, ruleHints, rupees } from "@/app/hrms/components/salary/salaryFields";
import { toastSuccess, toastErrorFromApi } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";

/** Ways to type the new salary; what the Salary Rules start from (CTC or gross) comes first. */
function waysFor(byCtc) {
  const what = byCtc ? "CTC" : "gross";
  const gross = { value: "gross_per_month", label: "New gross per month", field: "New gross per month" };
  const ctc = { value: "ctc_per_month", label: "New CTC per month", field: "New CTC per month" };
  return [
    byCtc ? ctc : gross,
    { value: "increase_pct", label: `Increase ${what} by %`, field: `Increase in ${what} (%)` },
    { value: "increase_amount", label: `Increase ${what} by ₹`, field: `Increase in ${what} per month (₹)` },
    { value: "ctc_per_annum", label: "New CTC per year", field: "New CTC per year" },
    byCtc ? gross : ctc,
  ];
}
const EMPTY = { month: "", way: "", value: "", resetManual: false };

function CompareRow({ label, before, after }) {
  const change = num(after) - num(before);
  return (
    <tr className="border-t border-border">
      <td className="px-3 py-1.5">{label}</td>
      <td className="px-3 py-1.5 text-right tabular-nums">{rupees(before)}</td>
      <td className="px-3 py-1.5 text-right font-semibold tabular-nums">{rupees(after)}</td>
      <td className="px-3 py-1.5 text-right tabular-nums text-muted-foreground">
        {change >= 0 ? "+" : "−"} {rupees(Math.abs(change))}
      </td>
    </tr>
  );
}

/** New salary from a chosen month: shows old and new side by side before anything is saved. */
export default function IncrementSection({ employeeId, byCtc = false, disabled = false, disabledReason = "", onApplied }) {
  const ways = useMemo(() => waysFor(byCtc), [byCtc]);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const way = ways.find((w) => w.value === form.way) || ways[0];

  const body = useMemo(() => {
    if (disabled || !(num(form.value) > 0)) return null;
    return {
      [way.value]: num(form.value),
      increase_on: byCtc ? "ctc" : "gross",
      effective_month: form.month || undefined,
      ...(form.resetManual ? { manual: {} } : {}),
    };
  }, [disabled, form, way, byCtc]);
  const { preview, error, pending } = useSalaryPreview(
    body ? { ...body, employee_id: Number(employeeId), purpose: "increment" } : null
  );
  const manual = Object.fromEntries((preview?.manual || []).map((f) => [f, preview.amounts[f]]));

  const apply = async () => {
    setSaving(true);
    try {
      await hrmsService.createEmployeeSalaryIncrement(employeeId, body);
      toastSuccess(`New salary saved from ${monthLabel(form.month)}`);
      setForm(EMPTY);
      await onApplied?.();
    } catch (err) {
      toastErrorFromApi(err, "Increment failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSection
      variant="card"
      id="ann-increment"
      icon={<IconTrendingUp className="size-4" />}
      title="Salary increment"
      description="Start a new salary from a month. The old salary stays in the history and is used for earlier months."
    >
      {disabled ? (
        <p className="text-sm text-muted-foreground">{disabledReason}</p>
      ) : (
        <div className="space-y-3">
          <FormGrid cols={4}>
            <FormField>
              <Input
                label="Effective from"
                name="effective_month"
                type="month"
                value={form.month}
                onChange={(e) => set("month", e.target.value)}
              />
            </FormField>
            <FormField>
              <Select
                label="How"
                name="increment_way"
                value={way.value}
                clearable={false}
                onChange={(e) => setForm((f) => ({ ...f, way: e.target.value, value: "" }))}
              >
                {ways.map((w) => (
                  <MenuItem key={w.value} value={w.value}>{w.label}</MenuItem>
                ))}
              </Select>
            </FormField>
            <FormField>
              <Input
                label={way.field}
                name="increment_value"
                type="number"
                min="0"
                value={form.value}
                onChange={(e) => set("value", e.target.value)}
              />
            </FormField>
          </FormGrid>

          {error ? <SalaryNotice tone="error">{error}</SalaryNotice> : null}
          <SalaryRuleNotices preview={preview} />

          {preview ? (
            <>
              <div className="overflow-x-auto rounded-md border border-border text-sm" aria-busy={pending}>
                <table className="w-full min-w-[420px] border-collapse">
                  <thead className="bg-muted/50 text-xs">
                    <tr>
                      <th className="px-3 py-2 text-left font-semibold">Per month</th>
                      <th className="px-3 py-2 text-right font-semibold">Now</th>
                      <th className="px-3 py-2 text-right font-semibold">New</th>
                      <th className="px-3 py-2 text-right font-semibold">Change</th>
                    </tr>
                  </thead>
                  <tbody>
                    <CompareRow label="Gross" before={preview.previous?.gross_per_month} after={preview.amounts.total_a} />
                    <CompareRow label="CTC" before={preview.previous?.ctc_per_month} after={preview.ctc_per_month} />
                    <CompareRow label="Deductions" before={preview.previous?.deductions} after={preview.amounts.total_c} />
                    <CompareRow label="Take-home" before={preview.previous?.net_take_home} after={preview.amounts.net_take_home} />
                  </tbody>
                </table>
              </div>
              {preview.manual.length && !form.resetManual ? (
                <SalaryNotice tone="warning">
                  Kept as typed earlier: {preview.manual.map(labelOf).join(", ")}. Please check they are still right.
                </SalaryNotice>
              ) : null}
              {preview.manual.length || form.resetManual ? (
                <Checkbox
                  name="reset_manual"
                  label="Calculate these again by Salary Rules"
                  checked={form.resetManual}
                  onCheckedChange={(v) => set("resetManual", Boolean(v))}
                />
              ) : null}
              {preview.esi_continues_until ? (
                <SalaryNotice>
                  The new wages are above the ESI limit, but ESI goes on until {monthLabel(preview.esi_continues_until)}{" "}
                  (end of the contribution period). The payslip does this automatically.
                </SalaryNotice>
              ) : null}
              <details className="text-sm">
                <summary className="cursor-pointer text-xs font-medium text-muted-foreground">Show the full new breakup</summary>
                <SalaryBreakup
                  className="mt-2"
                  amounts={preview.amounts}
                  manual={manual}
                  hints={ruleHints(preview.rules, { pf: preview.pf_applicable, isIntern: preview.is_intern })}
                />
              </details>
            </>
          ) : null}

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              loading={saving}
              disabled={saving || pending || !preview || Boolean(error) || !form.month}
              onClick={apply}
            >
              Apply increment
            </Button>
            {preview && !form.month ? (
              <span className="text-xs text-muted-foreground">Choose the month it starts from.</span>
            ) : null}
          </div>
        </div>
      )}
    </FormSection>
  );
}
