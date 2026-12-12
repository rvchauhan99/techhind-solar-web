"use client"

import { Suspense, useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
  IconCar,
  IconCurrencyRupee,
  IconFileSpreadsheet,
  IconFileTypeCsv,
  IconFilter,
  IconRoute,
  IconUsers,
  IconAlertTriangle,
  IconClockHour4,
  IconCircleCheck,
} from "@tabler/icons-react"
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip as RTooltip,
  XAxis,
  YAxis,
} from "recharts"
import ProtectedRoute from "@/components/common/ProtectedRoute"
import ListingPageContainer from "@/components/common/ListingPageContainer"
import StatCard from "@/components/common/StatCard"
import ChartCard from "@/components/common/ChartCard"
import { FilterChips } from "@/components/common/FilterCardParts"
import { Button } from "@/components/ui/button"
import { toastError, toastSuccess } from "@/utils/toast"
import fieldTripsService from "@/services/fieldTripsService"
import FieldTripReportFilterPanel, {
  CONFIDENCE_OPTIONS,
  DISTANCE_OPTIONS,
  EMPTY_FILTERS,
  EXPENSE_OPTIONS,
  MODE_OPTIONS,
  TRIP_STATUS_OPTIONS,
} from "./components/FieldTripReportFilterPanel"

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

const INR = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 0 })
const money = (v) => (v == null ? "—" : `₹${INR.format(Number(v))}`)
const km = (v) => (v == null ? "—" : `${Number(v).toFixed(1)} km`)
const num = (v) => (v == null ? "—" : INR.format(Number(v)))
function minutes(v) {
  if (v == null) return "—"
  const m = Math.round(Number(v))
  if (m < 60) return `${m} min`
  return `${Math.floor(m / 60)}h ${m % 60}m`
}
function fmtDt(v) {
  if (!v) return "—"
  const d = new Date(v)
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
}
function fmtDate(v) {
  if (!v) return "—"
  const [y, m, d] = String(v).slice(0, 10).split("-")
  return `${d}/${m}/${y}`
}

const LABELS = {
  vehicle_mode: Object.fromEntries(MODE_OPTIONS.map((o) => [o.value, o.label])),
  status: Object.fromEntries(TRIP_STATUS_OPTIONS.map((o) => [o.value, o.label])),
  distance_status: Object.fromEntries(DISTANCE_OPTIONS.map((o) => [o.value, o.label])),
  confidence: Object.fromEntries(CONFIDENCE_OPTIONS.map((o) => [o.value, o.label])),
  expense_status: Object.fromEntries(EXPENSE_OPTIONS.map((o) => [o.value, o.label])),
}
const COLORS = ["#2563eb", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#64748b"]
const DIST_COLORS = { ok: "#10b981", mismatch: "#ef4444", pending: "#f59e0b", n_a: "#94a3b8" }
const TT_STYLE = { fontSize: 11, borderRadius: 8, border: "1px solid #e2e8f0" }

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

function isoDate(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${y}-${m}-${day}`
}
function presetRange(key) {
  const now = new Date()
  const today = isoDate(now)
  const daysAgo = (n) => isoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n))
  switch (key) {
    case "today":
      return { from: today, to: today }
    case "7d":
      return { from: daysAgo(6), to: today }
    case "30d":
      return { from: daysAgo(29), to: today }
    case "this_month":
      return { from: isoDate(new Date(now.getFullYear(), now.getMonth(), 1)), to: today }
    case "last_month":
      return {
        from: isoDate(new Date(now.getFullYear(), now.getMonth() - 1, 1)),
        to: isoDate(new Date(now.getFullYear(), now.getMonth(), 0)),
      }
    case "all":
      return { from: "", to: "" }
    default:
      return null
  }
}
const PRESETS = [
  { key: "today", label: "Today" },
  { key: "7d", label: "Last 7 days" },
  { key: "30d", label: "Last 30 days" },
  { key: "this_month", label: "This month" },
  { key: "last_month", label: "Last month" },
  { key: "all", label: "All time" },
]
function matchPreset(from, to) {
  for (const p of PRESETS) {
    const r = presetRange(p.key)
    if (r && r.from === (from || "") && r.to === (to || "")) return p.key
  }
  return "custom"
}

// ---------------------------------------------------------------------------
// Filter chips
// ---------------------------------------------------------------------------

const CHIP_LABELS = {
  from: "From",
  to: "To",
  user_ids: "Employees",
  manager_ids: "Manager",
  role_ids: "Role",
  branch_ids: "Branch",
  vehicle_modes: "Mode",
  statuses: "Trip",
  q: "Search",
  distance_statuses: "Distance",
  confidence: "GPS confidence",
  odometer_km_min: "Odometer ≥",
  odometer_km_max: "Odometer ≤",
  gps_km_min: "GPS km ≥",
  gps_km_max: "GPS km ≤",
  diff_pct_min: "Diff % ≥",
  diff_pct_max: "Diff % ≤",
  coverage_min: "Coverage ≥",
  coverage_max: "Coverage ≤",
  duration_min: "Duration ≥",
  duration_max: "Duration ≤",
  expense_statuses: "Expense",
  claimed_min: "Claimed ≥",
  claimed_max: "Claimed ≤",
  allowance_min: "Allowance ≥",
  allowance_max: "Allowance ≤",
  has_claim: "Claimed?",
  rate_status: "Rate",
}

function chipValue(key, value, options) {
  const ids = String(value).split(",").filter(Boolean)
  const fromList = (list) =>
    ids.map((id) => (list || []).find((o) => String(o.value) === id)?.label || id).join(", ")
  switch (key) {
    case "from":
    case "to":
      return fmtDate(value)
    case "user_ids":
      return fromList(options.users)
    case "manager_ids":
      return fromList(options.managers)
    case "role_ids":
      return fromList(options.roles)
    case "branch_ids":
      return fromList(options.branches)
    case "vehicle_modes":
      return fromList(MODE_OPTIONS)
    case "statuses":
      return fromList(TRIP_STATUS_OPTIONS)
    case "distance_statuses":
      return fromList(DISTANCE_OPTIONS)
    case "confidence":
      return fromList(CONFIDENCE_OPTIONS)
    case "expense_statuses":
      return fromList(EXPENSE_OPTIONS)
    case "has_claim":
      return value === "yes" ? "Yes" : "No"
    case "rate_status":
      return value === "no_rate" ? "No rate set" : "Rate applied"
    default:
      return value
  }
}

// ---------------------------------------------------------------------------
// Group-by tabs
// ---------------------------------------------------------------------------

const GROUP_TABS = [
  { key: "user", label: "By employee", head: "Employee" },
  { key: "period", label: "By date", head: "Period" },
  { key: "vehicle_mode", label: "By travel mode", head: "Travel mode" },
  { key: "branch", label: "By branch", head: "Branch" },
  { key: "manager", label: "By manager", head: "Reporting manager" },
  { key: "role", label: "By role", head: "Role" },
  { key: "expense_status", label: "By expense status", head: "Expense status" },
  { key: "distance_status", label: "By distance check", head: "Distance check" },
]

function groupLabel(groupBy, row, period) {
  if (groupBy === "vehicle_mode") return LABELS.vehicle_mode[row.label] || (row.label === "unknown" ? "Not set" : row.label)
  if (groupBy === "expense_status") return LABELS.expense_status[row.label] || row.label
  if (groupBy === "distance_status") return LABELS.distance_status[row.label] || row.label
  if (groupBy === "period") {
    if (period === "month") return String(row.label).slice(0, 7)
    if (period === "week") return `Week of ${fmtDate(row.label)}`
    return fmtDate(row.label)
  }
  return row.label
}

/** Filters that narrow the trip list when a group row is clicked. */
function drillDown(groupBy, row) {
  switch (groupBy) {
    case "user":
      return { user_ids: String(row.key) }
    case "vehicle_mode":
      return row.key === "unknown" ? null : { vehicle_modes: String(row.key) }
    case "branch":
      return Number(row.key) ? { branch_ids: String(row.key) } : null
    case "manager":
      return Number(row.key) ? { manager_ids: String(row.key) } : null
    case "role":
      return Number(row.key) ? { role_ids: String(row.key) } : null
    case "expense_status":
      return { expense_statuses: String(row.key) }
    case "distance_status":
      return { distance_statuses: String(row.key) }
    default:
      return null
  }
}

// ---------------------------------------------------------------------------
// Trip table
// ---------------------------------------------------------------------------

const TRIP_COLUMNS = [
  { key: "id", label: "Trip", sort: false },
  { key: "trip_date", label: "Date", sort: true },
  { key: "user_name", label: "Employee", sort: true },
  { key: "vehicle_mode", label: "Mode", sort: true },
  { key: "duration_minutes", label: "Duration", sort: true, align: "right" },
  { key: "odometer_km", label: "Odometer", sort: true, align: "right" },
  { key: "estimated_km", label: "GPS road", sort: true, align: "right" },
  { key: "distance_diff_pct", label: "Diff %", sort: true, align: "right" },
  { key: "distance_status", label: "Distance check", sort: true },
  { key: "allowance_amount", label: "Allowance", sort: true, align: "right" },
  { key: "expense_amount", label: "Claimed", sort: true, align: "right" },
  { key: "expense_status", label: "Expense", sort: true },
]

function Pill({ tone = "slate", children }) {
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    green: "bg-emerald-50 text-emerald-700",
    red: "bg-red-50 text-red-700",
    amber: "bg-amber-50 text-amber-800",
    blue: "bg-blue-50 text-blue-700",
  }
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${tones[tone]}`}>{children}</span>
}

function distancePill(status) {
  const tone = { ok: "green", mismatch: "red", pending: "amber" }[status] || "slate"
  return <Pill tone={tone}>{LABELS.distance_status[status] || "—"}</Pill>
}
function expensePill(status) {
  const tone = { approved: "green", rejected: "red", pending: "amber", rm_approved: "blue" }[status] || "slate"
  return <Pill tone={tone}>{LABELS.expense_status[status] || status || "—"}</Pill>
}

function renderCell(col, r) {
  switch (col.key) {
    case "id":
      return (
        <Link href={`/field-trips/${r.id}`} className="font-medium text-primary hover:underline">
          #{r.id}
        </Link>
      )
    case "trip_date":
      return (
        <span title={`${fmtDt(r.started_at)} → ${fmtDt(r.ended_at)}`}>{fmtDate(r.trip_date)}</span>
      )
    case "user_name":
      return (
        <div className="min-w-0">
          <div className="truncate font-medium text-foreground">{r.user_name || `User #${r.user_id}`}</div>
          <div className="truncate text-[11px] text-muted-foreground">
            {[r.branch_names, r.manager_name && `RM: ${r.manager_name}`].filter(Boolean).join(" · ") || "—"}
          </div>
        </div>
      )
    case "vehicle_mode":
      return LABELS.vehicle_mode[r.vehicle_mode] || "—"
    case "duration_minutes":
      return r.status === "running" ? <Pill tone="blue">Running</Pill> : minutes(r.duration_minutes)
    case "odometer_km":
      return km(r.odometer_km)
    case "estimated_km":
      return km(r.estimated_km)
    case "distance_diff_pct":
      return r.distance_diff_pct == null ? "—" : `${Number(r.distance_diff_pct).toFixed(1)}%`
    case "distance_status":
      return distancePill(r.distance_status)
    case "allowance_amount":
      return r.allowance_amount != null ? (
        <span title={`${km(r.allowance_km)} × ₹${Number(r.allowance_rate_per_km).toFixed(2)}/km`}>
          {money(r.allowance_amount)}
        </span>
      ) : r.allowance_note === "no_rate" ? (
        <span className="text-[11px] text-amber-700">No rate</span>
      ) : (
        "—"
      )
    case "expense_amount":
      return money(r.expense_amount)
    case "expense_status":
      return expensePill(r.expense_status)
    default:
      return r[col.key] ?? "—"
  }
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

const QUERY_KEYS = Object.keys(EMPTY_FILTERS)

function readFilters(sp) {
  const f = { ...EMPTY_FILTERS }
  let any = false
  for (const k of QUERY_KEYS) {
    const v = sp.get(k)
    if (v != null) {
      f[k] = v
      any = true
    }
  }
  if (!any) Object.assign(f, presetRange("30d"))
  return f
}

function ReportContent() {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()

  const filters = useMemo(() => readFilters(sp), [sp])
  const groupBy = GROUP_TABS.some((t) => t.key === sp.get("group_by")) ? sp.get("group_by") : "user"
  const period = ["day", "week", "month"].includes(sp.get("period")) ? sp.get("period") : "day"
  const page = Math.max(1, Number(sp.get("page")) || 1)
  const limit = [25, 50, 100, 200].includes(Number(sp.get("limit"))) ? Number(sp.get("limit")) : 25
  const sortBy = sp.get("sort_by") || "started_at"
  const sortDir = sp.get("sort_dir") === "asc" ? "asc" : "desc"

  const [panelOpen, setPanelOpen] = useState(false)
  const [options, setOptions] = useState({ users: [], managers: [], roles: [], branches: [] })
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(null)

  /** Replace URL params; filters always written in full so "no params" means the default range. */
  const pushQuery = useCallback(
    (patch, { resetPage = true } = {}) => {
      const next = new URLSearchParams()
      const merged = {
        ...filters,
        group_by: groupBy,
        period,
        page: resetPage ? 1 : page,
        limit,
        sort_by: sortBy,
        sort_dir: sortDir,
        ...patch,
      }
      for (const [k, v] of Object.entries(merged)) {
        if (QUERY_KEYS.includes(k)) next.set(k, v ?? "")
        else if (v != null && v !== "") next.set(k, String(v))
      }
      // Keep the URL short: drop empty filter keys but keep from/to so "All time" stays explicit.
      for (const k of QUERY_KEYS) {
        if (k !== "from" && k !== "to" && !next.get(k)) next.delete(k)
      }
      router.replace(`${pathname}?${next.toString()}`, { scroll: false })
    },
    [filters, groupBy, period, page, limit, sortBy, sortDir, pathname, router]
  )

  useEffect(() => {
    fieldTripsService
      .getReportFilterOptions()
      .then((o) => setOptions(o || {}))
      .catch(() => {})
  }, [])

  const apiParams = useMemo(() => {
    const p = {}
    for (const [k, v] of Object.entries(filters)) if (v !== "" && v != null) p[k] = v
    return p
  }, [filters])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fieldTripsService
      .getReport({ ...apiParams, group_by: groupBy, period, page, limit, sort_by: sortBy, sort_dir: sortDir })
      .then((res) => {
        if (!cancelled) setData(res)
      })
      .catch((err) => {
        if (!cancelled) toastError(err?.response?.data?.message || err?.message || "Failed to load report")
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [apiParams, groupBy, period, page, limit, sortBy, sortDir])

  const handleExport = async (format) => {
    setExporting(format)
    try {
      const blob = await fieldTripsService.exportReport({ ...apiParams, format, sort_by: sortBy, sort_dir: sortDir })
      const url = window.URL.createObjectURL(new Blob([blob]))
      const a = document.createElement("a")
      a.href = url
      a.download = `field-trip-report-${isoDate(new Date())}.${format}`
      a.click()
      window.URL.revokeObjectURL(url)
      toastSuccess(format === "xlsx" ? "Excel report downloaded" : "CSV downloaded")
    } catch (err) {
      toastError(err?.message || "Export failed")
    } finally {
      setExporting(null)
    }
  }

  const activePreset = matchPreset(filters.from, filters.to)
  const chips = Object.entries(filters)
    .filter(([k, v]) => v !== "" && v != null && !((k === "from" || k === "to") && activePreset !== "custom"))
    .map(([k, v]) => ({ key: k, label: CHIP_LABELS[k] || k, value: chipValue(k, v, options) }))
  const advancedCount = Object.entries(filters).filter(([k, v]) => k !== "from" && k !== "to" && v !== "").length

  const kpis = data?.kpis || {}
  const charts = data?.charts || {}
  const groupRows = data?.group?.rows || []
  const rows = data?.rows || []
  const meta = data?.meta || { total: 0, pages: 0 }
  const groupHead = GROUP_TABS.find((t) => t.key === groupBy)?.head || ""

  const periodData = (charts.by_period || []).map((r) => ({
    name: groupLabel("period", r, period),
    km: Number(r.odometer_km) || 0,
    gps: Number(r.gps_km) || 0,
    allowance: Number(r.allowance_amount) || 0,
    claimed: Number(r.claimed_amount) || 0,
  }))
  const modeData = (charts.by_vehicle_mode || []).map((r) => ({
    name: groupLabel("vehicle_mode", r),
    value: Number(r.trips) || 0,
  }))
  const distanceData = (charts.by_distance_status || []).map((r) => ({
    key: r.label,
    name: groupLabel("distance_status", r),
    value: Number(r.trips) || 0,
  }))
  const topUsers = (charts.top_users || []).map((r) => ({
    name: r.label,
    km: Number(r.odometer_km) || 0,
    allowance: Number(r.allowance_amount) || 0,
  }))

  const removeChip = (key) => {
    if (key === "from" || key === "to") pushQuery({ from: "", to: "" })
    else pushQuery({ [key]: "" })
  }

  const sortHeader = (col) => {
    if (!col.sort) return col.label
    const active = sortBy === col.key
    return (
      <button
        type="button"
        className={`inline-flex items-center gap-0.5 hover:text-foreground ${active ? "text-foreground" : ""}`}
        onClick={() =>
          pushQuery({ sort_by: col.key, sort_dir: active && sortDir === "desc" ? "asc" : "desc" }, { resetPage: true })
        }
      >
        {col.label}
        {active ? (sortDir === "desc" ? " ↓" : " ↑") : ""}
      </button>
    )
  }

  return (
    <ListingPageContainer
      title="Field Trip Report"
      subtitle="Trips, distance, travel allowance and expense claims for the people you can see"
      actions={
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="outline" disabled={!!exporting} onClick={() => handleExport("csv")}>
            <IconFileTypeCsv size={15} className="mr-1" />
            {exporting === "csv" ? "Exporting…" : "CSV"}
          </Button>
          <Button size="sm" disabled={!!exporting} onClick={() => handleExport("xlsx")}>
            <IconFileSpreadsheet size={15} className="mr-1" />
            {exporting === "xlsx" ? "Exporting…" : "Excel (all sheets)"}
          </Button>
        </div>
      }
    >
      {/* Presets + filters toggle + chips */}
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => pushQuery(presetRange(p.key))}
            className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
              activePreset === p.key
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            {p.label}
          </button>
        ))}
        {activePreset === "custom" ? <Pill tone="blue">Custom range</Pill> : null}
        <Button size="sm" variant={panelOpen ? "default" : "outline"} className="h-7" onClick={() => setPanelOpen((o) => !o)}>
          <IconFilter size={14} className="mr-1" />
          Filters{advancedCount ? ` (${advancedCount})` : ""}
        </Button>
        <FilterChips chips={chips} onRemove={removeChip} />
        {chips.length ? (
          <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={() => pushQuery({ ...EMPTY_FILTERS, ...presetRange("30d") })}>
            Reset
          </button>
        ) : null}
      </div>

      <FieldTripReportFilterPanel
        open={panelOpen}
        values={filters}
        options={options}
        onApply={(v) => {
          pushQuery(v)
          setPanelOpen(false)
        }}
        onClear={() => pushQuery({ ...EMPTY_FILTERS, ...presetRange("30d") })}
      />

      {/* KPIs */}
      <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-8">
        <StatCard compact loading={loading && !data} icon={<IconRoute size={16} />} label="Trips" value={num(kpis.trips)} subLabel={`${num(kpis.running_trips)} running now`} accentColor="#2563eb" />
        <StatCard compact loading={loading && !data} icon={<IconUsers size={16} />} label="People" value={num(kpis.people)} accentColor="#0ea5e9" />
        <StatCard compact loading={loading && !data} icon={<IconCar size={16} />} label="Odometer km" value={num(kpis.odometer_km)} subLabel={`Avg ${num(kpis.avg_odometer_km)} km per trip`} accentColor="#6366f1" />
        <StatCard compact loading={loading && !data} icon={<IconRoute size={16} />} label="GPS road km" value={num(kpis.gps_km)} accentColor="#8b5cf6" />
        <StatCard compact loading={loading && !data} icon={<IconCurrencyRupee size={16} />} label="Allowance" value={money(kpis.allowance_amount)} subLabel={`${num(kpis.allowance_km)} km paid${kpis.no_rate_trips ? ` · ${kpis.no_rate_trips} trips without a rate` : ""}`} accentColor="#10b981" />
        <StatCard compact loading={loading && !data} icon={<IconCurrencyRupee size={16} />} label="Claimed" value={money(kpis.claimed_amount)} subLabel={`${num(kpis.claims)} claims · ${money(kpis.pending_amount)} pending · ${money(kpis.rejected_amount)} rejected`} accentColor="#f59e0b" />
        <StatCard compact loading={loading && !data} icon={<IconCircleCheck size={16} />} label="Approved" value={money(kpis.approved_amount)} accentColor="#16a34a" />
        <StatCard compact loading={loading && !data} icon={<IconAlertTriangle size={16} />} label="Distance mismatch" value={`${kpis.mismatch_pct ?? 0}%`} subLabel={`${num(kpis.mismatch_trips)} of ${num((kpis.ok_trips || 0) + (kpis.mismatch_trips || 0))} checked trips · avg duration ${minutes(kpis.avg_duration_minutes)}`} accentColor="#ef4444" />
      </div>

      {/* Charts */}
      <div className="mb-3 grid gap-2 lg:grid-cols-3">
        <ChartCard
          className="lg:col-span-2"
          title="Distance and allowance over time"
          subtitle={`Grouped by ${period}`}
          loading={loading && !data}
          isEmpty={!periodData.length}
          height={240}
          action={
            <div className="flex gap-1">
              {["day", "week", "month"].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => pushQuery({ period: p }, { resetPage: false })}
                  className={`rounded px-1.5 py-0.5 text-[11px] capitalize ${period === p ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"}`}
                >
                  {p}
                </button>
              ))}
            </div>
          }
        >
          <ResponsiveContainer width="100%" height={230}>
            <AreaChart data={periodData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
              <XAxis dataKey="name" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="km" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} width={36} />
              <YAxis yAxisId="amt" orientation="right" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} width={44} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}K` : v}`} />
              <RTooltip contentStyle={TT_STYLE} formatter={(v, n) => (n.includes("₹") ? [money(v), n] : [`${Number(v).toFixed(1)} km`, n])} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Area yAxisId="km" type="monotone" dataKey="km" name="Odometer km" stroke="#6366f1" fill="#6366f1" fillOpacity={0.12} />
              <Area yAxisId="km" type="monotone" dataKey="gps" name="GPS road km" stroke="#8b5cf6" fill="#8b5cf6" fillOpacity={0.05} />
              <Area yAxisId="amt" type="monotone" dataKey="allowance" name="Allowance ₹" stroke="#10b981" fill="#10b981" fillOpacity={0.1} />
              <Area yAxisId="amt" type="monotone" dataKey="claimed" name="Claimed ₹" stroke="#f59e0b" fill="#f59e0b" fillOpacity={0.05} />
            </AreaChart>
          </ResponsiveContainer>
        </ChartCard>

        <div className="grid gap-2">
          <ChartCard title="Trips by travel mode" loading={loading && !data} isEmpty={!modeData.length} height={100}>
            <ResponsiveContainer width="100%" height={100}>
              <PieChart>
                <Pie data={modeData} dataKey="value" nameKey="name" innerRadius={26} outerRadius={42} paddingAngle={3}>
                  {modeData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <RTooltip contentStyle={TT_STYLE} formatter={(v, n) => [`${v} trips`, n]} />
                <Legend layout="vertical" align="right" verticalAlign="middle" wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
          <ChartCard title="Distance check" loading={loading && !data} isEmpty={!distanceData.length} height={100}>
            <ResponsiveContainer width="100%" height={100}>
              <PieChart>
                <Pie data={distanceData} dataKey="value" nameKey="name" innerRadius={26} outerRadius={42} paddingAngle={3}>
                  {distanceData.map((d, i) => (
                    <Cell key={i} fill={DIST_COLORS[d.key] || COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <RTooltip contentStyle={TT_STYLE} formatter={(v, n) => [`${v} trips`, n]} />
                <Legend layout="vertical" align="right" verticalAlign="middle" wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>

        <ChartCard className="lg:col-span-3" title="Top 10 employees by distance" loading={loading && !data} isEmpty={!topUsers.length} height={Math.max(120, topUsers.length * 26)}>
          <ResponsiveContainer width="100%" height={Math.max(120, topUsers.length * 26)}>
            <BarChart data={topUsers} layout="vertical" margin={{ top: 2, right: 16, left: 4, bottom: 2 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
              <XAxis type="number" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} />
              <YAxis dataKey="name" type="category" width={130} tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
              <RTooltip contentStyle={TT_STYLE} formatter={(v, n) => (n === "Allowance ₹" ? [money(v), n] : [`${Number(v).toFixed(1)} km`, n])} cursor={{ fill: "#f8fafc" }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              <Bar dataKey="km" name="Odometer km" fill="#6366f1" radius={[0, 3, 3, 0]} maxBarSize={14} />
              <Bar dataKey="allowance" name="Allowance ₹" fill="#10b981" radius={[0, 3, 3, 0]} maxBarSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>

      {/* Group-by analysis */}
      <section className="mb-3 rounded-xl border border-border bg-card shadow-sm">
        <div className="flex flex-wrap items-center gap-1 border-b border-border px-2 pt-2">
          {GROUP_TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => pushQuery({ group_by: t.key }, { resetPage: false })}
              className={`-mb-px rounded-t-md border-b-2 px-2.5 py-1.5 text-xs font-medium ${
                groupBy === t.key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        {groupBy === "branch" ? (
          <p className="px-3 pt-1.5 text-[11px] text-muted-foreground">
            An employee in more than one branch is counted in each of their branches.
          </p>
        ) : null}
        <div className="overflow-x-auto p-2">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="px-2 py-1.5 font-medium">{groupHead}</th>
                {groupBy === "user" ? <th className="px-2 py-1.5 font-medium">Manager · Branch</th> : null}
                <th className="px-2 py-1.5 text-right font-medium">Trips</th>
                {groupBy !== "user" ? <th className="px-2 py-1.5 text-right font-medium">People</th> : null}
                <th className="px-2 py-1.5 text-right font-medium">Odometer km</th>
                <th className="px-2 py-1.5 text-right font-medium">GPS km</th>
                <th className="px-2 py-1.5 text-right font-medium">Allowance</th>
                <th className="px-2 py-1.5 text-right font-medium">Claimed</th>
                <th className="px-2 py-1.5 text-right font-medium">Approved</th>
                <th className="px-2 py-1.5 text-right font-medium">Pending</th>
                <th className="px-2 py-1.5 text-right font-medium">Mismatch</th>
                <th className="px-2 py-1.5 text-right font-medium">Avg duration</th>
              </tr>
            </thead>
            <tbody>
              {groupRows.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-2 py-5 text-center text-muted-foreground">
                    {loading ? "Loading…" : "No trips for the selected filters."}
                  </td>
                </tr>
              ) : (
                groupRows.map((r) => {
                  const drill = drillDown(groupBy, r)
                  return (
                    <tr key={String(r.key)} className="border-b border-border/60 last:border-0 hover:bg-muted/40">
                      <td className="px-2 py-1.5 font-medium text-foreground">
                        {drill ? (
                          <button type="button" className="text-left hover:underline" title="Show these trips below" onClick={() => pushQuery(drill)}>
                            {groupLabel(groupBy, r, period)}
                          </button>
                        ) : (
                          groupLabel(groupBy, r, period)
                        )}
                      </td>
                      {groupBy === "user" ? (
                        <td className="px-2 py-1.5 text-muted-foreground">
                          {[r.manager_name, r.branch_names].filter(Boolean).join(" · ") || "—"}
                        </td>
                      ) : null}
                      <td className="px-2 py-1.5 text-right">{num(r.trips)}</td>
                      {groupBy !== "user" ? <td className="px-2 py-1.5 text-right">{num(r.people)}</td> : null}
                      <td className="px-2 py-1.5 text-right">{num(r.odometer_km)}</td>
                      <td className="px-2 py-1.5 text-right">{num(r.gps_km)}</td>
                      <td className="px-2 py-1.5 text-right font-medium">{money(r.allowance_amount)}</td>
                      <td className="px-2 py-1.5 text-right">{money(r.claimed_amount)}</td>
                      <td className="px-2 py-1.5 text-right">{money(r.approved_amount)}</td>
                      <td className="px-2 py-1.5 text-right">{money(r.pending_amount)}</td>
                      <td className="px-2 py-1.5 text-right">
                        {r.mismatch_trips ? `${r.mismatch_trips} (${r.mismatch_pct}%)` : "0"}
                      </td>
                      <td className="px-2 py-1.5 text-right">{minutes(r.avg_duration_minutes)}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Trips */}
      <section className="rounded-xl border border-border bg-card shadow-sm">
        <div className="flex items-center justify-between px-3 pt-2.5">
          <h2 className="text-sm font-semibold text-foreground">
            Trips <span className="font-normal text-muted-foreground">({num(meta.total)})</span>
          </h2>
          <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
            <IconClockHour4 size={12} /> Trip date is the start date (IST)
          </span>
        </div>
        <div className="overflow-x-auto p-2">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                {TRIP_COLUMNS.map((c) => (
                  <th key={c.key} className={`whitespace-nowrap px-2 py-1.5 font-medium ${c.align === "right" ? "text-right" : ""}`}>
                    {sortHeader(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={TRIP_COLUMNS.length} className="px-2 py-5 text-center text-muted-foreground">
                    {loading ? "Loading…" : "No trips for the selected filters."}
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="border-b border-border/60 last:border-0 hover:bg-muted/40">
                    {TRIP_COLUMNS.map((c) => (
                      <td key={c.key} className={`px-2 py-1.5 ${c.align === "right" ? "text-right" : ""} ${c.key === "user_name" ? "max-w-[220px]" : "whitespace-nowrap"}`}>
                        {renderCell(c, r)}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-1">
            Rows
            <select
              className="rounded border border-border bg-background px-1 py-0.5"
              value={limit}
              onChange={(e) => pushQuery({ limit: Number(e.target.value) })}
            >
              {[25, 50, 100, 200].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span>
              Page {meta.total ? page : 0} of {meta.pages || 0}
            </span>
            <Button size="sm" variant="outline" className="h-7" disabled={page <= 1 || loading} onClick={() => pushQuery({ page: page - 1 }, { resetPage: false })}>
              Previous
            </Button>
            <Button size="sm" variant="outline" className="h-7" disabled={page >= (meta.pages || 0) || loading} onClick={() => pushQuery({ page: page + 1 }, { resetPage: false })}>
              Next
            </Button>
          </div>
        </div>
      </section>
    </ListingPageContainer>
  )
}

export default function FieldTripReportPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<p className="p-4 text-sm text-muted-foreground">Loading…</p>}>
        <ReportContent />
      </Suspense>
    </ProtectedRoute>
  )
}
