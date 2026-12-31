"use client";

import { useCallback, useEffect, useState } from "react";
import { IconBriefcase, IconBuildingBank, IconCoin, IconHeartbeat, IconMapPin, IconPlus, IconTrash, IconUserCircle } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
import FormField from "@/components/common/FormField";
import Input from "@/components/common/Input";
import Select, { MenuItem } from "@/components/common/Select";
import Checkbox from "@/components/common/Checkbox";
import AutocompleteField from "@/components/common/AutocompleteField";
import SalaryBreakup from "@/app/hrms/components/salary/SalaryBreakup";
import SalaryNotice from "@/app/hrms/components/salary/SalaryNotice";
import SalaryRuleNotices from "@/app/hrms/components/salary/SalaryRuleNotices";
import useSalaryPreview from "@/app/hrms/components/salary/useSalaryPreview";
import { num, ruleHints } from "@/app/hrms/components/salary/salaryFields";
import useModulePermission from "@/hooks/useModulePermission";
import { unwrap } from "@/lib/apiUnwrap";
import { toastSuccess, toastErrorFromApi } from "@/utils/toast";
import { getReferenceOptionsSearch } from "@/services/mastersService";
import * as hrmsService from "@/services/hrmsService";

/** One professional tax state: slabs plus the exemption for women. */
function PtState({ entry, onChange, onRemove }) {
  const setSlab = (i, key, value) =>
    onChange({ ...entry, slabs: entry.slabs.map((s, n) => (n === i ? { ...s, [key]: value } : s)) });
  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[200px] flex-1">
          {entry.isNew ? (
            <AutocompleteField
              label="State"
              placeholder="Type to search…"
              asyncLoadOptions={(q) => getReferenceOptionsSearch("state.model", { q, limit: 40 })}
              getOptionLabel={(o) => o?.label ?? o?.name ?? ""}
              value={entry.state_name ? { id: entry.state_name, label: entry.state_name } : null}
              onChange={(_e, opt) => onChange({ ...entry, state_name: opt?.label ?? opt?.name ?? "" })}
            />
          ) : (
            <div className="pb-2 text-sm font-semibold">{entry.state_name}</div>
          )}
        </div>
        <div className="w-56">
          <Input
            label="Women exempt up to gross of"
            type="number"
            min="0"
            value={entry.women_exempt_upto}
            onChange={(e) => onChange({ ...entry, women_exempt_upto: e.target.value })}
          />
        </div>
        <Button type="button" size="sm" variant="ghost" aria-label={`Remove ${entry.state_name || "state"}`} onClick={onRemove}>
          <IconTrash className="size-4 text-destructive" />
        </Button>
      </div>
      {entry.slabs.map((slab, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2 text-sm">
          <span>Gross above ₹</span>
          <div className="w-28">
            <Input aria-label="Gross above" type="number" min="0" value={slab.above} onChange={(e) => setSlab(i, "above", e.target.value)} />
          </div>
          <span>→ tax ₹</span>
          <div className="w-24">
            <Input aria-label="Tax per month" type="number" min="0" value={slab.amount} onChange={(e) => setSlab(i, "amount", e.target.value)} />
          </div>
          <span>per month</span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-label="Remove slab"
            onClick={() => onChange({ ...entry, slabs: entry.slabs.filter((_, n) => n !== i) })}
          >
            <IconTrash className="size-4 text-muted-foreground" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => onChange({ ...entry, slabs: [...entry.slabs, { above: "", amount: "" }] })}
      >
        <IconPlus className="size-4" /> Add slab
      </Button>
    </div>
  );
}

/** What is sent for a save and for the live example. */
const toPayload = (rules) => ({
  ...rules,
  pt_slabs: (rules.pt_slabs || []).map(({ state_name, women_exempt_upto, slabs }) => ({
    state_name,
    women_exempt_upto: women_exempt_upto === "" ? 0 : women_exempt_upto,
    slabs,
  })),
});

export default function HrmsSalaryRulesPage() {
  const perm = useModulePermission("hrms_annexure");
  const canEdit = Boolean(perm.can_update);
  const [rules, setRules] = useState(null);
  const [defaults, setDefaults] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sample, setSample] = useState("39000");
  const [samplePf, setSamplePf] = useState("yes");

  const load = useCallback(async () => {
    try {
      const payload = unwrap(await hrmsService.getSalaryRules());
      setRules(payload.rules);
      setDefaults(payload.defaults);
      setDirty(false);
    } catch (err) {
      toastErrorFromApi(err, "Failed to load Salary Rules");
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const byCtc = rules?.pct_basis === "ctc";
  const salary = byCtc ? "CTC" : "gross";
  const sampleState = rules?.pt_slabs?.find((s) => s.state_name)?.state_name || "";

  // The example uses the rules on the screen, also before they are saved.
  const { preview, error, pending } = useSalaryPreview(
    rules && num(sample) > 0
      ? {
          [byCtc ? "ctc_per_month" : "gross_per_month"]: num(sample),
          pf_applicable: samplePf === "yes",
          employee_type: 1,
          state_name: sampleState || undefined,
          rules: toPayload(rules),
        }
      : null
  );

  const set = (key, value) => {
    setRules((r) => ({ ...r, [key]: value }));
    setDirty(true);
  };
  const setStates = (update) => {
    setRules((r) => ({ ...r, pt_slabs: update(r.pt_slabs) }));
    setDirty(true);
  };
  const number = (key, label, extra = {}) => (
    <FormField>
      <Input label={label} name={key} type="number" min="0" value={rules[key]} onChange={(e) => set(key, e.target.value)} {...extra} />
    </FormField>
  );

  const choice = (key, label, options) => (
    <FormField>
      <Select label={label} name={key} value={rules[key]} clearable={false} onChange={(e) => set(key, e.target.value)}>
        {options.map(([value, text]) => (
          <MenuItem key={value} value={value}>{text}</MenuItem>
        ))}
      </Select>
    </FormField>
  );
  const flag = (key, label) => (
    <Checkbox name={key} label={label} checked={Boolean(rules[key])} onCheckedChange={(v) => set(key, Boolean(v))} />
  );

  const onSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await hrmsService.updateSalaryRules(toPayload(rules));
      toastSuccess("Salary Rules saved");
      await load();
    } catch (err) {
      toastErrorFromApi(err, "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <AddEditPageShell title="Salary Rules" listHref="/hrms/annexure" listLabel="Annexure">
        {!rules ? (
          <div className="h-80 animate-pulse rounded-md bg-muted/40" />
        ) : (
          <form onSubmit={onSave}>
            <FormContainer className="space-y-2">
              <SalaryNotice>
                Used for every new salary, increment and CSV import. Annexures already saved do not change. Please have
                your CA confirm the PF, ESI and professional tax values.
              </SalaryNotice>
              <div className="mt-2 grid gap-2 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                <fieldset disabled={!canEdit} className="min-w-0 space-y-2">
                  <FormSection variant="card" icon={<IconCoin className="size-4" />} title="Earnings" description="In this order, as far as the gross allows. Other allowance takes what is left.">
                    <FormGrid cols={3}>
                      {choice("pct_basis", "Percentages are taken of", [["ctc", "Monthly CTC"], ["gross", "Monthly gross"]])}
                      {number("basic_pct", `Basic (% of ${salary})`)}
                      {choice("rounding", "Rounding", [["none", "Exact, with paise"], ["rupee", "Whole rupees"]])}
                      {number("min_basic", "Minimum Basic with PF (₹, 0 = off)")}
                      {number("min_basic_without_pf", "Minimum Basic without PF (₹, 0 = off)")}
                      {number("medical_amount", "Medical (₹)")}
                      {choice("hra_base", "HRA is a % of", [["salary", byCtc ? "Monthly CTC" : "Monthly gross"], ["basic", "Basic"]])}
                      {number("hra_pct", `HRA (% of ${rules.hra_base === "basic" ? "Basic" : salary})`)}
                      <FormField className="hidden lg:block" />
                      {choice("conveyance_type", "Conveyance is", [["percent", `A % of the ${salary}`], ["fixed", "A fixed amount"]])}
                      {rules.conveyance_type === "percent"
                        ? number("conveyance_pct", `Conveyance (% of ${salary})`)
                        : number("conveyance_amount", "Conveyance (₹)")}
                    </FormGrid>
                    <div className="mt-2">
                      {flag("block_below_minimum", "Do not allow a CTC below the minimum (otherwise only a warning is shown)")}
                    </div>
                  </FormSection>
                  <FormSection variant="card" icon={<IconBuildingBank className="size-4" />} title="PF" description="Worked out on wages up to the limit">
                    <FormGrid cols={2}>
                      {choice("pf_wage_base", "PF is worked out on", [["basic", "Basic"], ["labour_code", "Labour Code wages"]])}
                      {number("pf_wage_ceiling", "Wage limit (₹)")}
                      {number("pf_employee_pct", "Employee (%)")}
                      {number("pf_employer_pct", "Employer (%) with EDLI and admin")}
                      {number("pf_optional_from_ctc", "PF can be switched off from a CTC of (₹, 0 = always)")}
                    </FormGrid>
                    <div className="mt-2">{flag("pf_default_on", "PF applies to new full-time employees")}</div>
                  </FormSection>
                  <FormSection variant="card" icon={<IconHeartbeat className="size-4" />} title="ESI" description="Applies by itself when wages are within the limit">
                    <FormGrid cols={2}>
                      {choice("esi_wage_base", "ESI is worked out on", [["basic", "Basic"], ["labour_code", "Labour Code wages"], ["gross", "Full gross"]])}
                      {number("esi_wage_ceiling", "Wage limit (₹)")}
                      {number("esi_employee_pct", "Employee (%)")}
                      {number("esi_employer_pct", "Employer (%)")}
                      <FormField>
                        <Select
                          label="ESI applies when the wages are"
                          name="esi_limit_inclusive"
                          value={rules.esi_limit_inclusive ? "upto" : "below"}
                          clearable={false}
                          onChange={(e) => set("esi_limit_inclusive", e.target.value === "upto")}
                        >
                          <MenuItem value="below">Below the limit</MenuItem>
                          <MenuItem value="upto">Up to and including the limit</MenuItem>
                        </Select>
                      </FormField>
                    </FormGrid>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Labour Code wages = gross − HRA − conveyance, but at least half of the gross.
                    </p>
                  </FormSection>
                  <FormSection
                    variant="card"
                    icon={<IconBriefcase className="size-4" />}
                    title="Other company costs"
                    description="Part of the CTC, not paid with the monthly salary. 0 = off."
                  >
                    <FormGrid cols={2}>
                      {number("leave_encashment_days", "Leave encashment (days per month)", { step: "0.01" })}
                      {number("leave_encashment_divisor", "Working days in a month", { step: "0.01" })}
                      {number("bonus_months", "Bonus (months of CTC per year)", { step: "0.01" })}
                      {number("insurance_amount", "Insurance (₹ per month)")}
                    </FormGrid>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Leave encashment = CTC ÷ {num(rules.leave_encashment_divisor) || 26} × days. Bonus = CTC × months ÷
                      12, so 0.5 is half a month&apos;s CTC per year.
                    </p>
                  </FormSection>
                  <FormSection variant="card" icon={<IconMapPin className="size-4" />} title="Professional tax" description="By the state of the employee's branch. States not listed here pay 0.">
                    <div className="space-y-2">
                      {rules.pt_slabs.map((entry, i) => (
                        <PtState
                          key={entry.key || entry.state_name}
                          entry={entry}
                          onChange={(next) => setStates((list) => list.map((s, n) => (n === i ? next : s)))}
                          onRemove={() => setStates((list) => list.filter((_, n) => n !== i))}
                        />
                      ))}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setStates((list) => [
                            ...list,
                            { key: `new-${Date.now()}`, isNew: true, state_name: "", women_exempt_upto: 0, slabs: [{ above: "", amount: "" }] },
                          ])
                        }
                      >
                        <IconPlus className="size-4" /> Add state
                      </Button>
                    </div>
                  </FormSection>
                  <FormSection variant="card" icon={<IconUserCircle className="size-4" />} title="New employees" description="Filled in on the Add Employee form">
                    <FormGrid cols={3}>
                      {number("default_probation_months", "Probation (months)", { step: "1" })}
                    </FormGrid>
                  </FormSection>
                </fieldset>

                <div className="min-w-0">
                  <FormSection variant="card" className="lg:sticky lg:top-2" title="Example" description={`${dirty ? "With your changes, not saved yet." : "By the saved rules."}${sampleState ? ` Professional tax of ${sampleState}.` : ""}`}>
                    <div className="space-y-2">
                      <FormGrid cols={2}>
                        <FormField>
                          <Input label={byCtc ? "CTC per month" : "Gross per month"} name="sample_salary" type="number" min="0" value={sample} onChange={(e) => setSample(e.target.value)} />
                        </FormField>
                        <FormField>
                          <Select label="PF" name="sample_pf" value={samplePf} clearable={false} onChange={(e) => setSamplePf(e.target.value)}>
                            <MenuItem value="yes">Yes</MenuItem>
                            <MenuItem value="no">No</MenuItem>
                          </Select>
                        </FormField>
                      </FormGrid>
                      {error ? <SalaryNotice tone="error">{error}</SalaryNotice> : null}
                      <SalaryRuleNotices preview={preview} />
                      <SalaryBreakup
                        amounts={preview?.amounts}
                        hints={ruleHints(preview?.rules, { pf: preview?.pf_applicable })}
                        busy={pending}
                      />
                    </div>
                  </FormSection>
                </div>
              </div>

              {canEdit ? (
                <FormActions className="sticky bottom-0 z-10 items-center gap-2 border-t border-border bg-card/95 backdrop-blur">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mr-auto"
                    onClick={() => {
                      setRules(defaults);
                      setDirty(true);
                    }}
                  >
                    Fill standard values
                  </Button>
                  <Button type="button" size="sm" variant="outline" disabled={!dirty} onClick={load}>
                    Undo changes
                  </Button>
                  <Button type="submit" size="sm" loading={saving} disabled={!dirty || saving}>
                    Save rules
                  </Button>
                </FormActions>
              ) : null}
            </FormContainer>
          </form>
        )}
      </AddEditPageShell>
    </ProtectedRoute>
  );
}
