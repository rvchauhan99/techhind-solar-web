/** Small display helpers for the route planning screens. */

export function fmtDuration(min) {
    const m = Math.max(0, Math.round(Number(min) || 0));
    const h = Math.floor(m / 60);
    const r = m % 60;
    if (!h) return `${r} min`;
    return r ? `${h} h ${r} min` : `${h} h`;
}

export function fmtKm(km) {
    const n = Number(km);
    if (!Number.isFinite(n)) return "—";
    return `${n >= 100 ? Math.round(n) : n.toFixed(1)} km`;
}

export function fmtDate(d) {
    if (!d) return "—";
    const s = String(d).slice(0, 10);
    const [y, m, day] = s.split("-");
    if (!y || !m || !day) return s;
    return `${day}-${m}-${y}`;
}

export const ACCURACY_TEXT = {
    exact: "Exact",
    village: "Village",
    pincode: "Pincode area",
};

/** MUI chip props for a location accuracy. */
export function accuracyChip(location) {
    if (!location) return { label: "No location", color: "error", variant: "outlined" };
    if (location.accuracy === "exact") return { label: "Exact", color: "success", variant: "outlined" };
    if (location.accuracy === "village") return { label: "Village", color: "warning", variant: "outlined" };
    if (location.rough) return { label: "Rough area", color: "error", variant: "outlined" };
    return { label: "Pincode area", color: "warning", variant: "outlined" };
}

export const PRIORITY_TEXT = { high: "High", medium: "Medium", low: "Low" };
export const PRIORITY_CHIP = { high: "error", medium: "warning", low: "default" };

export const STATUS_TEXT = {
    draft: "Draft",
    confirmed: "Confirmed",
    dispatched: "Dispatched",
    completed: "Completed",
    cancelled: "Cancelled",
};
export const STATUS_CHIP = { draft: "default", confirmed: "primary", dispatched: "info", completed: "success", cancelled: "error" };

export const END_TYPES = [
    { value: "open", label: "End at last delivery" },
    { value: "warehouse", label: "Back to warehouse" },
    { value: "custom", label: "Somewhere else" },
];

export const SPEED_OPTIONS = [
    { value: 1, label: "Same as a car" },
    { value: 1.1, label: "10% slower than a car" },
    { value: 1.2, label: "20% slower (tempo / small truck)" },
    { value: 1.3, label: "30% slower (loaded truck)" },
    { value: 1.5, label: "50% slower (heavy truck, village roads)" },
];

export const UNASSIGNED_REASON = {
    capacity: "Did not fit in the vehicle",
    day_end: "Cannot be delivered before day end",
};
