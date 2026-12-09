"use client"

/** Field trips: user km (odometer) vs system-estimated road km. */

export const DISTANCE_STATUS_OPTIONS = [
  { value: "", label: "All" },
  { value: "ok", label: "OK" },
  { value: "mismatch", label: "Mismatch" },
  { value: "low_confidence", label: "Low GPS data" },
  { value: "pending", label: "Calculating" },
  { value: "n_a", label: "Not applicable" },
]

const STATUS_META = {
  ok: { label: "OK", cls: "bg-green-100 text-green-800" },
  mismatch: { label: "Mismatch", cls: "bg-red-100 text-red-800" },
  low_confidence: { label: "Low GPS data", cls: "bg-amber-100 text-amber-900" },
  pending: { label: "Calculating", cls: "bg-blue-100 text-blue-800" },
  n_a: { label: "—", cls: "bg-slate-100 text-slate-600" },
}

/** No GPS fix for longer than this is drawn dashed on the map (matches API coverage rule). */
export const GPS_GAP_MS = 6 * 60 * 1000

export function fmtKm(v, digits = 1) {
  if (v == null || !Number.isFinite(Number(v))) return "—"
  return `${Number(v).toFixed(digits)} km`
}

export function fmtDiff(trip) {
  if (trip?.distance_diff_km == null) return "—"
  const km = Number(trip.distance_diff_km)
  const sign = km > 0 ? "+" : ""
  const pct =
    trip.distance_diff_pct != null ? ` (${km > 0 ? "+" : ""}${Number(trip.distance_diff_pct).toFixed(0)}%)` : ""
  return `${sign}${km.toFixed(1)} km${pct}`
}

export function DistanceStatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.n_a
  return (
    <span className={`inline-flex whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-medium uppercase ${meta.cls}`}>
      {meta.label}
    </span>
  )
}

const CONFIDENCE_CLS = {
  high: "text-green-700",
  medium: "text-amber-700",
  low: "text-red-700",
}

function Stat({ label, value, hint, className = "" }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`text-sm font-semibold ${className}`}>{value}</div>
      {hint ? <div className="text-[10px] text-muted-foreground">{hint}</div> : null}
    </div>
  )
}

export function DistanceCheckCard({ trip }) {
  if (!trip) return null
  if (trip.status === "running") {
    return (
      <div className="mb-3 rounded border border-border p-2 text-xs text-muted-foreground">
        Distance check runs when the trip ends.
      </div>
    )
  }
  const label = trip.distance_confidence_label
  return (
    <div className="mb-3 rounded border border-border p-2">
      <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        Distance check <DistanceStatusBadge status={trip.distance_status} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="User km (odometer)" value={fmtKm(trip.odometer_km)} />
        <Stat
          label="Estimated road km"
          value={fmtKm(trip.estimated_km)}
          hint={trip.straight_km != null ? `Straight line ${fmtKm(trip.straight_km)}` : null}
        />
        <Stat
          label="Difference"
          value={fmtDiff(trip)}
          className={trip.distance_status === "mismatch" ? "text-red-700" : ""}
        />
        <Stat
          label="GPS confidence"
          value={label ? `${label[0].toUpperCase()}${label.slice(1)}` : "—"}
          hint={trip.distance_confidence != null ? `Score ${trip.distance_confidence}/100` : null}
          className={CONFIDENCE_CLS[label] || ""}
        />
        <Stat
          label="GPS coverage"
          value={trip.coverage_pct != null ? `${Number(trip.coverage_pct).toFixed(0)}%` : "—"}
          hint={trip.ping_count != null ? `${trip.ping_count} GPS points` : null}
        />
        <Stat
          label="Longest GPS gap"
          value={trip.max_gap_minutes != null ? `${trip.max_gap_minutes} min` : "—"}
          hint={
            trip.gap_filled_km != null && Number(trip.gap_filled_km) > 0
              ? `${fmtKm(trip.gap_filled_km)} filled in by road estimate`
              : null
          }
        />
      </div>
      <div className="mt-2 text-[10px] text-muted-foreground">
        Map: solid line = recorded GPS route; dashed line = no GPS for over 6 min (distance estimated by road).
      </div>
    </div>
  )
}

/** Gaps for LocationTrackingMap: consecutive non-mocked points more than GPS_GAP_MS apart. */
export function buildGpsGaps(points) {
  const real = (points || []).filter((p) => p.recorded_at && !p.is_mocked)
  const gaps = []
  for (let i = 1; i < real.length; i += 1) {
    const a = new Date(real[i - 1].recorded_at).getTime()
    const b = new Date(real[i].recorded_at).getTime()
    if (b - a > GPS_GAP_MS) {
      gaps.push({ started_at: real[i - 1].recorded_at, ended_at: real[i].recorded_at })
    }
  }
  return gaps
}
