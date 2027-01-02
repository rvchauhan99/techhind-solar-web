"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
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
    Paper,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import CheckIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import { usePageHeader } from "@/components/layout/nav/NavContext";
import useModulePermission from "@/hooks/useModulePermission";
import * as svc from "@/services/deliveryRoutePlanningService";
import { toastErrorFromApi, toastSuccess } from "@/utils/toast";
import {
    PRIORITY_CHIP,
    PRIORITY_TEXT,
    STATUS_CHIP,
    STATUS_TEXT,
    UNASSIGNED_REASON,
    accuracyChip,
    fmtDate,
    fmtDuration,
    fmtKm,
} from "../components/routeFormat";

const RouteMap = dynamic(() => import("@/components/delivery/RouteMap"), { ssr: false });

function Info({ label, children }) {
    return (
        <Box>
            <Typography variant="caption" color="text.secondary">
                {label}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {children || "—"}
            </Typography>
        </Box>
    );
}

export default function DeliveryPlanPage() {
    const { id } = useParams();
    const router = useRouter();
    const perm = useModulePermission("delivery_route_planning");
    const [plan, setPlan] = useState(null);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);
    const [cancelOpen, setCancelOpen] = useState(false);
    const [reason, setReason] = useState("");

    usePageHeader({
        title: plan ? `Delivery plan ${plan.plan_no || `#${plan.id}`}` : "Delivery plan",
        backHref: "/delivery-route-planning?tab=plans",
        backLabel: "Plans",
    });

    const load = useCallback(async () => {
        try {
            setPlan(await svc.getPlan(id));
        } catch (err) {
            setError(err?.response?.data?.message || "Could not load the plan.");
        }
    }, [id]);

    useEffect(() => {
        load();
    }, [load]);

    const confirm = async () => {
        setBusy(true);
        try {
            setPlan(await svc.confirmPlan(id));
            toastSuccess("Plan confirmed");
        } catch (err) {
            toastErrorFromApi(err, "Could not confirm the plan");
        } finally {
            setBusy(false);
        }
    };

    const cancel = async () => {
        setBusy(true);
        try {
            setPlan(await svc.cancelPlan(id, reason || null));
            toastSuccess("Plan cancelled; its orders are free to plan again");
            setCancelOpen(false);
        } catch (err) {
            toastErrorFromApi(err, "Could not cancel the plan");
        } finally {
            setBusy(false);
        }
    };

    const end = plan?.settings?.end || null;
    const endType = plan?.settings?.end_type || "open";
    const mapsLinks = useMemo(() => {
        if (!plan?.warehouse?.lat || !plan.stops?.length) return [];
        return svc.googleMapsRouteLinks(
            plan.warehouse,
            plan.stops.filter((s) => s.status !== "removed").map((s) => s.location),
            endType !== "open" && end ? end : null
        );
    }, [plan, end, endType]);

    const points = useMemo(
        () =>
            (plan?.stops || [])
                .filter((s) => s.location && s.status !== "removed")
                .map((s) => ({
                    id: s.order_id,
                    lat: s.location.lat,
                    lng: s.location.lng,
                    title: `#${s.sequence} · ${s.order_number} · ${s.customer_name || ""}`,
                    subtitle: `${s.panels} panels · arrives ${s.arrival_time}`,
                    seq: s.sequence,
                    accuracy: s.location.accuracy,
                    priority: s.priority,
                })),
        [plan]
    );

    if (error)
        return (
            <ProtectedRoute>
                <Alert severity="error">{error}</Alert>
            </ProtectedRoute>
        );
    if (!plan)
        return (
            <ProtectedRoute>
                <Box sx={{ py: 8, display: "grid", placeItems: "center" }}>
                    <CircularProgress />
                </Box>
            </ProtectedRoute>
        );

    const madeCount = plan.stops.filter((st) => st.status === "loaded").length;
    const totals = plan.summary?.totals || {};
    const warnings = plan.summary?.warnings || [];
    const unassigned = plan.summary?.unassigned || [];
    const s = plan.settings || {};

    return (
        <ProtectedRoute>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, p: 0.5 }}>
                <Paper variant="outlined" sx={{ p: 1.5 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", mb: 1.25 }}>
                        <Typography variant="h6" sx={{ fontWeight: 700 }}>
                            {plan.plan_no || `Plan #${plan.id}`}
                        </Typography>
                        <Chip label={STATUS_TEXT[plan.status] || plan.status} color={STATUS_CHIP[plan.status] || "default"} size="small" />
                        <Box sx={{ flex: 1 }} />
                        {mapsLinks.map((l, i) => (
                            <Button key={l.url} size="small" href={l.url} target="_blank" rel="noopener noreferrer" endIcon={<OpenInNewIcon fontSize="small" />}>
                                {mapsLinks.length > 1 ? `Google Maps part ${i + 1}` : "Open in Google Maps"}
                            </Button>
                        ))}
                        {plan.status === "draft" && perm.can_update && (
                            <Button size="small" variant="outlined" startIcon={<EditIcon />} onClick={() => router.push(`/delivery-route-planning?plan=${plan.id}`)}>
                                Change
                            </Button>
                        )}
                        {plan.status === "draft" && perm.can_update && (
                            <Button size="small" variant="contained" startIcon={<CheckIcon />} onClick={confirm} disabled={busy}>
                                Confirm plan
                            </Button>
                        )}
                        {plan.status === "confirmed" && (
                            <Button size="small" variant="contained" startIcon={<LocalShippingIcon />} onClick={() => router.push(`/delivery-route-planning/${plan.id}/loading`)}>
                                Load vehicle and make challans
                            </Button>
                        )}
                        {["draft", "confirmed"].includes(plan.status) && !madeCount && perm.can_delete && (
                            <Button size="small" color="error" startIcon={<CancelIcon />} onClick={() => setCancelOpen(true)} disabled={busy}>
                                Cancel plan
                            </Button>
                        )}
                    </Box>
                    <Box sx={{ display: "grid", gap: 1.25, gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)", xl: "repeat(8, 1fr)" } }}>
                        <Info label="Delivery date">{fmtDate(plan.plan_date)}</Info>
                        <Info label="From warehouse">{plan.warehouse?.name}</Info>
                        <Info label="Vehicle">{plan.vehicle_no}</Info>
                        <Info label="Driver">{[plan.driver_name, plan.driver_mobile].filter(Boolean).join(" · ")}</Info>
                        <Info label="Stops · panels">
                            {plan.stop_count} · {plan.total_panels}
                            {plan.capacity_panels ? ` / ${plan.capacity_panels}` : ""}
                        </Info>
                        <Info label="Distance">{fmtKm(plan.total_distance_km)}</Info>
                        <Info label="Leaves → finishes">{totals.start_time ? `${totals.start_time} → ${totals.finish_time}` : "—"}</Info>
                        <Info label="Driving · unloading">{totals.drive_min != null ? `${fmtDuration(totals.drive_min)} · ${fmtDuration(totals.service_min)}` : "—"}</Info>
                    </Box>
                    <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>
                        {s.service_min != null ? `Unloading ${s.service_min} min per stop · ` : ""}
                        {endType === "warehouse" ? "Returns to the warehouse" : endType === "custom" ? `Ends at ${end?.label || "a set point"}` : "Ends at the last delivery"}
                        {plan.created_by_name ? ` · Planned by ${plan.created_by_name}` : ""}
                        {plan.confirmed_by_name ? ` · Confirmed by ${plan.confirmed_by_name}` : ""}
                        {plan.status === "cancelled" && plan.cancel_reason ? ` · Cancelled: ${plan.cancel_reason}` : ""}
                    </Typography>
                    {plan.remarks && (
                        <Typography variant="body2" sx={{ mt: 0.5 }}>
                            {plan.remarks}
                        </Typography>
                    )}
                </Paper>

                {warnings.map((w) => (
                    <Alert key={w.code} severity={["capacity", "day_end", "after_day_end", "straight_line", "over_capacity"].includes(w.code) ? "warning" : "info"} sx={{ py: 0 }}>
                        {w.message}
                    </Alert>
                ))}

                <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "1fr", xl: "minmax(0, 1fr) minmax(0, 1fr)" } }}>
                    <Paper variant="outlined" sx={{ p: 1.25 }}>
                        <RouteMap
                            warehouse={plan.warehouse ? { lat: plan.warehouse.lat, lng: plan.warehouse.lng, name: plan.warehouse.name } : null}
                            end={endType === "custom" ? end : null}
                            points={points}
                            geometry={plan.geometry}
                            height={520}
                        />
                    </Paper>
                    <Paper variant="outlined" sx={{ p: 1.25, overflowX: "auto" }}>
                        <Typography variant="subtitle2" sx={{ mb: 0.5 }}>
                            Stops in delivery order (load the vehicle in reverse: last stop first)
                        </Typography>
                        <Table size="small" sx={{ "& td, & th": { whiteSpace: "nowrap" }, "& td:nth-of-type(2)": { whiteSpace: "normal" } }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell>#</TableCell>
                                    <TableCell>Order / customer</TableCell>
                                    <TableCell align="right">Panels</TableCell>
                                    <TableCell align="right">Drive</TableCell>
                                    <TableCell>Arrives</TableCell>
                                    <TableCell>Location</TableCell>
                                    {plan.status !== "draft" && <TableCell>Challan</TableCell>}
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {plan.stops.map((st) => (
                                    <TableRow key={st.id} hover sx={st.status === "removed" ? { opacity: 0.5 } : undefined}>
                                        <TableCell sx={{ fontWeight: 700 }}>{st.sequence}</TableCell>
                                        <TableCell>
                                            <Box sx={{ display: "flex", gap: 0.75, alignItems: "center" }}>
                                                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                                                    {st.order_number}
                                                </Typography>
                                                <Chip size="small" label={PRIORITY_TEXT[st.priority]} color={PRIORITY_CHIP[st.priority]} variant={st.priority === "low" ? "outlined" : "filled"} sx={{ height: 18 }} />
                                            </Box>
                                            <Typography variant="caption" color="text.secondary" component="div">
                                                {st.customer_name}
                                                {st.mobile_number ? ` · ${st.mobile_number}` : ""}
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary" component="div" sx={{ maxWidth: 320 }} noWrap title={st.address}>
                                                {st.address}
                                            </Typography>
                                        </TableCell>
                                        <TableCell align="right">{st.panels}</TableCell>
                                        <TableCell align="right">
                                            <Typography variant="body2">{st.status === "removed" ? "—" : fmtKm(st.leg_km)}</Typography>
                                            <Typography variant="caption" color="text.secondary">
                                                {st.status === "removed" ? "" : fmtDuration(st.leg_min)}
                                            </Typography>
                                        </TableCell>
                                        <TableCell sx={{ fontWeight: 600 }}>{st.status === "removed" ? "—" : st.arrival_time}</TableCell>
                                        <TableCell>
                                            <Chip size="small" {...accuracyChip(st.location)} sx={{ height: 20 }} />
                                        </TableCell>
                                        {plan.status !== "draft" && (
                                            <TableCell>
                                                {st.status === "removed" ? (
                                                    "Taken off"
                                                ) : st.challan_no ? (
                                                    <Link href={`/delivery-challans?id=${st.challan_id}`}>{st.challan_no}</Link>
                                                ) : (
                                                    "—"
                                                )}
                                            </TableCell>
                                        )}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                        {unassigned.length > 0 && (
                            <Box sx={{ mt: 1.5 }}>
                                <Typography variant="subtitle2">Left out when planned ({unassigned.length})</Typography>
                                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mt: 0.5 }}>
                                    {unassigned.map((u) => (
                                        <Chip key={u.order_id} size="small" variant="outlined" label={`${u.order_number} · ${UNASSIGNED_REASON[u.reason] || u.reason}`} />
                                    ))}
                                </Box>
                            </Box>
                        )}
                    </Paper>
                </Box>

                <Dialog open={cancelOpen} onClose={() => !busy && setCancelOpen(false)} maxWidth="xs" fullWidth>
                    <DialogTitle>Cancel plan {plan.plan_no}</DialogTitle>
                    <DialogContent dividers>
                        <Typography variant="body2" sx={{ mb: 1.5 }}>
                            Its orders go back to the list of orders waiting for delivery.
                        </Typography>
                        <TextField size="small" fullWidth label="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setCancelOpen(false)} disabled={busy}>
                            Keep plan
                        </Button>
                        <Button color="error" variant="contained" onClick={cancel} disabled={busy}>
                            Cancel plan
                        </Button>
                    </DialogActions>
                </Dialog>
            </Box>
        </ProtectedRoute>
    );
}
