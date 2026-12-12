"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { IconTrash } from "@tabler/icons-react"
import ProtectedRoute from "@/components/common/ProtectedRoute"
import ListingPageContainer from "@/components/common/ListingPageContainer"
import Input from "@/components/common/Input"
import DateField from "@/components/common/DateField"
import Select, { MenuItem } from "@/components/common/Select"
import { Button } from "@/components/ui/button"
import { toastError, toastSuccess } from "@/utils/toast"
import fieldTripsService from "@/services/fieldTripsService"

const MODE_LABELS = { bike: "Bike", car: "Car" }
const BASIS_OPTIONS = [
  {
    value: "lower",
    label: "Lower of odometer and GPS road km",
    help: "Pays the smaller distance. Protects against a wrong odometer reading or a GPS over-estimate.",
  },
  {
    value: "odometer",
    label: "Odometer km",
    help: "End reading minus start reading, as entered by the employee with photos.",
  },
  {
    value: "gps",
    label: "GPS road km",
    help: "The system's road distance from GPS points. If it is missing, odometer km is used.",
  },
]

const errMsg = (err, fallback) => err?.response?.data?.message || err?.message || fallback

const fmtMoney = (v) => (v == null ? "—" : `₹${Number(v).toFixed(2)}`)

function fmtDate(v) {
  if (!v) return "—"
  const [y, m, d] = String(v).slice(0, 10).split("-")
  return `${d}/${m}/${y}`
}

function RateCard({ mode, current, upcoming }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="text-xs font-medium text-muted-foreground">{MODE_LABELS[mode] || mode}</div>
      <div className="mt-1 text-2xl font-semibold text-foreground">
        {current ? (
          <>
            {fmtMoney(current.rate_per_km)}
            <span className="ml-1 text-sm font-normal text-muted-foreground">/ km</span>
          </>
        ) : (
          <span className="text-base font-normal text-amber-700">No rate set</span>
        )}
      </div>
      <div className="mt-1 text-xs text-muted-foreground">
        {current ? `Since ${fmtDate(current.effective_from)}` : "Trips get no allowance until a rate is added."}
      </div>
      {upcoming ? (
        <div className="mt-1.5 rounded bg-blue-50 px-2 py-1 text-xs text-blue-800">
          Changes to {fmtMoney(upcoming.rate_per_km)}/km from {fmtDate(upcoming.effective_from)}
        </div>
      ) : null}
    </div>
  )
}

function SettingsContent() {
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState(null)
  const [form, setForm] = useState({
    allowance_km_basis: "lower",
    distance_tolerance_km: 1,
    distance_tolerance_pct: 10,
  })
  const [saving, setSaving] = useState(false)
  const [rateForm, setRateForm] = useState({ vehicle_mode: "bike", rate_per_km: "", effective_from: "", note: "" })
  const [rateErrors, setRateErrors] = useState({})
  const [addingRate, setAddingRate] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  const apply = (res) => {
    setData(res)
    setForm({
      allowance_km_basis: res.allowance_km_basis || "lower",
      distance_tolerance_km: res.distance_tolerance_km ?? 1,
      distance_tolerance_pct: res.distance_tolerance_pct ?? 10,
    })
  }

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fieldTripsService.getSettings()
      apply(res)
      setRateForm((p) => ({ ...p, effective_from: p.effective_from || res.today || "" }))
    } catch (err) {
      toastError(errMsg(err, "Failed to load trip settings"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleSave = async () => {
    const km = Number(form.distance_tolerance_km)
    const pct = Number(form.distance_tolerance_pct)
    if (!Number.isFinite(km) || km < 0 || !Number.isFinite(pct) || pct < 0 || pct > 100) {
      toastError("Tolerance must be 0 or more (percent up to 100)")
      return
    }
    setSaving(true)
    try {
      const res = await fieldTripsService.updateSettings({
        allowance_km_basis: form.allowance_km_basis,
        distance_tolerance_km: km,
        distance_tolerance_pct: pct,
      })
      apply(res)
      toastSuccess("Trip settings saved. New and unclaimed trips use them.")
    } catch (err) {
      toastError(errMsg(err, "Save failed"))
    } finally {
      setSaving(false)
    }
  }

  const handleAddRate = async () => {
    const next = {}
    const rate = Number(rateForm.rate_per_km)
    if (rateForm.rate_per_km === "" || !Number.isFinite(rate) || rate < 0) next.rate_per_km = "Enter a rate of 0 or more"
    if (!rateForm.effective_from) next.effective_from = "Pick a start date"
    setRateErrors(next)
    if (Object.keys(next).length) return
    setAddingRate(true)
    try {
      await fieldTripsService.createRate({
        vehicle_mode: rateForm.vehicle_mode,
        rate_per_km: rate,
        effective_from: rateForm.effective_from,
        note: rateForm.note || undefined,
      })
      toastSuccess(`${MODE_LABELS[rateForm.vehicle_mode]} rate added`)
      setRateForm((p) => ({ ...p, rate_per_km: "", note: "" }))
      await load()
    } catch (err) {
      toastError(errMsg(err, "Could not add rate"))
    } finally {
      setAddingRate(false)
    }
  }

  const handleDeleteRate = async (rate) => {
    if (!window.confirm(`Delete the ${MODE_LABELS[rate.vehicle_mode]} rate starting ${fmtDate(rate.effective_from)}?`)) return
    setDeletingId(rate.id)
    try {
      await fieldTripsService.deleteRate(rate.id)
      toastSuccess("Rate deleted")
      await load()
    } catch (err) {
      toastError(errMsg(err, "Could not delete rate"))
    } finally {
      setDeletingId(null)
    }
  }

  const basisHelp = useMemo(
    () => BASIS_OPTIONS.find((o) => o.value === form.allowance_km_basis)?.help,
    [form.allowance_km_basis]
  )

  if (loading && !data) {
    return (
      <ListingPageContainer title="Trip Settings">
        <p className="py-4 text-sm text-muted-foreground">Loading…</p>
      </ListingPageContainer>
    )
  }

  const today = data?.today || ""
  const rates = data?.rates || []
  const modes = data?.vehicle_modes || ["bike", "car"]

  return (
    <ListingPageContainer
      title="Trip Settings"
      subtitle="Travel allowance per km for each travel mode, and how trip distance is checked"
      actions={
        <Button size="sm" onClick={handleSave} disabled={saving}>
          {saving ? "Saving…" : "Save"}
        </Button>
      }
    >
      <div className="grid max-w-5xl gap-3">
        {/* Current rates */}
        <section>
          <h2 className="mb-1.5 text-sm font-semibold text-foreground">Price per km</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {modes.map((m) => (
              <RateCard
                key={m}
                mode={m}
                current={data?.current_rates?.[m]}
                upcoming={data?.upcoming_rates?.[m]}
              />
            ))}
          </div>
        </section>

        {/* Add rate */}
        <section className="rounded-lg border border-border bg-card p-3">
          <h2 className="text-sm font-semibold text-foreground">Add or change a rate</h2>
          <p className="mb-2 text-xs text-muted-foreground">
            A new rate applies to trips from its start date. Earlier trips keep the rate of their own date.
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            <Select
              name="vehicle_mode"
              label="Travel mode"
              value={rateForm.vehicle_mode}
              onChange={(e) => setRateForm((p) => ({ ...p, vehicle_mode: e.target.value }))}
            >
              {modes.map((m) => (
                <MenuItem key={m} value={m}>
                  {MODE_LABELS[m] || m}
                </MenuItem>
              ))}
            </Select>
            <Input
              name="rate_per_km"
              label="Price per km (₹)"
              type="number"
              value={rateForm.rate_per_km}
              onChange={(e) => {
                setRateForm((p) => ({ ...p, rate_per_km: e.target.value }))
                setRateErrors((p) => ({ ...p, rate_per_km: undefined }))
              }}
              error={!!rateErrors.rate_per_km}
              helperText={rateErrors.rate_per_km}
            />
            <DateField
              name="effective_from"
              label="Effective from"
              value={rateForm.effective_from}
              onChange={(e) => {
                setRateForm((p) => ({ ...p, effective_from: e.target.value }))
                setRateErrors((p) => ({ ...p, effective_from: undefined }))
              }}
              error={!!rateErrors.effective_from}
              helperText={rateErrors.effective_from}
            />
            <Input
              name="note"
              label="Note (optional)"
              value={rateForm.note}
              onChange={(e) => setRateForm((p) => ({ ...p, note: e.target.value }))}
            />
            <div className="flex items-end">
              <Button size="sm" className="w-full" onClick={handleAddRate} disabled={addingRate}>
                {addingRate ? "Adding…" : "Add rate"}
              </Button>
            </div>
          </div>
        </section>

        {/* Rate history */}
        <section className="rounded-lg border border-border bg-card">
          <h2 className="px-3 pt-2.5 text-sm font-semibold text-foreground">Rate history</h2>
          <div className="overflow-x-auto p-2">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="px-2 py-1.5 font-medium">Travel mode</th>
                  <th className="px-2 py-1.5 font-medium">Price per km</th>
                  <th className="px-2 py-1.5 font-medium">Effective from</th>
                  <th className="px-2 py-1.5 font-medium">Status</th>
                  <th className="px-2 py-1.5 font-medium">Note</th>
                  <th className="px-2 py-1.5 font-medium">Added by</th>
                  <th className="px-2 py-1.5" />
                </tr>
              </thead>
              <tbody>
                {rates.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-2 py-4 text-center text-xs text-muted-foreground">
                      No rates yet. Add a rate for each travel mode above.
                    </td>
                  </tr>
                ) : (
                  rates.map((r) => {
                    const isCurrent = data?.current_rates?.[r.vehicle_mode]?.id === r.id
                    const isFuture = r.effective_from > today
                    return (
                      <tr key={r.id} className="border-b border-border/60 last:border-0">
                        <td className="px-2 py-1.5">{MODE_LABELS[r.vehicle_mode] || r.vehicle_mode}</td>
                        <td className="px-2 py-1.5 font-medium">{fmtMoney(r.rate_per_km)}</td>
                        <td className="px-2 py-1.5">{fmtDate(r.effective_from)}</td>
                        <td className="px-2 py-1.5">
                          {isCurrent ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">Current</span>
                          ) : isFuture ? (
                            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-xs text-blue-700">Upcoming</span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">Past</span>
                          )}
                        </td>
                        <td className="px-2 py-1.5 text-xs text-muted-foreground">{r.note || "—"}</td>
                        <td className="px-2 py-1.5 text-xs text-muted-foreground">{r.created_by_name || "—"}</td>
                        <td className="px-2 py-1.5 text-right">
                          {isFuture ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-red-600 hover:text-red-700"
                              disabled={deletingId === r.id}
                              onClick={() => handleDeleteRate(r)}
                              title="Delete upcoming rate"
                            >
                              <IconTrash size={14} />
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Km basis + tolerance */}
        <section className="grid gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-3">
          <div className="sm:col-span-3">
            <h2 className="text-sm font-semibold text-foreground">Distance used for allowance</h2>
            <p className="text-xs text-muted-foreground">
              Allowance = this distance × the price per km. Employees can claim up to the allowance, not more.
            </p>
          </div>
          <div className="sm:col-span-3">
            <Select
              name="allowance_km_basis"
              label="Pay for"
              value={form.allowance_km_basis}
              onChange={(e) => setForm((p) => ({ ...p, allowance_km_basis: e.target.value }))}
            >
              {BASIS_OPTIONS.map((o) => (
                <MenuItem key={o.value} value={o.value}>
                  {o.label}
                </MenuItem>
              ))}
            </Select>
            {basisHelp ? <p className="mt-0.5 text-xs text-muted-foreground">{basisHelp}</p> : null}
          </div>
          <div className="mt-1 sm:col-span-3">
            <h2 className="text-sm font-semibold text-foreground">Distance check</h2>
            <p className="text-xs text-muted-foreground">
              Odometer km is marked OK when it is within these limits of the GPS road km (whichever is larger).
            </p>
          </div>
          <Input
            name="distance_tolerance_km"
            label="Allowed difference (km)"
            type="number"
            value={form.distance_tolerance_km}
            onChange={(e) => setForm((p) => ({ ...p, distance_tolerance_km: e.target.value }))}
          />
          <Input
            name="distance_tolerance_pct"
            label="Allowed difference (%)"
            type="number"
            value={form.distance_tolerance_pct}
            onChange={(e) => setForm((p) => ({ ...p, distance_tolerance_pct: e.target.value }))}
          />
          <p className="self-end text-xs text-muted-foreground sm:pb-2">
            Saved settings apply to new trips and trips not yet claimed.
          </p>
        </section>
      </div>
    </ListingPageContainer>
  )
}

export default function FieldTripSettingsPage() {
  return (
    <ProtectedRoute>
      <SettingsContent />
    </ProtectedRoute>
  )
}
