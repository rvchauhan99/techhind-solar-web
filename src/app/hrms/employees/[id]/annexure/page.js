"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { IconCoin, IconHistory, IconAdjustments } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
import FormField from "@/components/common/FormField";
import FormSectionNav from "@/components/common/FormSectionNav";
import Input from "@/components/common/Input";
import Checkbox from "@/components/common/Checkbox";
import StatusBadge from "@/components/common/StatusBadge";
import ActionBy from "@/components/common/ActionBy";
import SalaryBreakup from "@/app/hrms/components/salary/SalaryBreakup";
import SalaryNotice from "@/app/hrms/components/salary/SalaryNotice";
import SalaryRuleNotices from "@/app/hrms/components/salary/SalaryRuleNotices";
import useSalaryPreview from "@/app/hrms/components/salary/useSalaryPreview";
import {
  COMPONENTS,
  EARNINGS,
  EMPLOYEE_PF,
  EMPLOYER_PF,
  monthLabel,
  num,
  ruleHints,
  rupees,
  salaryTotals,
} from "@/app/hrms/components/salary/salaryFields";
import useModulePermission from "@/hooks/useModulePermission";
import { unwrap } from "@/lib/apiUnwrap";
import { toastSuccess, toastErrorFromApi } from "@/utils/toast";
import { employeeLogin } from "@/utils/employeeLogin";
import * as hrmsService from "@/services/hrmsService";
import IncrementSection from "./IncrementSection";

const pick = (row, fields) => Object.fromEntries(fields.map((f) => [f, String(num(row?.[f]))]));
const ALL_FIELDS = COMPONENTS.map((c) => c.field);
const EARNING_FIELDS = EARNINGS.map((c) => c.field);
const omit = (map, fields) => Object.fromEntries(Object.entries(map).filter(([k]) => !fields.includes(k)));

/** The salary can be typed in any of these; the other two are always calculated. */
const BASES = {
  ctc_month: { label: "CTC per month", send: "ctc_per_month" },
  ctc: { label: "CTC per year", send: "ctc_per_annum" },
  gross: { label: "Gross per month", send: "gross_per_month" },
};
const isByCtc = (context) => context?.rules?.pct_basis === "ctc" && !context?.is_intern;
const round2 = (v) => Math.round(num(v) * 100) / 100;

/** What HR typed. `basis` is the amount everything else is worked out from. */
function formFrom(current, context) {
  const byCtc = isByCtc(context) && (current || !num(context?.suggested_gross));
  return {
    dirty: !current && num(context?.suggested_gross) > 0,
    basis: byCtc ? "ctc_month" : "gross",
    gross: current ? String(num(current.total_a)) : String(context?.suggested_gross ?? ""),
    ctc_month: current ? String(round2(num(current.total_a) + num(current.total_b))) : "",
    ctc: "",
    pf: Boolean(context?.pf_applicable),
    manual: current?.calc ? pick(current, current.calc.manual || []) : {},
  };
}

export default function HrmsEmployeeAnnexurePage() {
  const { id } = useParams();
  const router = useRouter();
  const perm = useModulePermission("hrms_annexure");
  const canEdit = Boolean(perm.can_create || perm.can_update);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const [empRes, annRes, incRes] = await Promise.all([
        hrmsService.getEmployee(id),
        hrmsService.getEmployeeAnnexure(id, { history: 1 }),
        hrmsService.listEmployeeSalaryIncrements(id),
      ]);
      const annexure = unwrap(annRes) || {};
      setData({ employee: unwrap(empRes), ...annexure, increments: unwrap(incRes)?.data || [] });
      setForm(formFrom(annexure.current, annexure.context));
    } catch (err) {
      toastErrorFromApi(err, "Failed to load annexure");
      router.push(`/hrms/employees/${id}`);
    }
  }, [id, router]);

  useEffect(() => {
    if (id) load();
  }, [id, load]);

  const current = data?.current || null;
  const typedByHand = Boolean(data?.review?.typed_by_hand);

  // What to calculate. When every earning is typed, their total is the gross.
  const body = useMemo(() => {
    if (!form?.dirty) return null;
    const manual = Object.fromEntries(Object.entries(form.manual).filter(([, v]) => v !== ""));
    const allTyped = EARNING_FIELDS.every((f) => manual[f] !== undefined);
    const amount = num(form[form.basis]);
    if (!allTyped && !(amount > 0) && !Object.keys(manual).length) return null;
    return { ...(allTyped ? {} : { [BASES[form.basis].send]: amount }), manual, pf_applicable: form.pf };
  }, [form]);
  const { preview, error, pending } = useSalaryPreview(body ? { ...body, employee_id: Number(id) } : null);

  if (!data || !form) {
    return (
      <ProtectedRoute>
        <div className="p-4 space-y-3">
          <div className="h-8 w-64 animate-pulse rounded bg-muted" />
          <div className="h-10 animate-pulse rounded-md bg-muted/60" />
          <div className="h-80 animate-pulse rounded-md bg-muted/40" />
        </div>
      </ProtectedRoute>
    );
  }

  const { review, context, history = [], increments } = data;
  const amounts = form.dirty ? preview?.amounts || (pending ? current : null) : current;
  const totals = salaryTotals(amounts);
  const earningsTyped = EARNING_FIELDS.every((f) => form.manual[f] !== undefined);
  // The other of gross / CTC is always calculated from the one being typed.
  const show = (basis, calculated) =>
    form.basis === basis && !earningsTyped ? form[basis] : calculated ? String(calculated) : "";

  const setBasis = (basis, value) =>
    setForm((f) => ({
      ...f,
      dirty: true,
      basis,
      [basis]: value,
      manual: EARNING_FIELDS.every((k) => f.manual[k] !== undefined) ? omit(f.manual, EARNING_FIELDS) : f.manual,
    }));

  /** Changing one amount of a hand-typed annexure must not move the others. */
  const manualBase = (f) => (!f.dirty && typedByHand ? pick(current, ALL_FIELDS) : f.manual);
  const setAmount = (field, value) =>
    setForm((f) => ({
      ...f,
      dirty: true,
      manual: value === undefined ? omit(manualBase(f), [field]) : { ...manualBase(f), [field]: value },
    }));
  const setPf = (pf) =>
    setForm((f) => ({ ...f, dirty: true, pf, manual: omit(manualBase(f), [EMPLOYEE_PF, EMPLOYER_PF]) }));
  // Totals that do not add up give no reliable CTC, so the gross is the starting point then.
  const recalculate = () =>
    setForm({ ...formFrom(current, context), ...(review?.problem ? { basis: "gross" } : {}), dirty: true, manual: {} });
  const keepAmounts = () => setForm((f) => ({ ...f, dirty: true, manual: pick(current, ALL_FIELDS) }));

  const onSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await hrmsService.upsertEmployeeAnnexure(id, body);
      toastSuccess("Annexure saved");
      await load();
    } catch (err) {
      toastErrorFromApi(err, "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const fields = isByCtc(context) ? ["ctc_month", "ctc", "gross"] : ["gross", "ctc_month", "ctc"];
  const calculated = { ctc_month: round2(totals.ctc), ctc: round2(totals.ctc * 12), gross: totals.gross };
  const hints = ruleHints(form.dirty ? context.rules : context.saved_rules, {
    pf: form.dirty ? Boolean(preview?.pf_applicable) : Boolean(current?.calc?.pf_applicable),
    isIntern: context.is_intern,
  });

  const { name } = employeeLogin(data.employee);
  const title = `Annexure — ${data.employee?.emp_code || id}${name ? ` — ${name}` : ""}`;
  const monthOf = new Map(increments.map((i) => [i.id, i.effective_month]));
  const recalculateButton = (
    <Button type="button" size="sm" variant="outline" onClick={recalculate}>
      Recalculate
    </Button>
  );

  return (
    <ProtectedRoute>
      <AddEditPageShell title={title} listHref={`/hrms/employees/${id}`} listLabel="Employee">
        <form onSubmit={onSave} className="flex flex-col flex-1 min-h-0">
          <FormContainer className="space-y-2">
            <FormSectionNav
              sections={[
                { id: "ann-salary", label: "Salary" },
                { id: "ann-increment", label: "Increment" },
                { id: "ann-history", label: "History" },
              ]}
            />
            <div className="space-y-2">
              <FormSection
                variant="card"
                id="ann-salary"
                icon={<IconCoin className="size-4" />}
                title="Salary"
                description="Type the CTC or the gross. The rest follows Salary Rules; type over any amount to change it."
                actions={
                  <Button type="button" size="sm" variant="outline" onClick={() => router.push("/hrms/annexure/rules")}>
                    <IconAdjustments className="size-4" /> Salary Rules
                  </Button>
                }
              >
                <fieldset disabled={!canEdit} className="min-w-0 space-y-3">
                  <FormGrid cols={4}>
                    {fields.map((basis) => (
                      <FormField key={basis}>
                        <Input
                          label={basis === "gross" && context.is_intern ? "Stipend per month" : BASES[basis].label}
                          name={BASES[basis].send}
                          type="number"
                          min="0"
                          value={show(basis, calculated[basis])}
                          onChange={(e) => setBasis(basis, e.target.value)}
                        />
                      </FormField>
                    ))}
                    <FormField className="self-end pb-2">
                      {context.is_intern ? (
                        <span className="text-xs text-muted-foreground">Intern: no PF or ESI</span>
                      ) : (
                        <Checkbox name="pf_applicable" label="PF applies" checked={form.pf} onCheckedChange={setPf} />
                      )}
                    </FormField>
                  </FormGrid>

                  {error ? <SalaryNotice tone="error">{error}</SalaryNotice> : null}
                  {form.dirty ? <SalaryRuleNotices preview={preview} /> : null}
                  {!form.dirty && review?.problem ? (
                    <SalaryNotice
                      tone="warning"
                      actions={
                        canEdit ? (
                          <>
                            <Button type="button" size="sm" variant="outline" onClick={keepAmounts}>
                              Keep amounts, correct totals
                            </Button>
                            {recalculateButton}
                          </>
                        ) : null
                      }
                    >
                      The saved totals do not add up. Letters cannot be made until this is corrected.
                    </SalaryNotice>
                  ) : null}
                  {!form.dirty && !review?.problem && review?.differences?.length ? (
                    <SalaryNotice actions={canEdit ? recalculateButton : null}>
                      Different from Salary Rules: {review.differences.join(", ")}. The saved amounts stay as they are
                      unless you recalculate.
                    </SalaryNotice>
                  ) : null}
                  {form.dirty && !context.pt_configured ? (
                    <SalaryNotice>
                      {context.state_name
                        ? `Salary Rules have no professional tax for ${context.state_name}, so it is calculated as 0.`
                        : "Professional tax is calculated as 0 because the employee has no branch with a state."}
                    </SalaryNotice>
                  ) : null}

                  <SalaryBreakup
                    amounts={amounts}
                    manual={form.manual}
                    hints={hints}
                    onChange={canEdit ? setAmount : undefined}
                    busy={pending}
                  />
                </fieldset>
              </FormSection>

              <FormActions className="sticky bottom-0 z-10 flex-wrap items-center gap-2 border-t border-border bg-card/95 backdrop-blur">
                <div className="mr-auto flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>Gross <b className="text-foreground">{rupees(totals.gross)}</b></span>
                  <span>CTC <b className="text-foreground">{rupees(totals.ctc)}</b></span>
                  <span>Take-home <b className="text-[#00823b]">{rupees(totals.net)}</b></span>
                </div>
                {form.dirty && current ? (
                  <Button type="button" size="sm" variant="outline" onClick={() => setForm(formFrom(current, context))}>
                    Undo changes
                  </Button>
                ) : (
                  <Button type="button" size="sm" variant="outline" onClick={() => router.push(`/hrms/employees/${id}`)}>
                    Back
                  </Button>
                )}
                {canEdit ? (
                  <Button
                    type="submit"
                    size="sm"
                    loading={saving}
                    disabled={saving || !body || pending || Boolean(error)}
                  >
                    Save annexure
                  </Button>
                ) : null}
              </FormActions>

              <IncrementSection
                employeeId={id}
                byCtc={isByCtc(context)}
                disabled={!canEdit || !current || form.dirty}
                disabledReason={
                  !canEdit
                    ? "Your role cannot change salaries."
                    : current
                      ? "Save or undo the changes above first."
                      : "Save the first annexure above. Increments start from it."
                }
                onApplied={load}
              />

              <FormSection
                variant="card"
                id="ann-history"
                icon={<IconHistory className="size-4" />}
                title="Salary history"
                description="Newest first"
              >
                <div className="overflow-x-auto rounded-md border border-border text-sm">
                  <table className="w-full min-w-[480px] border-collapse">
                    <thead className="bg-muted/50 text-xs">
                      <tr>
                        <th className="px-3 py-2 text-left font-semibold">From</th>
                        <th className="px-3 py-2 text-right font-semibold">Gross</th>
                        <th className="px-3 py-2 text-right font-semibold">CTC</th>
                        <th className="px-3 py-2 text-right font-semibold">Take-home</th>
                        <th className="px-3 py-2 text-left font-semibold">Status</th>
                        <th className="px-3 py-2 text-left font-semibold">Saved by</th>
                      </tr>
                    </thead>
                    <tbody>
                      {history.map((row) => {
                        const t = salaryTotals(row);
                        return (
                          <tr key={row.id} className="border-t border-border">
                            <td className="px-3 py-2">{monthLabel(monthOf.get(row.increment_id)) || "Starting salary"}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{rupees(t.gross)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{rupees(t.ctc)}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{rupees(t.net)}</td>
                            <td className="px-3 py-2"><StatusBadge status={row.status} /></td>
                            <td className="px-3 py-2">
                              <ActionBy label="" by={row.created_by_name} at={row.created_at} />
                              {row.status === "active" && row.updated_by ? (
                                <ActionBy label="Changed by" by={row.updated_by_name} at={row.updated_at} className="mt-1" />
                              ) : null}
                            </td>
                          </tr>
                        );
                      })}
                      {!history.length ? (
                        <tr>
                          <td colSpan={6} className="px-3 py-3 text-muted-foreground">No salary saved yet.</td>
                        </tr>
                      ) : null}
                    </tbody>
                  </table>
                </div>
              </FormSection>
            </div>
          </FormContainer>
        </form>
      </AddEditPageShell>
    </ProtectedRoute>
  );
}
