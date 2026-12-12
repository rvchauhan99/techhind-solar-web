"use client"

import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import Input from "@/components/common/Input"
import DateField from "@/components/common/DateField"
import Select, { MenuItem } from "@/components/common/Select"
import MultiSelect from "@/components/common/MultiSelect"

/** Every filter the Field Trip Report API accepts. List values are comma-separated strings. */
export const EMPTY_FILTERS = {
  from: "",
  to: "",
  user_ids: "",
  manager_ids: "",
  role_ids: "",
  branch_ids: "",
  vehicle_modes: "",
  statuses: "",
  q: "",
  distance_statuses: "",
  confidence: "",
  odometer_km_min: "",
  odometer_km_max: "",
  gps_km_min: "",
  gps_km_max: "",
  diff_pct_min: "",
  diff_pct_max: "",
  coverage_min: "",
  coverage_max: "",
  duration_min: "",
  duration_max: "",
  expense_statuses: "",
  claimed_min: "",
  claimed_max: "",
  allowance_min: "",
  allowance_max: "",
  has_claim: "",
  rate_status: "",
}

export const MODE_OPTIONS = [
  { value: "bike", label: "Bike" },
  { value: "car", label: "Car" },
]
export const TRIP_STATUS_OPTIONS = [
  { value: "ended", label: "Ended" },
  { value: "running", label: "Running" },
]
export const DISTANCE_OPTIONS = [
  { value: "ok", label: "OK" },
  { value: "mismatch", label: "Mismatch" },
  { value: "pending", label: "Checking" },
  { value: "n_a", label: "Not available" },
]
export const CONFIDENCE_OPTIONS = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
]
export const EXPENSE_OPTIONS = [
  { value: "none", label: "Not claimed" },
  { value: "pending", label: "Pending RM" },
  { value: "rm_approved", label: "Pending HR" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
]

const toArr = (csv) => (csv ? String(csv).split(",").filter(Boolean) : [])
const toCsv = (arr) => (Array.isArray(arr) ? arr.map(String).join(",") : "")

function Section({ title, children }) {
  return (
    <div className="col-span-full">
      <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-slate-500">{title}</div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">{children}</div>
    </div>
  )
}

function Range({ label, minKey, maxKey, values, onChange, unit }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 lg:col-span-2">
      <Input
        name={minKey}
        label={`${label} from${unit ? ` (${unit})` : ""}`}
        type="number"
        value={values[minKey] ?? ""}
        onChange={(e) => onChange(minKey, e.target.value)}
      />
      <Input
        name={maxKey}
        label={`${label} to${unit ? ` (${unit})` : ""}`}
        type="number"
        value={values[maxKey] ?? ""}
        onChange={(e) => onChange(maxKey, e.target.value)}
      />
    </div>
  )
}

/**
 * Advanced filters for the Field Trip Report. Holds draft values; the page applies them.
 * `options`: { users, managers, roles, branches } from /field-trips/report/filter-options
 * (already limited to what the caller may see).
 */
export default function FieldTripReportFilterPanel({ open = true, values = {}, options = {}, onApply, onClear }) {
  const [local, setLocal] = useState(() => ({ ...EMPTY_FILTERS, ...values }))
  const valuesKey = useMemo(() => JSON.stringify(values ?? {}), [values])
  useEffect(() => {
    setLocal({ ...EMPTY_FILTERS, ...values })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valuesKey])

  if (!open) return null

  const set = (key, value) => setLocal((p) => ({ ...p, [key]: value }))
  const multi = (key, opts, label) => (
    <div className="lg:col-span-2">
      <MultiSelect
        name={key}
        label={label}
        options={opts}
        value={toArr(local[key])}
        onChange={(e) => set(key, toCsv(e.target.value))}
        searchable={opts.length > 8}
        placeholder="Any"
      />
    </div>
  )
  const opt = (list) => (list || []).map((o) => ({ value: String(o.value), label: o.label }))

  return (
    <div className="mb-2 shrink-0 overflow-visible rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="grid grid-cols-1 gap-3 bg-slate-50/30 px-2.5 py-2 sm:grid-cols-2 lg:grid-cols-6">
        <Section title="Date & search">
          <DateField name="from" label="Trip date from" value={local.from} onChange={(e) => set("from", e.target.value)} />
          <DateField name="to" label="Trip date to" value={local.to} onChange={(e) => set("to", e.target.value)} />
          <div className="lg:col-span-2">
            <Input
              name="q"
              label="Search"
              placeholder="Trip ID, employee, purpose or address"
              value={local.q}
              onChange={(e) => set("q", e.target.value)}
            />
          </div>
          {multi("vehicle_modes", MODE_OPTIONS, "Travel mode")}
        </Section>

        <Section title="People">
          {multi("user_ids", opt(options.users), "Employees")}
          {multi("manager_ids", opt(options.managers), "Reporting manager")}
          {multi("branch_ids", opt(options.branches), "Branch")}
          {multi("role_ids", opt(options.roles), "Role")}
          {multi("statuses", TRIP_STATUS_OPTIONS, "Trip status")}
        </Section>

        <Section title="Distance">
          {multi("distance_statuses", DISTANCE_OPTIONS, "Distance check")}
          {multi("confidence", CONFIDENCE_OPTIONS, "GPS confidence")}
          <Range label="Odometer km" minKey="odometer_km_min" maxKey="odometer_km_max" values={local} onChange={set} />
          <Range label="GPS road km" minKey="gps_km_min" maxKey="gps_km_max" values={local} onChange={set} />
          <Range label="Difference" minKey="diff_pct_min" maxKey="diff_pct_max" values={local} onChange={set} unit="%" />
          <Range label="GPS coverage" minKey="coverage_min" maxKey="coverage_max" values={local} onChange={set} unit="%" />
          <Range label="Duration" minKey="duration_min" maxKey="duration_max" values={local} onChange={set} unit="min" />
        </Section>

        <Section title="Allowance & expense">
          {multi("expense_statuses", EXPENSE_OPTIONS, "Expense status")}
          <Select name="has_claim" label="Claimed?" value={local.has_claim} onChange={(e) => set("has_claim", e.target.value)}>
            <MenuItem value="">Any</MenuItem>
            <MenuItem value="yes">Claimed</MenuItem>
            <MenuItem value="no">Not claimed</MenuItem>
          </Select>
          <Select name="rate_status" label="Rate" value={local.rate_status} onChange={(e) => set("rate_status", e.target.value)}>
            <MenuItem value="">Any</MenuItem>
            <MenuItem value="with_rate">Rate applied</MenuItem>
            <MenuItem value="no_rate">No rate set</MenuItem>
          </Select>
          <Range label="Allowance" minKey="allowance_min" maxKey="allowance_max" values={local} onChange={set} unit="₹" />
          <Range label="Claimed" minKey="claimed_min" maxKey="claimed_max" values={local} onChange={set} unit="₹" />
        </Section>

        <div className="col-span-full flex items-center justify-end gap-2 border-t border-slate-100 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 w-20 px-3 text-xs"
            onClick={() => {
              setLocal({ ...EMPTY_FILTERS })
              onClear?.()
            }}
          >
            Clear
          </Button>
          <Button type="button" size="sm" className="h-8 w-20 px-3 text-xs" onClick={() => onApply?.({ ...EMPTY_FILTERS, ...local })}>
            Apply
          </Button>
        </div>
      </div>
    </div>
  )
}
