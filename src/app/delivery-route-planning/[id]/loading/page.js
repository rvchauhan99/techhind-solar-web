"use client";

/**
 * Load the vehicle of a confirmed plan: last stop first, scan the serials of each order, then make one
 * challan per order. Challans are made one request at a time, so a failing order does not stop the others.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    IconButton,
    LinearProgress,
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
import EditIcon from "@mui/icons-material/Edit";
import PrintIcon from "@mui/icons-material/Print";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";
import RefreshIcon from "@mui/icons-material/Refresh";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import { usePageHeader } from "@/components/layout/nav/NavContext";
import useModulePermission from "@/hooks/useModulePermission";
import * as svc from "@/services/deliveryRoutePlanningService";
import { downloadBlob, printChallanById } from "@/utils/challanPrintUtils";
import { getApiErrorMessage, toastError, toastErrorFromApi, toastSuccess } from "@/utils/toast";
import { fmtDate } from "../../components/routeFormat";

const BarcodeScanner = dynamic(() => import("@/components/common/BarcodeScanner"), { ssr: false });

const isPending = (s) => s.status === "pending";
const todayIst = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const scanCount = (s) =>
    s.items.filter((i) => i.serialized).reduce((a, i) => ({ done: a.done + i.serials.length, need: a.need + i.load_qty }), { done: 0, need: 0 });

function stopChip(s) {
    if (!isPending(s)) return { label: s.challan?.challan_no || "Challan made", color: "success" };
    if (s.blocked) return { label: "Cannot load", color: "error" };
    if (s.ready) return { label: "Ready", color: "primary" };
    const n = scanCount(s);
    return n.need ? { label: `${n.done} / ${n.need} scanned`, color: "warning", variant: "outlined" } : { label: "Nothing to load", color: "warning", variant: "outlined" };
}

/** Everything still to load, per product, against the warehouse stock. */
function vehicleTotals(stops) {
    const map = new Map();
    stops
        .filter((s) => isPending(s) && !s.blocked)
        .forEach((s) =>
            s.items.forEach((i) => {
                if (!i.load_qty) return;
                const t = map.get(i.product_id) || { ...i, qty: 0 };
                t.qty += i.load_qty;
                map.set(i.product_id, t);
            })
        );
    return [...map.values()]
        .map((t) => ({ ...t, short: Math.max(0, t.qty - t.on_hand) }))
        .sort((a, b) => b.short - a.short || String(a.product_type || "").localeCompare(String(b.product_type || "")));
}

function QtyField({ item, disabled, onSave }) {
    const [value, setValue] = useState(String(item.load_qty));
    useEffect(() => setValue(String(item.load_qty)), [item.load_qty]);
    const save = async () => {
        if (value.trim() === String(item.load_qty)) return;
        if (!(await onSave(item, value.trim()))) setValue(String(item.load_qty));
    };
    return (
        <TextField
            size="small"
            value={value}
            disabled={disabled}
            onChange={(e) => setValue(e.target.value.replace(/[^\d]/g, ""))}
            onBlur={save}
            onKeyDown={(e) => e.key === "Enter" && e.target.blur()}
            inputProps={{ inputMode: "numeric", "aria-label": `Quantity to load of ${item.product_name}`, style: { textAlign: "right", width: 56, padding: "4px 8px" } }}
        />
    );
}

function VehicleDialog({ plan, onClose, onSaved }) {
    const [vehicles, setVehicles] = useState([]);
    const [busy, setBusy] = useState(false);
    const [f, setF] = useState({
        vehicle_id: plan.vehicle_id || "",
        vehicle_no: plan.vehicle_no || "",
        driver_name: plan.driver_name || "",
        driver_mobile: plan.driver_mobile || "",
        transporter_name: plan.transporter_name || "",
    });
    useEffect(() => {
        svc.listVehicles().then(setVehicles).catch(() => setVehicles([]));
    }, []);
    const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
    const pick = (e) => {
        const v = vehicles.find((x) => x.id === e.target.value);
        setF((x) =>
            v
                ? { vehicle_id: v.id, vehicle_no: v.vehicle_no, driver_name: v.driver_name || "", driver_mobile: v.driver_mobile || "", transporter_name: v.transporter_name || "" }
                : { ...x, vehicle_id: "" }
        );
    };
    const save = async () => {
        setBusy(true);
        try {
            await svc.updatePlanTransport(plan.id, { ...f, vehicle_id: f.vehicle_id || null });
            toastSuccess("Vehicle and driver saved");
            onSaved();
        } catch (err) {
            toastErrorFromApi(err, "Could not save the vehicle");
        } finally {
            setBusy(false);
        }
    };
    return (
        <Dialog open onClose={() => !busy && onClose()} maxWidth="xs" fullWidth>
            <DialogTitle>Vehicle and driver</DialogTitle>
            <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                <TextField select size="small" label="Vehicle" value={vehicles.some((v) => v.id === f.vehicle_id) ? f.vehicle_id : ""} onChange={pick} SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}>
                    <MenuItem value="">Other vehicle (type the number)</MenuItem>
                    {vehicles.map((v) => (
                        <MenuItem key={v.id} value={v.id}>
                            {v.vehicle_no}
                            {v.capacity_panels ? ` · ${v.capacity_panels} panels` : ""}
                        </MenuItem>
                    ))}
                </TextField>
                <TextField size="small" label="Vehicle number" value={f.vehicle_no} onChange={set("vehicle_no")} disabled={Boolean(f.vehicle_id)} />
                <TextField size="small" label="Driver name" value={f.driver_name} onChange={set("driver_name")} />
                <TextField size="small" label="Driver mobile" value={f.driver_mobile} onChange={set("driver_mobile")} />
                <TextField size="small" label="Transporter" value={f.transporter_name} onChange={set("transporter_name")} />
                <Typography variant="caption" color="text.secondary">
                    Challans already made from this plan get the same details.
                </Typography>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose} disabled={busy}>
                    Close
                </Button>
                <Button variant="contained" onClick={save} disabled={busy}>
                    Save
                </Button>
            </DialogActions>
        </Dialog>
    );
}

function EwayBill({ challan, canUpdate, onSaved }) {
    const [value, setValue] = useState(challan.eway_bill_no || "");
    const [busy, setBusy] = useState(false);
    const save = async () => {
        setBusy(true);
        try {
            const c = await svc.saveChallanTransport(challan.id, { eway_bill_no: value });
            toastSuccess("E-way bill number saved");
            onSaved(c.eway_bill_no);
        } catch (err) {
            toastErrorFromApi(err, "Could not save the e-way bill number");
        } finally {
            setBusy(false);
        }
    };
    return (
        <Box sx={{ display: "flex", gap: 1, alignItems: "center" }}>
            <TextField size="small" label="E-way bill number" value={value} onChange={(e) => setValue(e.target.value)} disabled={!canUpdate} placeholder="12 digits, if needed" InputLabelProps={{ shrink: true }} />
            <Button size="small" variant="outlined" onClick={save} disabled={!canUpdate || busy || value.trim() === (challan.eway_bill_no || "")}>
                Save
            </Button>
        </Box>
    );
}

export default function LoadVehiclePage() {
    const { id } = useParams();
    const perm = useModulePermission("delivery_route_planning");
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [stopId, setStopId] = useState(null);
    const [busy, setBusy] = useState(false);
    const [scanText, setScanText] = useState("");
    const [scanResult, setScanResult] = useState(null);
    const [camera, setCamera] = useState(false);
    const [vehicleOpen, setVehicleOpen] = useState(false);
    const [offOpen, setOffOpen] = useState(false);
    const [printing, setPrinting] = useState("");
    const [createOpen, setCreateOpen] = useState(false);
    const [challanDate, setChallanDate] = useState(todayIst);
    const [progress, setProgress] = useState(null); // { done, total, failed: [{ order_number, message }], running }
    const scanRef = useRef(null);
    const scanQueue = useRef(Promise.resolve());

    usePageHeader({
        title: data ? `Load vehicle · ${data.plan.plan_no || `#${data.plan.id}`}` : "Load vehicle",
        backHref: `/delivery-route-planning/${id}`,
        backLabel: "Plan",
    });

    const load = useCallback(async () => {
        try {
            const d = await svc.getLoading(id);
            setData(d);
            setError(null);
            setStopId((cur) => {
                const order = [...d.stops].reverse();
                if (order.some((s) => s.id === cur)) return cur;
                return (order.find((s) => isPending(s) && !s.ready && !s.blocked) || order[0])?.id ?? null;
            });
        } catch (err) {
            setError(getApiErrorMessage(err, "Could not open the loading screen."));
        }
    }, [id]);

    useEffect(() => {
        load();
    }, [load]);

    const stops = useMemo(() => [...(data?.stops || [])].reverse(), [data]); // loading order: last stop first
    const stop = stops.find((s) => s.id === stopId) || null;
    const totals = useMemo(() => vehicleTotals(stops), [stops]);
    const ready = stops.filter((s) => isPending(s) && s.ready);
    const waiting = stops.filter((s) => isPending(s) && !s.ready);
    const made = stops.filter((s) => !isPending(s));
    const canEdit = Boolean(perm.can_update) && data?.plan.status === "confirmed";
    const needsScan = Boolean(stop && isPending(stop) && !stop.blocked && stop.items.some((i) => i.serialized && i.load_qty > 0));

    const putStop = (next) => setData((d) => ({ ...d, stops: d.stops.map((s) => (s.id === next.id ? next : s)) }));

    const selectStop = (sid) => {
        setStopId(sid);
        setScanResult(null);
    };

    useEffect(() => {
        if (needsScan && canEdit) scanRef.current?.focus();
    }, [stopId, needsScan, canEdit]);

    // A hand scanner can be faster than the answer: scans wait in line and none is lost.
    const scan = (text) => {
        const serials = String(text || "").split(/[\n,;\t]+/).map((s) => s.trim()).filter(Boolean);
        if (!serials.length || !stop) return;
        const target = stop.id;
        scanQueue.current = scanQueue.current.then(async () => {
            try {
                const r = await svc.scanSerials(id, target, serials);
                putStop(r.stop);
                setScanResult({ order: r.stop.order_number, added: r.added, refused: r.refused });
                if (r.stop.ready && !r.refused.length) {
                    const next = stops.find((s) => s.id !== target && isPending(s) && !s.ready && !s.blocked);
                    if (next) {
                        toastSuccess(`${r.stop.order_number} is fully scanned. Next: ${next.order_number}`);
                        setStopId(next.id);
                    } else toastSuccess("All orders are scanned");
                }
            } catch (err) {
                setScanResult({ order: null, added: [], refused: [{ serial: serials[0], message: getApiErrorMessage(err, "Could not save the scan") }] });
            }
        });
    };

    const submitScan = () => {
        scan(scanText);
        setScanText("");
    };

    const removeSerial = async (x) => {
        try {
            putStop(await svc.removeScan(id, stop.id, x.id));
        } catch (err) {
            toastErrorFromApi(err, "Could not remove the serial");
        }
    };

    const saveQty = async (item, value) => {
        try {
            putStop(await svc.saveLoadQuantity(id, stop.id, item.product_id, value));
            return true;
        } catch (err) {
            toastErrorFromApi(err, "Could not save the quantity");
            return false;
        }
    };

    const takeOff = async () => {
        setBusy(true);
        try {
            await svc.removeStop(id, stop.id);
            toastSuccess(`${stop.order_number} taken off the plan; it can be planned again`);
            setOffOpen(false);
            setData((d) => ({ ...d, stops: d.stops.filter((s) => s.id !== stop.id) }));
            setStopId(stops.find((s) => s.id !== stop.id)?.id ?? null);
        } catch (err) {
            toastErrorFromApi(err, "Could not take the order off");
        } finally {
            setBusy(false);
        }
    };

    const createChallans = async () => {
        const list = [...ready];
        const failed = [];
        setProgress({ done: 0, total: list.length, failed, running: true });
        let done = 0;
        for (const s of list) {
            try {
                const r = await svc.createStopChallan(id, s.id, { challan_date: challanDate });
                putStop(r.stop);
                done += 1;
            } catch (err) {
                failed.push({ order_number: s.order_number, message: getApiErrorMessage(err, "Challan not made") });
                // Not allowed for this user: the other orders would fail in the same way.
                if (err?.response?.status === 403) {
                    setProgress({ done, total: list.length, failed: [...failed], running: false });
                    return;
                }
            }
            setProgress({ done, total: list.length, failed: [...failed], running: true });
        }
        setProgress({ done, total: list.length, failed: [...failed], running: false });
        // The last challan is saved a moment after its answer.
        setTimeout(load, 400);
    };

    const print = async (what) => {
        setPrinting(what);
        try {
            const { blob, filename } = await svc.downloadPlanPdf(id, what);
            downloadBlob(blob, filename);
        } catch {
            toastError("Could not make the PDF");
        } finally {
            setPrinting("");
        }
    };

    if (error || !data)
        return (
            <ProtectedRoute>
                {error ? (
                    <Alert severity="error">{error}</Alert>
                ) : (
                    <Box sx={{ py: 8, display: "grid", placeItems: "center" }}>
                        <CircularProgress />
                    </Box>
                )}
            </ProtectedRoute>
        );

    const { plan } = data;
    const short = totals.filter((t) => t.short > 0);
    const overCapacity = plan.capacity_panels && plan.total_panels > plan.capacity_panels;
    const loadNo = (s) => stops.findIndex((x) => x.id === s.id) + 1;

    return (
        <ProtectedRoute>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, p: 0.5 }}>
                <Paper variant="outlined" sx={{ p: 1.5 }}>
                    <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                        <Box sx={{ mr: 1 }}>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                {fmtDate(plan.plan_date)} · {plan.warehouse_name}
                            </Typography>
                            <Typography variant="body2" color="text.secondary">
                                {[plan.vehicle_no || "No vehicle set", plan.driver_name, plan.driver_mobile, plan.transporter_name].filter(Boolean).join(" · ")}
                                {canEdit && (
                                    <Tooltip title="Change vehicle or driver">
                                        <IconButton size="small" onClick={() => setVehicleOpen(true)} aria-label="Change vehicle or driver">
                                            <EditIcon sx={{ fontSize: 16 }} />
                                        </IconButton>
                                    </Tooltip>
                                )}
                            </Typography>
                        </Box>
                        <Box sx={{ flex: 1 }} />
                        <IconButton size="small" onClick={load} aria-label="Refresh">
                            <RefreshIcon fontSize="small" />
                        </IconButton>
                        <Button size="small" startIcon={printing === "loading-sheet" ? <CircularProgress size={14} /> : <PrintIcon />} onClick={() => print("loading-sheet")} disabled={Boolean(printing)}>
                            Loading sheet
                        </Button>
                        {made.length > 0 && (
                            <Button size="small" startIcon={printing === "all" ? <CircularProgress size={14} /> : <PrintIcon />} onClick={() => print("all")} disabled={Boolean(printing)}>
                                Loading sheet + all challans
                            </Button>
                        )}
                        {canEdit && stops.some(isPending) && (
                            <Button
                                variant="contained"
                                disabled={!ready.length}
                                onClick={() => {
                                    setProgress(null);
                                    setCreateOpen(true);
                                }}
                            >
                                Create all challans ({ready.length})
                            </Button>
                        )}
                    </Box>
                    <Box sx={{ mt: 1, display: "flex", alignItems: "center", gap: 1.5 }}>
                        <LinearProgress variant="determinate" value={stops.length ? (made.length / stops.length) * 100 : 0} sx={{ flex: 1, height: 8, borderRadius: 4 }} />
                        <Typography variant="body2" sx={{ whiteSpace: "nowrap" }}>
                            <b>{made.length}</b> of {stops.length} challans made
                        </Typography>
                    </Box>
                </Paper>

                {overCapacity && (
                    <Alert severity="warning" sx={{ py: 0 }}>
                        {plan.total_panels} panels are planned, but this vehicle takes {plan.capacity_panels}.
                    </Alert>
                )}
                {short.length > 0 && (
                    <Alert severity="error" sx={{ py: 0 }}>
                        Not enough stock: {short.map((t) => `${t.product_name} (short by ${t.short})`).join(", ")}. Lower the quantity or take an order off.
                    </Alert>
                )}

                <Box sx={{ display: "grid", gap: 1.5, alignItems: "start", gridTemplateColumns: { xs: "1fr", md: "320px minmax(0, 1fr)" } }}>
                    <Paper variant="outlined" sx={{ overflow: "hidden" }}>
                        <Typography variant="subtitle2" sx={{ p: 1.25, borderBottom: "1px solid", borderColor: "divider" }}>
                            Loading order (last stop first)
                        </Typography>
                        <Box sx={{ maxHeight: { xs: 260, md: 620 }, overflowY: "auto" }}>
                            {stops.map((s) => (
                                <Box
                                    key={s.id}
                                    component="button"
                                    type="button"
                                    onClick={() => selectStop(s.id)}
                                    sx={{
                                        display: "block",
                                        width: "100%",
                                        textAlign: "left",
                                        font: "inherit",
                                        color: "inherit",
                                        border: 0,
                                        borderBottom: "1px solid",
                                        borderColor: "divider",
                                        borderLeft: "4px solid",
                                        borderLeftColor: s.id === stopId ? "primary.main" : "transparent",
                                        bgcolor: s.id === stopId ? "action.selected" : "transparent",
                                        px: 1.25,
                                        py: 1,
                                        cursor: "pointer",
                                    }}
                                >
                                    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, alignItems: "center" }}>
                                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                            {loadNo(s)}. {s.order_number}
                                        </Typography>
                                        <Chip size="small" {...stopChip(s)} sx={{ height: 20 }} />
                                    </Box>
                                    <Typography variant="body2" noWrap>
                                        {s.customer_name}
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        Stop {s.sequence} · arrives {s.arrival_time || "—"}
                                    </Typography>
                                </Box>
                            ))}
                        </Box>
                    </Paper>

                    <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, minWidth: 0 }}>
                        {stop && (
                            <Paper variant="outlined" sx={{ p: 1.5 }}>
                                <Box sx={{ display: "flex", gap: 1, alignItems: "flex-start", flexWrap: "wrap", mb: 1 }}>
                                    <Box sx={{ flex: 1, minWidth: 200 }}>
                                        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                                            {stop.order_number} · {stop.customer_name}
                                        </Typography>
                                        <Typography variant="caption" color="text.secondary">
                                            {[stop.mobile_number, stop.address].filter(Boolean).join(" · ")}
                                        </Typography>
                                    </Box>
                                    {isPending(stop) && canEdit && stops.length > 1 && (
                                        <Button size="small" color="error" onClick={() => setOffOpen(true)}>
                                            Take off the plan
                                        </Button>
                                    )}
                                    {stop.challan && (
                                        <Button size="small" startIcon={<PrintIcon />} onClick={() => printChallanById(stop.challan.id)}>
                                            Print challan
                                        </Button>
                                    )}
                                </Box>

                                {stop.challan && (
                                    <Box sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap", mb: 1.5 }}>
                                        <Typography variant="body2">
                                            Challan <Link href={`/delivery-challans?id=${stop.challan.id}`}>{stop.challan.challan_no}</Link> · {fmtDate(stop.challan.challan_date)}
                                        </Typography>
                                        <EwayBill
                                            key={stop.challan.id}
                                            challan={stop.challan}
                                            canUpdate={Boolean(perm.can_update)}
                                            onSaved={(no) => putStop({ ...stop, challan: { ...stop.challan, eway_bill_no: no } })}
                                        />
                                    </Box>
                                )}
                                {stop.blocked && (
                                    <Alert severity="error" sx={{ mb: 1 }}>
                                        {stop.blocked}
                                    </Alert>
                                )}

                                {needsScan && canEdit && (
                                    <Box sx={{ mb: 1.5 }}>
                                        <Box sx={{ display: "flex", gap: 1 }}>
                                            <TextField
                                                fullWidth
                                                size="small"
                                                inputRef={scanRef}
                                                label="Scan serial number"
                                                placeholder="Scan, or type and press Enter"
                                                value={scanText}
                                                onChange={(e) => setScanText(e.target.value)}
                                                onPaste={(e) => {
                                                    const text = e.clipboardData.getData("text");
                                                    if (/[\n\t,;]/.test(text.trim())) {
                                                        e.preventDefault();
                                                        scan(text);
                                                    }
                                                }}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter") {
                                                        e.preventDefault();
                                                        submitScan();
                                                    }
                                                }}
                                                inputProps={{ autoComplete: "off" }}
                                            />
                                            <Button variant="outlined" onClick={() => setCamera(true)} startIcon={<QrCodeScannerIcon />}>
                                                Camera
                                            </Button>
                                        </Box>
                                        {scanResult && (
                                            <Box sx={{ mt: 1 }} role="status">
                                                {scanResult.added.length > 0 && (
                                                    <Alert severity="success" sx={{ py: 0 }}>
                                                        {scanResult.added.length === 1
                                                            ? `${scanResult.added[0].serial} · ${scanResult.added[0].product_name} · ${scanResult.order}`
                                                            : `${scanResult.added.length} serials added to ${scanResult.order}`}
                                                    </Alert>
                                                )}
                                                {scanResult.refused.length > 0 && (
                                                    <Alert severity="error" sx={{ py: 0, mt: 0.5, maxHeight: 160, overflowY: "auto" }}>
                                                        {scanResult.refused.map((x) => (
                                                            <div key={x.serial}>
                                                                <b>{x.serial}</b>: {x.message}
                                                            </div>
                                                        ))}
                                                    </Alert>
                                                )}
                                            </Box>
                                        )}
                                    </Box>
                                )}

                                <Box sx={{ overflowX: "auto" }}>
                                    <Table size="small">
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Item</TableCell>
                                                {isPending(stop) && <TableCell align="right">Left to deliver</TableCell>}
                                                <TableCell align="right">{isPending(stop) ? "Load now" : "Quantity"}</TableCell>
                                                {isPending(stop) && <TableCell align="right">In stock</TableCell>}
                                                <TableCell align="right">Serials</TableCell>
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {stop.items.map((i) => (
                                                <TableRow key={i.product_id} sx={{ verticalAlign: "top" }}>
                                                    <TableCell>
                                                        <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                                            {i.product_name}
                                                        </Typography>
                                                        <Typography variant="caption" color="text.secondary" component="div">
                                                            {[i.product_type, i.unit].filter(Boolean).join(" · ")}
                                                        </Typography>
                                                        {i.serials.length > 0 && (
                                                            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mt: 0.5 }}>
                                                                {i.serials.map((x) => (
                                                                    <Tooltip key={x.serial} title={x.ok ? "" : "No longer available in stock. Remove it and scan another one."}>
                                                                        <Chip
                                                                            size="small"
                                                                            label={x.serial}
                                                                            color={x.ok ? "default" : "error"}
                                                                            onDelete={isPending(stop) && canEdit ? () => removeSerial(x) : undefined}
                                                                            sx={{ height: 20, fontFamily: "monospace", fontSize: 11 }}
                                                                        />
                                                                    </Tooltip>
                                                                ))}
                                                            </Box>
                                                        )}
                                                    </TableCell>
                                                    {isPending(stop) && <TableCell align="right">{i.pending_qty}</TableCell>}
                                                    <TableCell align="right">
                                                        {isPending(stop) ? <QtyField item={i} disabled={!canEdit || Boolean(stop.blocked)} onSave={saveQty} /> : i.load_qty}
                                                    </TableCell>
                                                    {isPending(stop) && (
                                                        <TableCell align="right" sx={{ color: i.on_hand < i.load_qty ? "error.main" : undefined }}>
                                                            {i.on_hand}
                                                        </TableCell>
                                                    )}
                                                    <TableCell align="right" sx={{ color: i.serialized && i.serials.length === i.load_qty ? "success.main" : undefined, fontWeight: i.serialized ? 600 : 400 }}>
                                                        {i.serialized ? `${i.serials.length} / ${i.load_qty}` : "—"}
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </Box>
                            </Paper>
                        )}

                        {totals.length > 0 && (
                            <Paper variant="outlined" sx={{ p: 1.5, overflowX: "auto" }}>
                                <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                                    Still to load for the whole vehicle
                                </Typography>
                                <Table size="small">
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Item</TableCell>
                                            <TableCell align="right">Quantity</TableCell>
                                            <TableCell align="right">In stock</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {totals.map((t) => (
                                            <TableRow key={t.product_id}>
                                                <TableCell>{t.product_name}</TableCell>
                                                <TableCell align="right">
                                                    {t.qty} {t.unit || ""}
                                                </TableCell>
                                                <TableCell align="right" sx={{ color: t.short ? "error.main" : undefined }}>
                                                    {t.on_hand}
                                                    {t.short ? ` (short by ${t.short})` : ""}
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </Paper>
                        )}
                    </Box>
                </Box>

                {camera && <BarcodeScanner open onScan={scan} onClose={() => setCamera(false)} hint={stop ? `Scanning for ${stop.order_number}` : ""} />}
                {vehicleOpen && (
                    <VehicleDialog
                        plan={plan}
                        onClose={() => setVehicleOpen(false)}
                        onSaved={() => {
                            setVehicleOpen(false);
                            setTimeout(load, 300);
                        }}
                    />
                )}

                <Dialog open={offOpen} onClose={() => !busy && setOffOpen(false)} maxWidth="xs" fullWidth>
                    <DialogTitle>Take {stop?.order_number} off the plan?</DialogTitle>
                    <DialogContent dividers>
                        <Typography variant="body2">The order goes back to the list of orders waiting for delivery. Its scanned serials are cleared.</Typography>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setOffOpen(false)} disabled={busy}>
                            Keep it
                        </Button>
                        <Button color="error" variant="contained" onClick={takeOff} disabled={busy}>
                            Take off
                        </Button>
                    </DialogActions>
                </Dialog>

                <Dialog open={createOpen} onClose={() => !progress?.running && setCreateOpen(false)} maxWidth="sm" fullWidth>
                    <DialogTitle>Create challans</DialogTitle>
                    <DialogContent dividers>
                        {!progress ? (
                            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                                <Typography variant="body2">
                                    One challan is made for each of the <b>{ready.length}</b> ready orders. Stock goes down at once.
                                </Typography>
                                <TextField size="small" type="date" label="Challan date" value={challanDate} onChange={(e) => setChallanDate(e.target.value)} InputLabelProps={{ shrink: true }} sx={{ maxWidth: 200 }} />
                                {waiting.length > 0 && (
                                    <Alert severity="warning">
                                        Not ready, left for later: {waiting.map((s) => s.order_number).join(", ")}
                                    </Alert>
                                )}
                            </Box>
                        ) : (
                            <Box>
                                <LinearProgress variant="determinate" value={((progress.done + progress.failed.length) / Math.max(1, progress.total)) * 100} sx={{ height: 8, borderRadius: 4, mb: 1 }} />
                                <Typography variant="body2" role="status">
                                    {progress.done} of {progress.total} challans made{progress.running ? " …" : "."}
                                </Typography>
                                {progress.failed.length > 0 && (
                                    <Alert severity="error" sx={{ mt: 1 }}>
                                        {progress.failed.map((f) => (
                                            <div key={f.order_number}>
                                                <b>{f.order_number}</b>: {f.message}
                                            </div>
                                        ))}
                                    </Alert>
                                )}
                            </Box>
                        )}
                    </DialogContent>
                    <DialogActions>
                        {progress && !progress.running && progress.done > 0 && (
                            <Button startIcon={printing === "all" ? <CircularProgress size={14} /> : <PrintIcon />} onClick={() => print("all")} disabled={Boolean(printing)}>
                                Print all
                            </Button>
                        )}
                        <Button onClick={() => setCreateOpen(false)} disabled={progress?.running}>
                            Close
                        </Button>
                        {!progress && (
                            <Button variant="contained" onClick={createChallans} disabled={!ready.length || !challanDate}>
                                Create {ready.length} challans
                            </Button>
                        )}
                    </DialogActions>
                </Dialog>
            </Box>
        </ProtectedRoute>
    );
}
