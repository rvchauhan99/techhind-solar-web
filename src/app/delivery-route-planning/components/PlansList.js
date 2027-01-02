"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
    Box,
    Chip,
    CircularProgress,
    MenuItem,
    Pagination,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    Typography,
} from "@mui/material";
import * as svc from "@/services/deliveryRoutePlanningService";
import { toastErrorFromApi } from "@/utils/toast";
import { STATUS_CHIP, STATUS_TEXT, fmtDate, fmtDuration, fmtKm } from "./routeFormat";

export default function PlansList() {
    const router = useRouter();
    const [filters, setFilters] = useState({ status: "", q: "", date_from: "", date_to: "" });
    const [page, setPage] = useState(1);
    const [data, setData] = useState({ data: [], meta: { pages: 0, total: 0 } });
    const [loading, setLoading] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            const params = { page, limit: 20 };
            Object.entries(filters).forEach(([k, v]) => {
                if (v) params[k] = v;
            });
            setData(await svc.listPlans(params));
        } catch (err) {
            toastErrorFromApi(err, "Could not load plans");
        } finally {
            setLoading(false);
        }
    }, [filters, page]);

    useEffect(() => {
        load();
    }, [load]);

    const setF = (k) => (e) => {
        setPage(1);
        setFilters((f) => ({ ...f, [k]: e.target.value }));
    };

    return (
        <Paper variant="outlined" sx={{ p: 1.5, display: "flex", flexDirection: "column", gap: 1.25 }}>
            <Box sx={{ display: "flex", gap: 1.25, flexWrap: "wrap", alignItems: "center" }}>
                <TextField size="small" label="Plan no, vehicle or driver" value={filters.q} onChange={setF("q")} sx={{ minWidth: 240 }} />
                <TextField select size="small" label="Status" value={filters.status} onChange={setF("status")} sx={{ minWidth: 160 }}>
                    <MenuItem value="">All</MenuItem>
                    {Object.entries(STATUS_TEXT).map(([k, v]) => (
                        <MenuItem key={k} value={k}>
                            {v}
                        </MenuItem>
                    ))}
                </TextField>
                <TextField size="small" type="date" label="From" value={filters.date_from} onChange={setF("date_from")} InputLabelProps={{ shrink: true }} />
                <TextField size="small" type="date" label="To" value={filters.date_to} onChange={setF("date_to")} InputLabelProps={{ shrink: true }} />
                {loading && <CircularProgress size={18} />}
            </Box>
            <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Plan</TableCell>
                            <TableCell>Date</TableCell>
                            <TableCell>Status</TableCell>
                            <TableCell>Warehouse</TableCell>
                            <TableCell>Vehicle / driver</TableCell>
                            <TableCell align="right">Stops</TableCell>
                            <TableCell align="right">Challans</TableCell>
                            <TableCell align="right">Panels</TableCell>
                            <TableCell align="right">Distance</TableCell>
                            <TableCell align="right">Time</TableCell>
                            <TableCell>Finishes</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {!loading && !data.data.length && (
                            <TableRow>
                                <TableCell colSpan={11}>
                                    <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                                        No delivery plans yet. Use “Plan route” to make one.
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        )}
                        {data.data.map((p) => (
                            <TableRow key={p.id} hover sx={{ cursor: "pointer" }} onClick={() => router.push(`/delivery-route-planning/${p.id}`)}>
                                <TableCell sx={{ fontWeight: 600 }}>{p.plan_no || `#${p.id}`}</TableCell>
                                <TableCell>{fmtDate(p.plan_date)}</TableCell>
                                <TableCell>
                                    <Chip size="small" label={STATUS_TEXT[p.status] || p.status} color={STATUS_CHIP[p.status] || "default"} />
                                </TableCell>
                                <TableCell>{p.warehouse_name}</TableCell>
                                <TableCell>
                                    <Typography variant="body2">{p.vehicle_no || "—"}</Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        {p.driver_name || ""}
                                    </Typography>
                                </TableCell>
                                <TableCell align="right">{p.stop_count}</TableCell>
                                <TableCell align="right">{["draft", "cancelled"].includes(p.status) ? "—" : `${p.challan_count ?? 0} / ${p.stop_count}`}</TableCell>
                                <TableCell align="right">
                                    {p.total_panels}
                                    {p.capacity_panels ? ` / ${p.capacity_panels}` : ""}
                                </TableCell>
                                <TableCell align="right">{fmtKm(p.total_distance_km)}</TableCell>
                                <TableCell align="right">{fmtDuration(p.total_duration_min)}</TableCell>
                                <TableCell>{p.finish_time || "—"}</TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Box>
            {data.meta.pages > 1 && (
                <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                    <Pagination size="small" page={page} count={data.meta.pages} onChange={(_, v) => setPage(v)} />
                </Box>
            )}
        </Paper>
    );
}
