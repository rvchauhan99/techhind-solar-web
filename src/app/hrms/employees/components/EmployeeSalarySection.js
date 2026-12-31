"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IconCoin, IconExternalLink } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
import FormField from "@/components/common/FormField";
import Input from "@/components/common/Input";
import Checkbox from "@/components/common/Checkbox";
import SalaryBreakup from "@/app/hrms/components/salary/SalaryBreakup";
import SalaryNotice from "@/app/hrms/components/salary/SalaryNotice";
import SalaryRuleNotices from "@/app/hrms/components/salary/SalaryRuleNotices";
import useSalaryPreview from "@/app/hrms/components/salary/useSalaryPreview";
import { monthLabel, num, ruleHints, rupees } from "@/app/hrms/components/salary/salaryFields";
import useModulePermission from "@/hooks/useModulePermission";
import { unwrap } from "@/lib/apiUnwrap";
import * as hrmsService from "@/services/hrmsService";
import { isAuto } from "./employeeFormAuto";

/**
 * Salary on the employee form. Without an annexure: type the monthly CTC or gross and see the breakup live.
 * With one: show it and point to the annexure screen, so the two can never differ.
 */
export default function EmployeeSalarySection({ step, form, initial, employeeId, locked, byCtc = true, onChange, onEsi }) {
  const router = useRouter();
  const perm = useModulePermission("hrms_annexure");
  const canCreate = Boolean(perm.can_create || perm.can_update);
  const isIntern = String(form.employee_type) === "2";
  const grossField = isIntern ? "stipend" : "current_gross_salary";
  const typedCtc = isIntern ? 0 : num(form.ctc_per_month);
  const amount = typedCtc || num(form[grossField]);
  const [saved, setSaved] = useState(null);

  useEffect(() => {
    if (!locked || !perm.can_read) return undefined;
    let cancelled = false;
    hrmsService
      .getEmployeeAnnexure(employeeId)
      .then((res) => !cancelled && setSaved(unwrap(res)?.current || null))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [locked, perm.can_read, employeeId]);

  const { preview, error, pending } = useSalaryPreview(
    !locked && perm.can_read && amount > 0
      ? {
          [typedCtc ? "ctc_per_month" : "gross_per_month"]: amount,
          pf_applicable: Boolean(form.sc_applicable),
          employee_type: Number(form.employee_type) || 1,
          gender: form.gender || undefined,
          branch_ids: (form.branch_ids || []).map(Number),
        }
      : null
  );

  // Tells the form whether an ESIC number is needed (null = not known).
  const esi = locked ? (saved ? num(saved.ctc_employer_esic_contribution_per_month) > 0 : null) : preview?.esi_covered ?? null;
  useEffect(() => {
    onEsi?.(esi);
  }, [esi, onEsi]);

  const changed = typedCtc > 0 || amount !== num(initial?.[grossField]);

  // Typing one of the two clears the other, which then shows the calculated amount.
  const amounts = {
    ctc_per_month: {
      label: "CTC per month",
      value: form.ctc_per_month || (!typedCtc && amount > 0 && preview ? String(preview.ctc_per_month) : ""),
      type: (v) => onChange({ ctc_per_month: v, current_gross_salary: "" }),
    },
    [grossField]: {
      label: isIntern ? "Stipend per month" : "Gross salary per month",
      value: typedCtc ? (preview ? String(preview.amounts.total_a) : "") : form[grossField],
      type: (v) => onChange(isIntern ? { stipend: v } : { current_gross_salary: v, ctc_per_month: "" }),
    },
  };
  const amountFields = isIntern ? [grossField] : byCtc ? ["ctc_per_month", grossField] : [grossField, "ctc_per_month"];

  return (
    <FormSection
      variant="card"
      id="emp-salary"
      step={step}
      icon={<IconCoin className="size-4" />}
      title="Salary"
      description={
        locked
          ? "Changed on the annexure screen, so the salary is the same everywhere"
          : isIntern
            ? "Type the stipend."
            : "Type the CTC or the gross. The breakup, PF, ESI and take-home are calculated."
      }
      actions={
        locked && perm.can_read ? (
          <Button type="button" size="sm" variant="outline" onClick={() => router.push(`/hrms/employees/${employeeId}/annexure`)}>
            <IconExternalLink className="size-4" /> Change salary / increment
          </Button>
        ) : null
      }
    >
      {locked ? (
        <div className="space-y-3">
          <p className="text-sm">
            Gross <b>{rupees(saved?.total_a ?? initial?.current_gross_salary)}</b> per month
            {initial?.salary_effective_month ? ` from ${monthLabel(initial.salary_effective_month)}` : ""}
            {form.sc_applicable ? " · PF applies" : " · no PF"}
          </p>
          {saved ? <SalaryBreakup className="max-w-2xl" amounts={saved} /> : null}
        </div>
      ) : (
        <div className="space-y-3">
          <FormGrid cols={4}>
            {amountFields.map((name) => (
              <FormField key={name}>
                <Input
                  label={amounts[name].label}
                  name={name}
                  type="number"
                  min="0"
                  step="0.01"
                  value={amounts[name].value}
                  onChange={(e) => amounts[name].type(e.target.value)}
                />
              </FormField>
            ))}
            <FormField>
              <Input
                label="Salary from month"
                name="salary_effective_month"
                type="month"
                value={form.salary_effective_month}
                onChange={(e) => onChange({ salary_effective_month: e.target.value })}
              />
              {isAuto(form, "salary_effective_month") ? (
                <p className="mt-1 text-xs text-muted-foreground">Auto: joining month</p>
              ) : null}
            </FormField>
            <FormField className="self-center">
              {isIntern ? (
                <span className="text-xs text-muted-foreground">Intern: no PF or ESI</span>
              ) : (
                <Checkbox
                  name="sc_applicable"
                  label="PF applies"
                  checked={!!form.sc_applicable}
                  onChange={(e) => onChange({ sc_applicable: e.target.checked })}
                />
              )}
            </FormField>
          </FormGrid>
          {error ? <SalaryNotice tone="error">{error}</SalaryNotice> : null}
          <SalaryRuleNotices preview={preview} />
          {preview ? (
            <>
              <SalaryBreakup
                className="max-w-2xl"
                amounts={preview.amounts}
                hints={ruleHints(preview.rules, { pf: preview.pf_applicable, isIntern })}
                busy={pending}
              />
              {!preview.pt_configured ? (
                <SalaryNotice>
                  {preview.state_name
                    ? `Salary Rules have no professional tax for ${preview.state_name}, so it is calculated as 0.`
                    : "Choose a branch above to calculate professional tax."}
                </SalaryNotice>
              ) : null}
            </>
          ) : null}
          {amount > 0 ? (
            changed ? (
              <SalaryNotice>
                {canCreate
                  ? "The salary annexure is created with this salary when you save."
                  : "Only the gross is saved. Someone with Annexure access completes the salary."}
              </SalaryNotice>
            ) : (
              <SalaryNotice
                tone="warning"
                actions={
                  canCreate ? (
                    <Button type="button" size="sm" variant="outline" onClick={() => router.push(`/hrms/employees/${employeeId}/annexure`)}>
                      Make annexure
                    </Button>
                  ) : null
                }
              >
                No salary annexure yet, so this employee is left out of payroll.
              </SalaryNotice>
            )
          ) : null}
        </div>
      )}
    </FormSection>
  );
}
