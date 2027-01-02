"use client";

/**
 * Route planner: pick the warehouse, vehicle and orders, choose how to plan, see the route on the map,
 * compare methods, reorder by hand, then save the plan as a draft. Challans are made from the confirmed plan.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    IconButton,
    InputAdornment,
    MenuItem,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    Tooltip,
    Typography,
} from "@mui/material";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import RouteIcon from "@mui/icons-material/AltRoute";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import SaveIcon from "@mui/icons-material/Save";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import * as svc from "@/services/deliveryRoutePlanningService";
import { toastErrorFromApi, toastSuccess, toastWarning } from "@/utils/toast";
import {
    END_TYPES,
    PRIORITY_CHIP,
    PRIORITY_TEXT,
    SPEED_OPTIONS,
    UNASSIGNED_REASON,
    accuracyChip,
    fmtDate,
    fmtDuration,
    fmtKm,
} from "./routeFormat";

const RouteMap = dynamic(() => import("@/components/delivery/RouteMap"), {
    ssr: false,
    loading: () => (
        <Box sx={{ height: 520, display: "grid", placeItems: "center", bgcolor: "#f1f5f9", borderRadius: 2 }}>
            <CircularProgress size={28} />
        </Box>
    ),
});

const EMPTY_FILTERS = { q: "", priority: "", location: "" };

function TotalTile({ label, value, hint, tone }) {
    return (
        <Box sx={{ px: 1.5, py: 1, borderRadius: 1.5, border: "1px solid", borderColor: tone === "bad" ? "error.light" : "divider", minWidth: 120 }}>
            <Typography variant="caption" color="text.secondary">
                {label}
            </Typography>
            <Typography variant="subtitle1" sx={{ fontWeight: 700, lineHeight: 1.3, color: tone === "bad" ? "error.main" : "text.primary" }}>
                {value}
            </Typography>
            {hint && (
                <Typography variant="caption" color="text.secondary">
                    {hint}
                </Typography>
            )}
        </Box>
    );
}

export default function RoutePlanner({ editPlanId = null, perm = {} }) {
    const router = useRouter();
    const [options, setOptions] = useState(null);
    const [optError, setOptError] = useState(null);

    // Settings
    const [warehouseId, setWarehouseId] = useState("");
    const [planDate, setPlanDate] = useState("");
    const [vehicleId, setVehicleId] = useState("");
    const [capacity, setCapacity] = useState("");
    const [startTime, setStartTime] = useState("09:00");
    const [serviceMin, setServiceMin] = useState(30);
    const [dayEnd, setDayEnd] = useState("18:30");
    const [speedFactor, setSpeedFactor] = useState(1.2);
    const [endType, setEndType] = useState("open");
    const [endLocation, setEndLocation] = useState("");
    const [fitDay, setFitDay] = useState(false);
    const [method, setMethod] = useState("fastest");

    // Orders
    const [candidates, setCandidates] = useState([]);
    const [bomMissing, setBomMissing] = useState([]);
    const [summary, setSummary] = useState(null);
    const [loadingCands, setLoadingCands] = useState(false);
    const [filters, setFilters] = useState(EMPTY_FILTERS);
    const [selected, setSelected] = useState(() => new Set());

    // Results
    const [result, setResult] = useState(null);
    const [stale, setStale] = useState(false);
    const [planning, setPlanning] = useState(false);
    const [compare, setCompare] = useState(null);
    const [comparing, setComparing] = useState(false);
    const [saveOpen, setSaveOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [saveForm, setSaveForm] = useState({ vehicle_id: "", driver_name: "", driver_mobile: "", transporter_name: "", vehicle_no: "", remarks: "" });
    const [editPlan, setEditPlan] = useState(null);
    const loadedEdit = useRef(false);

    // ---------------------------------------------------------------- load options (+ plan being edited)
    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const opts = await svc.getPlannerOptions();
                if (!alive) return;
                setOptions(opts);
                setPlanDate(opts.today);
                const d = opts.defaults || {};
                setStartTime(d.start_time || "09:00");
                setServiceMin(d.service_min ?? 30);
                setDayEnd(d.day_end || "18:30");
                setSpeedFactor(d.speed_factor ?? 1.2);
                if (editPlanId) {
                    const plan = await svc.getPlan(editPlanId);
                    if (!alive) return;
                    if (plan.status !== "draft") {
                        setOptError(`Plan ${plan.plan_no || plan.id} is ${plan.status}; only a draft can be changed.`);
                        return;
                    }
                    setEditPlan(plan);
                    const s = plan.settings || {};
                    setWarehouseId(String(plan.warehouse_id));
                    setPlanDate(String(plan.plan_date).slice(0, 10));
                    setVehicleId(plan.vehicle_id ? String(plan.vehicle_id) : "");
                    setCapacity(plan.capacity_panels ?? "");
                    setStartTime(s.start_time || "09:00");
                    setServiceMin(s.service_min ?? 30);
                    setDayEnd(s.day_end || "18:30");
                    setSpeedFactor(s.speed_factor ?? 1.2);
                    setEndType(s.end_type || "open");
                    setEndLocation(s.end && s.end_type === "custom" ? `${s.end.lat}, ${s.end.lng}` : "");
                    setFitDay(Boolean(s.fit_day));
                    setMethod(plan.method || "fastest");
                    setSelected(new Set(plan.stops.map((x) => x.order_id)));
                    setSaveForm({
                        driver_name: plan.driver_name || "",
                        driver_mobile: plan.driver_mobile || "",
                        transporter_name: plan.transporter_name || "",
                        vehicle_no: plan.vehicle_id ? "" : plan.vehicle_no || "",
                        remarks: plan.remarks || "",
                    });
                    loadedEdit.current = true;
                } else {
                    const first = opts.warehouses.find((w) => w.has_location) || opts.warehouses[0];
                    if (first) setWarehouseId(String(first.id));
                }
            } catch (err) {
                if (alive) setOptError(err?.response?.data?.message || "Could not load the planner.");
            }
        })();
        return () => {
            alive = false;
        };
    }, [editPlanId]);

    const warehouse = useMemo(() => options?.warehouses.find((w) => String(w.id) === String(warehouseId)) || null, [options, warehouseId]);
    const vehicle = useMemo(() => options?.vehicles.find((v) => String(v.id) === String(vehicleId)) || null, [options, vehicleId]);
    const maxStops = options?.max_stops || 80;

    // ---------------------------------------------------------------- candidates
    const loadCandidates = useCallback(async () => {
        if (!warehouseId) return;
        setLoadingCands(true);
        try {
            const params = { warehouse_id: warehouseId, plan_date: planDate || undefined };
            if (editPlan?.id) params.exclude_plan_id = editPlan.id;
            const data = await svc.getCandidates(params);
            setCandidates(data.rows || []);
            setBomMissing(data.bom_missing || []);
            setSummary(data.summary || null);
            // Drop selections that are no longer available (e.g. planned elsewhere meanwhile).
            const ids = new Set((data.rows || []).map((r) => r.order_id));
            setSelected((prev) => new Set([...prev].filter((id) => ids.has(id))));
        } catch (err) {
            toastErrorFromApi(err, "Could not load orders");
        } finally {
            setLoadingCands(false);
        }
    }, [warehouseId, planDate, editPlan?.id]);

    useEffect(() => {
        loadCandidates();
    }, [loadCandidates]);

    // When the warehouse changes on a new plan, start a fresh selection.
    const prevWarehouse = useRef(warehouseId);
    useEffect(() => {
        if (prevWarehouse.current && prevWarehouse.current !== warehouseId && !loadedEdit.current) {
            setSelected(new Set());
            setResult(null);
            setCompare(null);
        }
        loadedEdit.current = false;
        prevWarehouse.current = warehouseId;
    }, [warehouseId]);

    // Any change of input makes a shown result out of date.
    useEffect(() => {
        if (result) setStale(true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selected, vehicleId, capacity, startTime, serviceMin, dayEnd, speedFactor, endType, endLocation, fitDay, planDate, warehouseId]);

    const shown = useMemo(() => {
        const q = filters.q.trim().toLowerCase();
        // Orders that can be planned first; within them, the oldest delivery date first.
        const sorted = [...candidates].sort(
            (a, b) =>
                Number(!a.location) - Number(!b.location) ||
                String(a.planned_delivery_date || "9999").localeCompare(String(b.planned_delivery_date || "9999")) ||
                a.order_id - b.order_id
        );
        return sorted.filter((r) => {
            if (filters.priority && r.priority !== filters.priority) return false;
            if (filters.location === "exact" && r.location?.accuracy !== "exact") return false;
            if (filters.location === "approx" && !(r.location && r.location.accuracy !== "exact")) return false;
            if (filters.location === "missing" && r.location) return false;
            if (!q) return true;
            return [r.order_number, r.customer_name, r.mobile_number, r.address, r.district, r.taluka, r.pin_code]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(q);
        });
    }, [candidates, filters]);

    const byId = useMemo(() => new Map(candidates.map((r) => [r.order_id, r])), [candidates]);
    const selectedRows = useMemo(() => [...selected].map((id) => byId.get(id)).filter(Boolean), [selected, byId]);
    const selectedPanels = selectedRows.reduce((a, r) => a + (r.panels || 0), 0);
    const effectiveCapacity = capacity !== "" && capacity != null ? Number(capacity) : vehicle?.capacity_panels ?? null;

    const toggle = useCallback(
        (id) => {
            const row = byId.get(id);
            if (!row?.location) {
                toastWarning("This order has no delivery location. Set a pin on its Delivery tab first.");
                return;
            }
            setSelected((prev) => {
                const next = new Set(prev);
                if (next.has(id)) next.delete(id);
                else if (next.size >= maxStops) {
                    toastWarning(`At most ${maxStops} orders fit in one plan.`);
                    return prev;
                } else next.add(id);
                return next;
            });
        },
        [byId, maxStops]
    );

    const selectAllShown = () => {
        setSelected((prev) => {
            const next = new Set(prev);
            for (const r of shown) {
                if (next.size >= maxStops) break;
                if (r.location) next.add(r.order_id);
            }
            if (shown.some((r) => r.location && !next.has(r.order_id))) toastWarning(`Selection stopped at ${maxStops} orders.`);
            return next;
        });
    };

    // ---------------------------------------------------------------- plan / compare / save
    const buildBody = (overrides = {}) => ({
        warehouse_id: Number(warehouseId),
        order_ids: [...selected],
        method,
        vehicle_id: vehicleId ? Number(vehicleId) : undefined,
        capacity_panels: capacity !== "" && capacity != null ? Number(capacity) : undefined,
        plan_date: planDate || undefined,
        end_type: endType,
        end_location: endType === "custom" ? endLocation : undefined,
        plan_id: editPlan?.id || undefined,
        settings: {
            start_time: startTime,
            service_min: Number(serviceMin),
            day_end: dayEnd,
            speed_factor: Number(speedFactor),
            fit_day: fitDay,
        },
        ...overrides,
    });

    const runPlan = async (overrides = {}) => {
        if (!selected.size) {
            toastWarning("Select the orders to deliver first.");
            return;
        }
        setPlanning(true);
        try {
            const data = await svc.optimizeRoute(buildBody(overrides));
            setResult(data);
            setStale(false);
            if (overrides.method) setMethod(overrides.method);
        } catch (err) {
            toastErrorFromApi(err, "Could not plan the route");
        } finally {
            setPlanning(false);
        }
    };

    const runCompare = async () => {
        if (!selected.size) {
            toastWarning("Select the orders to deliver first.");
            return;
        }
        setComparing(true);
        try {
            const manual = result?.stops?.length ? result.stops.map((s) => s.order_id) : undefined;
            setCompare(await svc.compareRoutes(buildBody({ manual_order: manual })));
        } catch (err) {
            toastErrorFromApi(err, "Could not compare routes");
        } finally {
            setComparing(false);
        }
    };

    const moveStop = (index, dir) => {
        if (!result) return;
        const seq = result.stops.map((s) => s.order_id);
        const j = index + dir;
        if (j < 0 || j >= seq.length) return;
        [seq[index], seq[j]] = [seq[j], seq[index]];
        runPlan({ method: "manual", manual_order: seq, order_ids: seq });
    };

    const removeStop = (orderId) => {
        setSelected((prev) => {
            const next = new Set(prev);
            next.delete(orderId);
            return next;
        });
    };

    const openSave = () => {
        if (!result || stale) {
            toastWarning("Plan the route again with the latest changes before saving.");
            return;
        }
        setSaveForm((f) => ({
            ...f,
            vehicle_id: vehicleId,
            ...(!editPlan && vehicle
                ? {
                      driver_name: f.driver_name || vehicle.driver_name || "",
                      driver_mobile: f.driver_mobile || vehicle.driver_mobile || "",
                      transporter_name: f.transporter_name || vehicle.transporter_name || "",
                  }
                : {}),
        }));
        setSaveOpen(true);
    };

    // A vehicle picked while saving keeps the route as it is; its driver and transporter are filled in.
    const pickSaveVehicle = (id) => {
        const v = options.vehicles.find((x) => String(x.id) === id);
        setSaveForm((f) => ({
            ...f,
            vehicle_id: id,
            ...(v ? { vehicle_no: "", driver_name: v.driver_name || "", driver_mobile: v.driver_mobile || "", transporter_name: v.transporter_name || "" } : {}),
        }));
    };
    const saveVehicle = options?.vehicles.find((v) => String(v.id) === saveForm.vehicle_id) || null;
    const saveVehicleChanged = saveForm.vehicle_id !== vehicleId;
    const typedCapacity = capacity !== "" && capacity != null ? Number(capacity) : null;
    const saveCapacity = !saveVehicleChanged ? effectiveCapacity : saveVehicle ? saveVehicle.capacity_panels : typedCapacity;

    const save = async () => {
        setSaving(true);
        try {
            const body = buildBody({
                method: result.method,
                order_ids: result.stops.map((s) => s.order_id),
                sequence: result.stops.map((s) => s.order_id),
                driver_name: saveForm.driver_name || null,
                driver_mobile: saveForm.driver_mobile || null,
                transporter_name: saveForm.transporter_name || null,
                vehicle_id: saveForm.vehicle_id ? Number(saveForm.vehicle_id) : undefined,
                // Another vehicle than the one planned with brings its own capacity.
                ...(saveVehicleChanged && saveVehicle ? { capacity_panels: undefined } : {}),
                vehicle_no: saveForm.vehicle_id ? undefined : saveForm.vehicle_no || null,
                remarks: saveForm.remarks || null,
            });
            const plan = editPlan ? await svc.updatePlan(editPlan.id, body) : await svc.createPlan(body);
            toastSuccess(editPlan ? `Plan ${plan.plan_no || plan.id} updated` : `Plan ${plan.plan_no || plan.id} saved as draft`);
            setSaveOpen(false);
            router.push(`/delivery-route-planning/${plan.id}`);
        } catch (err) {
            toastErrorFromApi(err, "Could not save the plan");
        } finally {
            setSaving(false);
        }
    };

    // ---------------------------------------------------------------- map data
    const resultSeq = useMemo(() => {
        const m = new Map();
        if (result && !stale) result.stops.forEach((s) => m.set(s.order_id, s.sequence));
        return m;
    }, [result, stale]);

    const mapPoints = useMemo(
        () =>
            candidates
                .filter((r) => r.location)
                .map((r) => ({
                    id: r.order_id,
                    lat: r.location.lat,
                    lng: r.location.lng,
                    title: `${resultSeq.has(r.order_id) ? `#${resultSeq.get(r.order_id)} · ` : ""}${r.order_number} · ${r.customer_name || ""}`,
                    subtitle: `${r.panels} panels · ${PRIORITY_TEXT[r.priority]} · ${r.district || r.pin_code || ""}${r.location.accuracy !== "exact" ? " · approx." : ""}`,
                    selected: selected.has(r.order_id),
                    seq: resultSeq.get(r.order_id) ?? null,
                    accuracy: r.location.accuracy,
                    priority: r.priority,
                    muted: result && !stale && selected.has(r.order_id) && !resultSeq.has(r.order_id),
                })),
        [candidates, selected, resultSeq, result, stale]
    );

    const mapWarehouse = warehouse?.has_location ? { lat: warehouse.latitude, lng: warehouse.longitude, name: warehouse.name } : null;
    const mapEnd = result && !stale && result.end && result.end_type === "custom" ? result.end : null;

    const mapsLinks = useMemo(() => {
        if (!result || stale || !result.stops.length || !mapWarehouse) return [];
        return svc.googleMapsRouteLinks(
            mapWarehouse,
            result.stops.map((s) => s.location),
            result.end && result.end_type !== "open" ? result.end : null
        );
    }, [result, stale, mapWarehouse]);

    // ---------------------------------------------------------------- render
    if (optError) return <Alert severity="error">{optError}</Alert>;
    if (!options)
        return (
            <Box sx={{ py: 8, display: "grid", placeItems: "center" }}>
                <CircularProgress />
            </Box>
        );

    const methodInfo = options.methods.find((m) => m.key === method);
    const canSave = editPlan ? perm.can_update : perm.can_create;

    return (
        <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
            {editPlan && (
                <Alert severity="info">
                    Changing draft plan <b>{editPlan.plan_no || editPlan.id}</b>. Plan the route again, then save.
                </Alert>
            )}
            {!options.warehouses.length && (
                <Alert severity="warning">You are not a delivery manager of any warehouse, so there is nothing to plan.</Alert>
            )}
            {warehouse && !warehouse.has_location && (
                <Alert severity="warning">
                    Warehouse <b>{warehouse.name}</b> has no location. Add it in Company Profile → Warehouses so routes can start there.
                </Alert>
            )}

            {/* Settings */}
            <Paper variant="outlined" sx={{ p: 1.5 }}>
                <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, minmax(0, 1fr))" } }}>
                    <TextField select size="small" label="Start from warehouse" value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} disabled={Boolean(editPlan)}>
                        {options.warehouses.map((w) => (
                            <MenuItem key={w.id} value={String(w.id)}>
                                {w.name}
                                {!w.has_location ? " (no location)" : ""}
                            </MenuItem>
                        ))}
                    </TextField>
                    <TextField size="small" type="date" label="Delivery date" value={planDate} onChange={(e) => setPlanDate(e.target.value)} InputLabelProps={{ shrink: true }} />
                    <TextField select size="small" label="Vehicle" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
                        <MenuItem value="">Not decided yet</MenuItem>
                        {options.vehicles.map((v) => (
                            <MenuItem key={v.id} value={String(v.id)}>
                                {v.vehicle_no}
                                {v.capacity_panels ? ` · ${v.capacity_panels} panels` : ""}
                            </MenuItem>
                        ))}
                    </TextField>
                    <TextField
                        size="small"
                        type="number"
                        label="Capacity (panels)"
                        value={capacity}
                        placeholder={vehicle?.capacity_panels ? String(vehicle.capacity_panels) : "No limit"}
                        onChange={(e) => setCapacity(e.target.value)}
                        InputLabelProps={{ shrink: true }}
                        helperText={capacity === "" && vehicle?.capacity_panels ? "From the vehicle" : " "}
                        sx={{ "& .MuiFormHelperText-root": { mt: 0, lineHeight: 1.2 } }}
                    />
                    <TextField size="small" type="time" label="Leaves warehouse at" value={startTime} onChange={(e) => setStartTime(e.target.value)} InputLabelProps={{ shrink: true }} />
                    <TextField
                        size="small"
                        type="number"
                        label="Unloading time per stop"
                        value={serviceMin}
                        onChange={(e) => setServiceMin(e.target.value)}
                        InputProps={{ endAdornment: <InputAdornment position="end">min</InputAdornment> }}
                    />
                    <TextField size="small" type="time" label="Day ends at" value={dayEnd} onChange={(e) => setDayEnd(e.target.value)} InputLabelProps={{ shrink: true }} />
                    <TextField select size="small" label="Vehicle speed" value={speedFactor} onChange={(e) => setSpeedFactor(Number(e.target.value))}>
                        {SPEED_OPTIONS.map((o) => (
                            <MenuItem key={o.value} value={o.value}>
                                {o.label}
                            </MenuItem>
                        ))}
                    </TextField>
                </Box>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.25, alignItems: "center", mt: 1.25 }}>
                    <TextField select size="small" label="Route ends" value={endType} onChange={(e) => setEndType(e.target.value)} sx={{ minWidth: 200 }}>
                        {END_TYPES.map((o) => (
                            <MenuItem key={o.value} value={o.value}>
                                {o.label}
                            </MenuItem>
                        ))}
                    </TextField>
                    {endType === "custom" && (
                        <TextField
                            size="small"
                            label="End point (Google Maps link or lat, lng)"
                            value={endLocation}
                            onChange={(e) => setEndLocation(e.target.value)}
                            sx={{ minWidth: 320, flex: 1 }}
                        />
                    )}
                    <FormControlLabel
                        control={<Checkbox size="small" checked={fitDay} onChange={(e) => setFitDay(e.target.checked)} />}
                        label="Fit within the working day (leave out what cannot be delivered before day end)"
                    />
                </Box>
            </Paper>

            {/* Orders + map */}
            <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", lg: "minmax(360px, 5fr) 7fr" } }}>
                <Paper variant="outlined" sx={{ display: "flex", flexDirection: "column", minHeight: 0, height: { lg: 640 } }}>
                    <Box sx={{ p: 1.25, borderBottom: "1px solid", borderColor: "divider", display: "flex", flexDirection: "column", gap: 1 }}>
                        <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 1 }}>
                            <Typography variant="subtitle2">Orders waiting for delivery</Typography>
                            <Typography variant="caption" color="text.secondary">
                                {summary ? `${summary.total} orders · ${summary.panels} panels · ${summary.approximate} approx. · ${summary.missing} no location` : ""}
                            </Typography>
                        </Box>
                        <TextField
                            size="small"
                            placeholder="Order, customer, mobile, village, pincode"
                            value={filters.q}
                            onChange={(e) => setFilters((f) => ({ ...f, q: e.target.value }))}
                            InputProps={{
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon fontSize="small" />
                                    </InputAdornment>
                                ),
                            }}
                        />
                        <Box sx={{ display: "flex", gap: 1 }}>
                            <TextField select size="small" label="Priority" value={filters.priority} onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))} sx={{ flex: 1 }}>
                                <MenuItem value="">All</MenuItem>
                                <MenuItem value="high">High</MenuItem>
                                <MenuItem value="medium">Medium</MenuItem>
                                <MenuItem value="low">Low</MenuItem>
                            </TextField>
                            <TextField select size="small" label="Location" value={filters.location} onChange={(e) => setFilters((f) => ({ ...f, location: e.target.value }))} sx={{ flex: 1 }}>
                                <MenuItem value="">All</MenuItem>
                                <MenuItem value="exact">Exact pin</MenuItem>
                                <MenuItem value="approx">Approximate</MenuItem>
                                <MenuItem value="missing">No location</MenuItem>
                            </TextField>
                        </Box>
                        <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
                            <Button size="small" onClick={selectAllShown} disabled={!shown.length}>
                                Select all shown ({shown.length})
                            </Button>
                            <Button size="small" color="inherit" onClick={() => setSelected(new Set())} disabled={!selected.size}>
                                Clear
                            </Button>
                            {loadingCands && <CircularProgress size={16} />}
                        </Box>
                    </Box>
                    <Box sx={{ flex: 1, overflowY: "auto", minHeight: 200, maxHeight: { xs: 420, lg: "none" } }}>
                        {!loadingCands && !shown.length && (
                            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
                                No orders waiting for delivery from this warehouse{filters.q || filters.priority || filters.location ? " match these filters" : ""}.
                            </Typography>
                        )}
                        {bomMissing.length > 0 && (
                            <Alert severity="warning" sx={{ m: 1, py: 0 }}>
                                {bomMissing.length} order(s) cannot be planned because the BOM is missing: {bomMissing.slice(0, 5).map((o) => o.order_number).join(", ")}
                                {bomMissing.length > 5 ? " …" : ""}
                            </Alert>
                        )}
                        {shown.map((r) => {
                            const isSel = selected.has(r.order_id);
                            const chip = accuracyChip(r.location);
                            return (
                                <Box
                                    key={r.order_id}
                                    onClick={() => toggle(r.order_id)}
                                    sx={{
                                        display: "flex",
                                        gap: 1,
                                        px: 1,
                                        py: 0.75,
                                        cursor: "pointer",
                                        borderBottom: "1px solid",
                                        borderColor: "divider",
                                        bgcolor: isSel ? "action.selected" : "transparent",
                                        "&:hover": { bgcolor: isSel ? "action.selected" : "action.hover" },
                                        opacity: r.location ? 1 : 0.6,
                                    }}
                                >
                                    <Checkbox size="small" checked={isSel} sx={{ p: 0.25, alignSelf: "flex-start" }} tabIndex={-1} />
                                    <Box sx={{ minWidth: 0, flex: 1 }}>
                                        <Box sx={{ display: "flex", gap: 0.75, alignItems: "center", flexWrap: "wrap" }}>
                                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                                {r.order_number}
                                            </Typography>
                                            <Chip size="small" label={PRIORITY_TEXT[r.priority]} color={PRIORITY_CHIP[r.priority]} variant={r.priority === "low" ? "outlined" : "filled"} sx={{ height: 20 }} />
                                            <Chip size="small" {...chip} sx={{ height: 20 }} />
                                            {r.delivery_status === "partial" && <Chip size="small" label="Part delivered" color="info" variant="outlined" sx={{ height: 20 }} />}
                                            {r.location?.needs_check && <Chip size="small" label="Check pincode" color="error" variant="outlined" sx={{ height: 20 }} />}
                                        </Box>
                                        <Typography variant="body2" noWrap title={r.customer_name}>
                                            {r.customer_name}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary" component="div" noWrap title={r.address}>
                                            {[r.taluka, r.district, r.pin_code].filter(Boolean).join(", ") || r.address}
                                        </Typography>
                                    </Box>
                                    <Box sx={{ textAlign: "right", flexShrink: 0 }}>
                                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                            {r.panels} panels
                                        </Typography>
                                        <Typography variant="caption" color={r.overdue_days > 0 ? "error.main" : "text.secondary"} component="div">
                                            {r.planned_delivery_date ? fmtDate(r.planned_delivery_date) : "No date"}
                                            {r.overdue_days > 0 ? ` · ${r.overdue_days}d late` : ""}
                                        </Typography>
                                        {r.capacity_kw != null && (
                                            <Typography variant="caption" color="text.secondary" component="div">
                                                {r.capacity_kw} kW
                                            </Typography>
                                        )}
                                    </Box>
                                </Box>
                            );
                        })}
                    </Box>
                    <Box sx={{ p: 1.25, borderTop: "1px solid", borderColor: "divider", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1 }}>
                        <Typography variant="body2">
                            <b>{selected.size}</b> selected · <b>{selectedPanels}</b> panels
                            {effectiveCapacity ? (
                                <Typography component="span" variant="body2" color={selectedPanels > effectiveCapacity ? "error.main" : "text.secondary"}>
                                    {" "}
                                    / {effectiveCapacity} capacity
                                </Typography>
                            ) : null}
                        </Typography>
                    </Box>
                </Paper>

                <Paper variant="outlined" sx={{ p: 1.25, display: "flex", flexDirection: "column", gap: 1.25 }}>
                    <RouteMap
                        warehouse={mapWarehouse}
                        end={mapEnd}
                        points={mapPoints}
                        geometry={result && !stale ? result.geometry : null}
                        onPointClick={toggle}
                        height={470}
                    />
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}>
                        <TextField select size="small" label="How to plan" value={method} onChange={(e) => setMethod(e.target.value)} sx={{ minWidth: 220 }}>
                            {options.methods.map((m) => (
                                <MenuItem key={m.key} value={m.key}>
                                    {m.label}
                                </MenuItem>
                            ))}
                        </TextField>
                        <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 140 }}>
                            {methodInfo?.hint}
                            {method === "manual" ? " — use the arrows in the stop list to change the order." : ""}
                        </Typography>
                        <Button variant="outlined" startIcon={comparing ? <CircularProgress size={16} /> : <CompareArrowsIcon />} onClick={runCompare} disabled={comparing || planning || !selected.size || !warehouse?.has_location}>
                            Compare methods
                        </Button>
                        <Button
                            variant="contained"
                            startIcon={planning ? <CircularProgress size={16} color="inherit" /> : <RouteIcon />}
                            onClick={() => runPlan(method === "manual" && result ? { manual_order: result.stops.map((s) => s.order_id) } : {})}
                            disabled={planning || !selected.size || !warehouse?.has_location}
                        >
                            Plan route
                        </Button>
                    </Box>
                    <Typography variant="caption" color="text.secondary">
                        Click pins to select orders. Dashed rings are approximate locations (village or pincode area). W is the warehouse.
                        {options.engines?.road !== "osrm" ? " Road map is not set up: distances are straight-line estimates." : ""}
                    </Typography>
                </Paper>
            </Box>

            {/* Result */}
            {result && (
                <Paper variant="outlined" sx={{ p: 1.5, display: "flex", flexDirection: "column", gap: 1.25, opacity: stale ? 0.55 : 1 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, flex: 1 }}>
                            Planned route · {options.methods.find((m) => m.key === result.method)?.label || result.method}
                        </Typography>
                        {mapsLinks.map((l, i) => (
                            <Button key={l.url} size="small" href={l.url} target="_blank" rel="noopener noreferrer" endIcon={<OpenInNewIcon fontSize="small" />}>
                                {mapsLinks.length > 1 ? `Google Maps part ${i + 1}` : "Open in Google Maps"}
                            </Button>
                        ))}
                        {canSave && (
                            <Button variant="contained" color="success" startIcon={<SaveIcon />} onClick={openSave} disabled={stale || !result.stops.length}>
                                {editPlan ? "Update plan" : "Save plan"}
                            </Button>
                        )}
                    </Box>
                    {stale && <Alert severity="info">Orders or settings changed. Click “Plan route” again to update the route.</Alert>}
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                        <TotalTile label="Stops" value={result.totals.stops} hint={`${result.totals.panels} panels`} />
                        <TotalTile label="Distance" value={fmtKm(result.totals.distance_km)} hint={result.totals.return_km ? `incl. ${fmtKm(result.totals.return_km)} return` : undefined} />
                        <TotalTile label="Driving" value={fmtDuration(result.totals.drive_min)} />
                        <TotalTile label="Unloading" value={fmtDuration(result.totals.service_min)} />
                        <TotalTile label="Leaves → finishes" value={`${result.totals.start_time} → ${result.totals.finish_time}`} tone={result.totals.late_stops ? "bad" : undefined} hint={fmtDuration(result.totals.total_min)} />
                        <TotalTile label="Road data" value={result.engine.road === "osrm" ? "Road map" : "Straight line"} hint={result.engine.optimizer === "vroom" ? "Route optimizer" : result.engine.optimizer === "built-in" ? "Built-in optimizer" : result.engine.optimizer === "manual" ? "Your order" : "Rule"} tone={result.engine.road === "osrm" ? undefined : "bad"} />
                    </Box>
                    {result.warnings.map((w) => (
                        <Alert key={w.code} severity={["capacity", "day_end", "after_day_end", "straight_line", "over_capacity"].includes(w.code) ? "warning" : "info"} sx={{ py: 0 }}>
                            {w.message}
                        </Alert>
                    ))}

                    <Box sx={{ overflowX: "auto" }}>
                        <Table size="small" sx={{ "& td, & th": { whiteSpace: "nowrap" }, "& td:nth-of-type(2), & td:nth-of-type(3)": { whiteSpace: "normal" } }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell>#</TableCell>
                                    <TableCell>Order / customer</TableCell>
                                    <TableCell>Place</TableCell>
                                    <TableCell align="right">Panels</TableCell>
                                    <TableCell align="right">Drive</TableCell>
                                    <TableCell>Arrives</TableCell>
                                    <TableCell>Leaves</TableCell>
                                    <TableCell>Location</TableCell>
                                    <TableCell align="right" />
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {result.stops.map((s, i) => {
                                    const chip = accuracyChip(s.location);
                                    return (
                                        <TableRow key={s.order_id} hover sx={s.after_day_end ? { bgcolor: "rgba(220,38,38,0.06)" } : undefined}>
                                            <TableCell sx={{ fontWeight: 700 }}>{s.sequence}</TableCell>
                                            <TableCell>
                                                <Box sx={{ display: "flex", gap: 0.75, alignItems: "center" }}>
                                                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                                        {s.order_number}
                                                    </Typography>
                                                    <Chip size="small" label={PRIORITY_TEXT[s.priority]} color={PRIORITY_CHIP[s.priority]} variant={s.priority === "low" ? "outlined" : "filled"} sx={{ height: 18 }} />
                                                </Box>
                                                <Typography variant="caption" color="text.secondary">
                                                    {s.customer_name}
                                                    {s.mobile_number ? ` · ${s.mobile_number}` : ""}
                                                </Typography>
                                            </TableCell>
                                            <TableCell sx={{ maxWidth: 280 }}>
                                                <Typography variant="caption" sx={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }} title={s.address}>
                                                    {s.address}
                                                </Typography>
                                            </TableCell>
                                            <TableCell align="right">{s.panels}</TableCell>
                                            <TableCell align="right">
                                                <Typography variant="body2">{fmtKm(s.leg_km)}</Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {fmtDuration(s.leg_min)}
                                                </Typography>
                                            </TableCell>
                                            <TableCell>
                                                <Typography variant="body2" color={s.after_day_end ? "error.main" : "text.primary"} sx={{ fontWeight: 600 }}>
                                                    {s.arrival_time}
                                                </Typography>
                                                <Typography variant="caption" color="text.secondary">
                                                    {s.arrival_window?.[0]}–{s.arrival_window?.[1]}
                                                </Typography>
                                            </TableCell>
                                            <TableCell>{s.departure_time}</TableCell>
                                            <TableCell>
                                                <Chip size="small" {...chip} sx={{ height: 20 }} />
                                                {s.snap_m > 2000 && (
                                                    <Tooltip title={`${fmtKm(s.snap_m / 1000)} from the nearest road on the map`}>
                                                        <Chip size="small" label="Far from road" color="error" variant="outlined" sx={{ height: 20, ml: 0.5 }} />
                                                    </Tooltip>
                                                )}
                                            </TableCell>
                                            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                                                <Tooltip title="Move up">
                                                    <span>
                                                        <IconButton size="small" onClick={() => moveStop(i, -1)} disabled={i === 0 || planning || stale}>
                                                            <ArrowUpwardIcon fontSize="small" />
                                                        </IconButton>
                                                    </span>
                                                </Tooltip>
                                                <Tooltip title="Move down">
                                                    <span>
                                                        <IconButton size="small" onClick={() => moveStop(i, 1)} disabled={i === result.stops.length - 1 || planning || stale}>
                                                            <ArrowDownwardIcon fontSize="small" />
                                                        </IconButton>
                                                    </span>
                                                </Tooltip>
                                                <Tooltip title="Take out of this plan">
                                                    <IconButton size="small" onClick={() => removeStop(s.order_id)}>
                                                        <CloseIcon fontSize="small" />
                                                    </IconButton>
                                                </Tooltip>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </Box>

                    {result.unassigned.length > 0 && (
                        <Box>
                            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                                Left out of this plan ({result.unassigned.length})
                            </Typography>
                            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
                                {result.unassigned.map((u) => (
                                    <Tooltip key={u.order_id} title={UNASSIGNED_REASON[u.reason] || u.reason}>
                                        <Chip size="small" variant="outlined" label={`${u.order_number} · ${u.panels} panels`} onDelete={() => removeStop(u.order_id)} />
                                    </Tooltip>
                                ))}
                            </Box>
                            <Typography variant="caption" color="text.secondary">
                                Saving keeps only the planned stops; these orders stay in the list for another plan.
                            </Typography>
                        </Box>
                    )}
                </Paper>
            )}

            {/* Compare */}
            <Dialog open={Boolean(compare)} onClose={() => setCompare(null)} maxWidth="lg" fullWidth>
                <DialogTitle>Compare planning methods</DialogTitle>
                <DialogContent dividers>
                    {compare && (
                        <>
                            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                                Same orders, vehicle and settings. {compare.engine.road === "osrm" ? "Road distances." : "Straight-line estimates (road map not reachable)."}
                            </Typography>
                            <Box sx={{ overflowX: "auto" }}>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Method</TableCell>
                                            <TableCell align="right">Distance</TableCell>
                                            <TableCell align="right">Driving</TableCell>
                                            <TableCell align="right">Finishes</TableCell>
                                            <TableCell align="right">Stops</TableCell>
                                            <TableCell align="right">Left out</TableCell>
                                            <TableCell align="right">After day end</TableCell>
                                            <TableCell />
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {compare.rows.map((r) => {
                                            const isBestKm = compare.best?.least_km === r.method;
                                            const isBestTime = compare.best?.least_time === r.method;
                                            return (
                                                <TableRow key={r.method} hover>
                                                    <TableCell>
                                                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                                            {r.label}
                                                            {r.method === "manual" ? " (current order)" : ""}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary">
                                                            {r.hint}
                                                        </Typography>
                                                        <Box sx={{ display: "flex", gap: 0.5, mt: 0.25 }}>
                                                            {isBestTime && <Chip size="small" color="success" label="Least time" sx={{ height: 18 }} />}
                                                            {isBestKm && <Chip size="small" color="success" variant="outlined" label="Least km" sx={{ height: 18 }} />}
                                                        </Box>
                                                    </TableCell>
                                                    <TableCell align="right">{fmtKm(r.distance_km)}</TableCell>
                                                    <TableCell align="right">{fmtDuration(r.drive_min)}</TableCell>
                                                    <TableCell align="right">{r.finish_time}</TableCell>
                                                    <TableCell align="right">{r.stops}</TableCell>
                                                    <TableCell align="right">{r.unassigned || "—"}</TableCell>
                                                    <TableCell align="right" sx={{ color: r.late_stops ? "error.main" : undefined }}>
                                                        {r.late_stops || "—"}
                                                    </TableCell>
                                                    <TableCell align="right">
                                                        <Button
                                                            size="small"
                                                            variant={r.method === method ? "contained" : "outlined"}
                                                            onClick={() => {
                                                                setCompare(null);
                                                                runPlan(r.method === "manual" ? { method: "manual", manual_order: r.sequence } : { method: r.method });
                                                            }}
                                                        >
                                                            Use this
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </Box>
                        </>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setCompare(null)}>Close</Button>
                </DialogActions>
            </Dialog>

            {/* Save */}
            <Dialog open={saveOpen} onClose={() => !saving && setSaveOpen(false)} maxWidth="sm" fullWidth>
                <DialogTitle>{editPlan ? `Update plan ${editPlan.plan_no || ""}` : "Save delivery plan"}</DialogTitle>
                <DialogContent dividers sx={{ display: "grid", gap: 1.5 }}>
                    {result && (
                        <Typography variant="body2">
                            {fmtDate(planDate)} · {result.totals.stops} stops · {result.totals.panels} panels · {fmtKm(result.totals.distance_km)} · back by {result.totals.finish_time}
                        </Typography>
                    )}
                    <TextField
                        select
                        size="small"
                        label="Vehicle"
                        value={options ? saveForm.vehicle_id : ""}
                        onChange={(e) => pickSaveVehicle(e.target.value)}
                        SelectProps={{ displayEmpty: true }}
                        InputLabelProps={{ shrink: true }}
                    >
                        <MenuItem value="">Not decided yet, or not in the list</MenuItem>
                        {saveForm.vehicle_id && !saveVehicle && (
                            <MenuItem value={saveForm.vehicle_id}>{editPlan?.vehicle_no || "Current vehicle"} · no longer in the list</MenuItem>
                        )}
                        {(options?.vehicles || []).map((v) => (
                            <MenuItem key={v.id} value={String(v.id)}>
                                {v.vehicle_no}
                                {v.capacity_panels ? ` · ${v.capacity_panels} panels` : ""}
                                {v.driver_name ? ` · ${v.driver_name}` : ""}
                            </MenuItem>
                        ))}
                    </TextField>
                    {result && saveCapacity != null && result.totals.panels > saveCapacity && (
                        <Alert severity="warning" sx={{ py: 0 }}>
                            {result.totals.panels} panels are more than this vehicle can take ({saveCapacity}). Pick a bigger vehicle or take orders out.
                        </Alert>
                    )}
                    {!saveForm.vehicle_id && (
                        <TextField size="small" label="Vehicle number (if not in the list)" value={saveForm.vehicle_no} onChange={(e) => setSaveForm((f) => ({ ...f, vehicle_no: e.target.value }))} />
                    )}
                    <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "1fr 1fr" }}>
                        <TextField size="small" label="Driver name" value={saveForm.driver_name} onChange={(e) => setSaveForm((f) => ({ ...f, driver_name: e.target.value }))} />
                        <TextField size="small" label="Driver mobile" value={saveForm.driver_mobile} onChange={(e) => setSaveForm((f) => ({ ...f, driver_mobile: e.target.value }))} />
                    </Box>
                    <TextField size="small" label="Transporter" value={saveForm.transporter_name} onChange={(e) => setSaveForm((f) => ({ ...f, transporter_name: e.target.value }))} />
                    <TextField size="small" label="Remarks" multiline minRows={2} value={saveForm.remarks} onChange={(e) => setSaveForm((f) => ({ ...f, remarks: e.target.value }))} />
                    <Alert severity="info" sx={{ py: 0 }}>
                        The plan is saved as a draft. Confirm it when the route is final; challans are then made from the plan.
                    </Alert>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setSaveOpen(false)} disabled={saving}>
                        Cancel
                    </Button>
                    <Button variant="contained" onClick={save} disabled={saving} startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}>
                        {editPlan ? "Update plan" : "Save as draft"}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
