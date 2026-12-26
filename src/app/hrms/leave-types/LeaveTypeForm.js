"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
import FormField from "@/components/common/FormField";
import Input from "@/components/common/Input";
import Select, { MenuItem } from "@/components/common/Select";
import Checkbox from "@/components/common/Checkbox";
import DateField from "@/components/common/DateField";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";
import {
  CREDIT_OPTIONS,
  JOINING_MONTH_OPTIONS,
  ROUNDING_OPTIONS,
  TIMING_OPTIONS,
  creditText,
  yearlyDays,
} from "./leaveRules";

const EMPTY = {
  title: "",
  yearly_leave: "0",
  status: "active",
  counts_toward_balance: true,
  waives_late_mark: false,
  credit_frequency: "yearly",
  credit_timing: "start",
  prorate_joining: true,
  joining_month_rule: "by_15th",
  prorate_rounding: "half",
  prorate_added_from: "",
  usable_in_probation: true,
  carry_forward: false,
  max_carry_forward: "",
};

function Hint({ children }) {
  return children ? <p className="mt-1 text-xs text-muted-foreground">{children}</p> : null;
}

function Choice({ label, name, value, options, onChange, disabled }) {
  return (
    <Select label={label} name={name} value={value} onChange={(e) => onChange(name, e.target.value)} disabled={disabled}>
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
      ))}
    </Select>
  );
}

function toFormState(row) {
  if (!row) return { ...EMPTY };
  return {
    title: row.title || "",
    yearly_leave: String(yearlyDays(row)),
    status: row.status || "active",
    counts_toward_balance: row?.counts_toward_balance !== false,
    waives_late_mark: row?.waives_late_mark === true,
    credit_frequency: row.credit_frequency || EMPTY.credit_frequency,
    credit_timing: row.credit_timing || EMPTY.credit_timing,
    prorate_joining: row.prorate_joining !== false,
    joining_month_rule: row.joining_month_rule || EMPTY.joining_month_rule,
    prorate_rounding: row.prorate_rounding || EMPTY.prorate_rounding,
    prorate_added_from: row.prorate_added_from ? String(row.prorate_added_from).slice(0, 10) : "",
    usable_in_probation: row.usable_in_probation !== false,
    carry_forward: row.carry_forward === true,
    max_carry_forward: row.max_carry_forward != null ? String(Number(row.max_carry_forward)) : "",
  };
}

/**
 * Shared create/edit form for a leave type (shell-free).
 * Rendered inside a Dialog on the list page and reused by the standalone
 * add and edit routes so the field logic lives in exactly one place.
 *
 * @param {Object|null} [defaultValues] - Row to edit; omit for create mode
 * @param {function(Object): void} [onSubmit] - Called with the payload on valid submit
 * @param {boolean} [loading] - Parent-driven saving state
 * @param {string|null} [serverError] - Parent-driven API error message
 * @param {function(): void} [onClearServerError]
 * @param {function(): void} [onCancel]
 * @param {boolean} [hideActions] - Hide built-in actions (Dialog footer renders them)
 * @param {"plain"|"card"} [variant] - FormSection style; "plain" keeps dialogs compact
 */
export default function LeaveTypeForm({
  defaultValues = null,
  onSubmit,
  loading = false,
  serverError = null,
  onClearServerError = () => {},
  onCancel = null,
  hideActions = false,
  variant = "card",
}) {
  const isEdit = Boolean(defaultValues?.id);
  const [form, setForm] = useState(() => toFormState(defaultValues));
  const [errors, setErrors] = useState({});

  // Hydrate whenever the parent supplies a (newly fetched) record.
  useEffect(() => {
    setForm(toFormState(defaultValues));
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultValues]);

  // Surface duplicate-title API errors on the field.
  useEffect(() => {
    if (!serverError) return;
    const msg = String(serverError).toLowerCase();
    if (msg.includes("already exists")) {
      setErrors((prev) => ({ ...prev, title: serverError }));
    }
  }, [serverError]);

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((p) => ({ ...p, [key]: undefined }));
    if (key === "title" && serverError) onClearServerError();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.title.trim()) errs.title = "Title is required";
    const yearly = Number(form.yearly_leave || 0);
    if (!(yearly >= 0 && yearly <= 366) || !Number.isInteger(yearly * 2)) {
      errs.yearly_leave = "Enter whole or half days, up to 366";
    }
    if (form.carry_forward && form.max_carry_forward !== "" && !(Number(form.max_carry_forward) >= 0)) {
      errs.max_carry_forward = "Enter 0 or more days";
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    onSubmit?.({
      title: form.title.trim(),
      yearly_leave: yearly,
      status: form.status,
      counts_toward_balance: !!form.counts_toward_balance,
      waives_late_mark: !!form.waives_late_mark,
      credit_frequency: form.credit_frequency,
      credit_timing: form.credit_frequency === "yearly" ? "start" : form.credit_timing,
      prorate_joining: !!form.prorate_joining,
      joining_month_rule: form.joining_month_rule,
      prorate_rounding: form.prorate_rounding,
      prorate_added_from: form.prorate_added_from || null,
      usable_in_probation: !!form.usable_in_probation,
      carry_forward: !!form.carry_forward,
      max_carry_forward: form.carry_forward && form.max_carry_forward !== "" ? Number(form.max_carry_forward) : null,
    });
  };

  return (
    <form id="hrms-leave-type-form" onSubmit={handleSubmit} onKeyDown={preventEnterSubmit} noValidate>
      <FormContainer>
        <FormSection
          variant={variant}
          title="Leave type"
          description="Days per leave year and whether it deducts from the balance"
        >
          <FormGrid cols={2}>
            <FormField>
              <Input
                label="Title"
                name="title"
                placeholder="e.g. Casual Leave"
                value={form.title}
                onChange={(e) => setField("title", e.target.value)}
                error={!!errors.title}
                helperText={errors.title}
                required
                disabled={loading}
              />
            </FormField>
            <FormField>
              <Input
                label="Days per year"
                name="yearly_leave"
                type="number"
                inputProps={{ min: 0, step: 0.5 }}
                value={form.yearly_leave}
                onChange={(e) => setField("yearly_leave", e.target.value)}
                error={!!errors.yearly_leave}
                helperText={errors.yearly_leave}
                disabled={loading}
              />
              {isEdit && Number(form.yearly_leave) !== yearlyDays(defaultValues) ? (
                <Hint>Saving a new number replaces days set separately for any employee</Hint>
              ) : null}
            </FormField>
            <FormField>
              <Select
                label="Status"
                name="status"
                value={form.status}
                onChange={(e) => setField("status", e.target.value)}
                disabled={loading}
              >
                <MenuItem value="active">Active</MenuItem>
                <MenuItem value="inactive">Inactive</MenuItem>
              </Select>
            </FormField>
            <FormField>
              <Checkbox
                name="counts_toward_balance"
                label="Counts toward leave balance"
                checked={!!form.counts_toward_balance}
                onChange={(e) => setField("counts_toward_balance", e.target.checked)}
                disabled={loading}
              />
            </FormField>
            <FormField>
              <Checkbox
                name="waives_late_mark"
                label="Waives late mark (treat day as present for late)"
                checked={!!form.waives_late_mark}
                onChange={(e) => setField("waives_late_mark", e.target.checked)}
                disabled={loading}
              />
            </FormField>
          </FormGrid>
        </FormSection>
        {form.counts_toward_balance ? (
          <>
            <FormSection variant={variant} title="Credit" description="When the days are added to the balance">
              <FormGrid cols={2}>
                <FormField>
                  <Choice label="Credit days" name="credit_frequency" value={form.credit_frequency} options={CREDIT_OPTIONS} onChange={setField} disabled={loading} />
                  {form.credit_frequency !== "yearly" ? (
                    <Hint>{creditText(form, Number(form.yearly_leave) || 0)}</Hint>
                  ) : null}
                </FormField>
                {form.credit_frequency !== "yearly" ? (
                  <FormField>
                    <Choice label="Credit on" name="credit_timing" value={form.credit_timing} options={TIMING_OPTIONS} onChange={setField} disabled={loading} />
                  </FormField>
                ) : null}
                <FormField className="self-center">
                  <Checkbox
                    name="usable_in_probation"
                    label="Can be used during probation"
                    checked={form.usable_in_probation}
                    onChange={(e) => setField("usable_in_probation", e.target.checked)}
                    disabled={loading}
                  />
                </FormField>
              </FormGrid>
              {isEdit ? (
                <Hint>Balances are worked out again with the new rules. Leave already approved does not change.</Hint>
              ) : null}
            </FormSection>
            <FormSection variant={variant} title="Employees who join during the year" description="So a new joiner does not get the whole year's leave">
              <FormGrid cols={2}>
                <FormField className="sm:col-span-2">
                  <Checkbox
                    name="prorate_joining"
                    label="Give only the share from the joining month to the end of the leave year"
                    checked={form.prorate_joining}
                    onChange={(e) => setField("prorate_joining", e.target.checked)}
                    disabled={loading}
                  />
                  {!form.prorate_joining ? <Hint>New joiners get full days. Right for maternity, paternity or bereavement leave.</Hint> : null}
                </FormField>
                {form.prorate_joining ? (
                  <>
                    <FormField>
                      <Choice label="Joining month" name="joining_month_rule" value={form.joining_month_rule} options={JOINING_MONTH_OPTIONS} onChange={setField} disabled={loading} />
                    </FormField>
                    <FormField>
                      <Choice label="Rounding" name="prorate_rounding" value={form.prorate_rounding} options={ROUNDING_OPTIONS} onChange={setField} disabled={loading} />
                    </FormField>
                    <FormField>
                      <DateField
                        label="Only employees added on or after"
                        name="prorate_added_from"
                        value={form.prorate_added_from}
                        onChange={(e) => setField("prorate_added_from", e.target.value)}
                        disabled={loading}
                      />
                      <Hint>
                        {form.prorate_added_from
                          ? "Employees added earlier keep the full year. Clear the date to include everyone."
                          : "Applies to everyone who joined during the year"}
                      </Hint>
                    </FormField>
                  </>
                ) : null}
              </FormGrid>
            </FormSection>
            <FormSection variant={variant} title="Year end" description="What happens to unused days when the leave year ends">
              <FormGrid cols={2}>
                <FormField className="self-center">
                  <Checkbox
                    name="carry_forward"
                    label="Carry unused days to the next year"
                    checked={form.carry_forward}
                    onChange={(e) => setField("carry_forward", e.target.checked)}
                    disabled={loading}
                  />
                  {!form.carry_forward ? <Hint>Unused days end with the year</Hint> : null}
                </FormField>
                {form.carry_forward ? (
                  <FormField>
                    <Input
                      label="Maximum days to carry"
                      name="max_carry_forward"
                      type="number"
                      inputProps={{ min: 0, step: 0.5 }}
                      placeholder="No limit"
                      value={form.max_carry_forward}
                      onChange={(e) => setField("max_carry_forward", e.target.value)}
                      error={!!errors.max_carry_forward}
                      helperText={errors.max_carry_forward}
                      disabled={loading}
                    />
                    <Hint>Use Carry forward on the Leave Balance Report once the new leave year starts</Hint>
                  </FormField>
                ) : null}
              </FormGrid>
            </FormSection>
          </>
        ) : null}
        {hideActions ? null : (
          <FormActions>
            <Button type="submit" size="sm" loading={loading} disabled={loading}>
              {isEdit ? "Save changes" : "Create leave type"}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={onCancel ?? undefined}>
              Cancel
            </Button>
          </FormActions>
        )}
      </FormContainer>
    </form>
  );
}
