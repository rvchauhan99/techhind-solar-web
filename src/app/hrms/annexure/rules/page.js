"use client";

import { useCallback, useEffect, useState } from "react";
import { IconBuildingBank, IconCoin, IconHeartbeat, IconMapPin, IconPlus, IconTrash, IconUserCircle } from "@tabler/icons-react";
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
import useSalaryPreview from "@/app/hrms/components/salary/useSalaryPreview";
import { num } from "@/app/hrms/components/salary/salaryFields";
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

export default function HrmsSalaryRulesPage() {
  const perm = useModulePermission("hrms_annexure");
  const canEdit = Boolean(perm.can_update);
  const [rules, setRules] = useState(null);
  const [defaults, setDefaults] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sample, setSample] = useState("25000");
  const [savedCount, setSavedCount] = useState(0);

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

  // `saved` only makes the example calculate again after a save.
  const { preview, error, pending } = useSalaryPreview(
    rules && num(sample) > 0 ? { gross_per_month: num(sample), pf_applicable: true, employee_type: 1, saved: savedCount } : null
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

  const onSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await hrmsService.updateSalaryRules({
        ...rules,
        pt_slabs: rules.pt_slabs.map(({ state_name, women_exempt_upto, slabs }) => ({
          state_name,
          women_exempt_upto: women_exempt_upto === "" ? 0 : women_exempt_upto,
          slabs,
        })),
      });
      toastSuccess("Salary Rules saved");
      setSavedCount((n) => n + 1);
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
                  <FormSection variant="card" icon={<IconCoin className="size-4" />} title="Earnings" description="How the gross is divided. Other allowance takes the balance.">
                    <FormGrid cols={3}>
                      {number("basic_pct", "Basic (% of gross)")}
                      {number("min_basic", "Minimum basic (₹, 0 = off)")}
                      {number("hra_pct", "HRA (% of basic)")}
                      {number("conveyance_amount", "Conveyance (₹)")}
                      {number("medical_amount", "Medical (₹)")}
                    </FormGrid>
                  </FormSection>
                  <FormSection variant="card" icon={<IconBuildingBank className="size-4" />} title="PF" description="Worked out on wages up to the limit">
                    <FormGrid cols={2}>
                      <FormField>
                        <Select label="PF wages" name="pf_wage_base" value={rules.pf_wage_base} clearable={false} onChange={(e) => set("pf_wage_base", e.target.value)}>
                          <MenuItem value="labour_code">Labour Code wages</MenuItem>
                          <MenuItem value="basic">Basic only</MenuItem>
                        </Select>
                      </FormField>
                      {number("pf_wage_ceiling", "Wage limit (₹)")}
                      {number("pf_employee_pct", "Employee (%)")}
                      {number("pf_employer_pct", "Employer (%) with EDLI and admin")}
                    </FormGrid>
                    <div className="mt-2">
                      <Checkbox name="pf_default_on" label="PF applies to new full-time employees" checked={rules.pf_default_on} onCheckedChange={(v) => set("pf_default_on", Boolean(v))} />
                    </div>
                  </FormSection>
                  <FormSection variant="card" icon={<IconHeartbeat className="size-4" />} title="ESI" description="Applies by itself when wages are within the limit">
                    <FormGrid cols={2}>
                      <FormField>
                        <Select label="ESI wages" name="esi_wage_base" value={rules.esi_wage_base} clearable={false} onChange={(e) => set("esi_wage_base", e.target.value)}>
                          <MenuItem value="labour_code">Labour Code wages</MenuItem>
                          <MenuItem value="gross">Full gross</MenuItem>
                        </Select>
                      </FormField>
                      {number("esi_wage_ceiling", "Wage limit (₹)")}
                      {number("esi_employee_pct", "Employee (%)")}
                      {number("esi_employer_pct", "Employer (%)")}
                    </FormGrid>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Labour Code wages = gross − HRA − conveyance, but at least half of the gross.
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
                  <FormSection variant="card" className="lg:sticky lg:top-2" title="Example" description={dirty ? "Uses the saved rules. Save to see your changes." : "By the saved rules, with PF and without a branch (no professional tax)"}>
                    <div className="space-y-2">
                      <Input label="Gross per month" name="sample_gross" type="number" min="0" value={sample} onChange={(e) => setSample(e.target.value)} />
                      {error ? <SalaryNotice tone="error">{error}</SalaryNotice> : null}
                      <SalaryBreakup amounts={preview?.amounts} busy={pending} />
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
