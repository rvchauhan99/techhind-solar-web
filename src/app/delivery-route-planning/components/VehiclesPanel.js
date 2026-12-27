"use client";

import { useCallback, useEffect, useState } from "react";
import {
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControlLabel,
    IconButton,
    MenuItem,
    Paper,
    Switch,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableRow,
    TextField,
    Tooltip,
    Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/DeleteOutline";
import * as svc from "@/services/deliveryRoutePlanningService";
import { toastErrorFromApi, toastSuccess } from "@/utils/toast";

const EMPTY = {
    vehicle_no: "",
    vehicle_type: "",
    ownership: "hired",
    transporter_name: "",
    driver_name: "",
    driver_mobile: "",
    capacity_panels: "",
    remarks: "",
    is_active: true,
};

const TYPES = ["Tempo", "Pickup", "Mini truck", "Truck (407)", "Truck (709)", "Truck (1109)", "Trailer", "Tractor trolley"];

export default function VehiclesPanel({ perm = {} }) {
    const [rows, setRows] = useState([]);
    const [loading, setLoading] = useState(false);
    const [form, setForm] = useState(null);
    const [saving, setSaving] = useState(false);
    const [showInactive, setShowInactive] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        try {
            setRows(await svc.listVehicles({ include_inactive: showInactive }));
        } catch (err) {
            toastErrorFromApi(err, "Could not load vehicles");
        } finally {
            setLoading(false);
        }
    }, [showInactive]);

    useEffect(() => {
        load();
    }, [load]);

    const save = async () => {
        setSaving(true);
        try {
            const body = { ...form, capacity_panels: form.capacity_panels === "" ? null : form.capacity_panels };
            if (form.id) await svc.updateVehicle(form.id, body);
            else await svc.createVehicle(body);
            toastSuccess(form.id ? "Vehicle updated" : "Vehicle added");
            setForm(null);
            load();
        } catch (err) {
            toastErrorFromApi(err, "Could not save the vehicle");
        } finally {
            setSaving(false);
        }
    };

    const remove = async (v) => {
        if (!window.confirm(`Remove vehicle ${v.vehicle_no}? Saved plans keep its number.`)) return;
        try {
            await svc.deleteVehicle(v.id);
            toastSuccess("Vehicle removed");
            load();
        } catch (err) {
            toastErrorFromApi(err, "Could not remove the vehicle");
        }
    };

    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

    return (
        <Paper variant="outlined" sx={{ p: 1.5, display: "flex", flexDirection: "column", gap: 1.25 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    Vehicles used for deliveries. Capacity is how many solar panels the vehicle carries in one trip.
                </Typography>
                <FormControlLabel control={<Switch size="small" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />} label="Show inactive" />
                {loading && <CircularProgress size={18} />}
                {perm.can_create && (
                    <Button variant="contained" size="small" startIcon={<AddIcon />} onClick={() => setForm({ ...EMPTY })}>
                        Add vehicle
                    </Button>
                )}
            </Box>
            <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                    <TableHead>
                        <TableRow>
                            <TableCell>Vehicle</TableCell>
                            <TableCell>Type</TableCell>
                            <TableCell>Own / hired</TableCell>
                            <TableCell>Transporter</TableCell>
                            <TableCell>Driver</TableCell>
                            <TableCell align="right">Capacity</TableCell>
                            <TableCell />
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {!loading && !rows.length && (
                            <TableRow>
                                <TableCell colSpan={7}>
                                    <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                                        No vehicles yet. Add the tempos and trucks you deliver with, with how many panels each carries.
                                    </Typography>
                                </TableCell>
                            </TableRow>
                        )}
                        {rows.map((v) => (
                            <TableRow key={v.id} hover>
                                <TableCell sx={{ fontWeight: 600 }}>
                                    {v.vehicle_no} {!v.is_active && <Chip size="small" label="Inactive" sx={{ ml: 0.5, height: 18 }} />}
                                </TableCell>
                                <TableCell>{v.vehicle_type || "—"}</TableCell>
                                <TableCell>{v.ownership === "own" ? "Own" : "Hired"}</TableCell>
                                <TableCell>{v.transporter_name || "—"}</TableCell>
                                <TableCell>
                                    {v.driver_name || "—"}
                                    {v.driver_mobile ? ` · ${v.driver_mobile}` : ""}
                                </TableCell>
                                <TableCell align="right">{v.capacity_panels ? `${v.capacity_panels} panels` : "—"}</TableCell>
                                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                                    {perm.can_update && (
                                        <Tooltip title="Edit">
                                            <IconButton size="small" onClick={() => setForm({ ...EMPTY, ...v, capacity_panels: v.capacity_panels ?? "" })}>
                                                <EditIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                    )}
                                    {perm.can_delete && (
                                        <Tooltip title="Remove">
                                            <IconButton size="small" onClick={() => remove(v)}>
                                                <DeleteIcon fontSize="small" />
                                            </IconButton>
                                        </Tooltip>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Box>

            <Dialog open={Boolean(form)} onClose={() => !saving && setForm(null)} maxWidth="sm" fullWidth>
                <DialogTitle>{form?.id ? `Edit ${form.vehicle_no}` : "Add vehicle"}</DialogTitle>
                {form && (
                    <DialogContent dividers sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "1fr 1fr" }}>
                        <TextField size="small" label="Vehicle number" required value={form.vehicle_no} onChange={set("vehicle_no")} placeholder="GJ01AB1234" />
                        <TextField select size="small" label="Type" value={form.vehicle_type || ""} onChange={set("vehicle_type")}>
                            <MenuItem value="">—</MenuItem>
                            {TYPES.map((t) => (
                                <MenuItem key={t} value={t}>
                                    {t}
                                </MenuItem>
                            ))}
                        </TextField>
                        <TextField size="small" type="number" label="Capacity (panels)" value={form.capacity_panels} onChange={set("capacity_panels")} helperText="Panels it carries in one trip" />
                        <TextField select size="small" label="Own or hired" value={form.ownership} onChange={set("ownership")}>
                            <MenuItem value="own">Own</MenuItem>
                            <MenuItem value="hired">Hired</MenuItem>
                        </TextField>
                        <TextField size="small" label="Transporter" value={form.transporter_name || ""} onChange={set("transporter_name")} sx={{ gridColumn: "1 / -1" }} />
                        <TextField size="small" label="Driver name" value={form.driver_name || ""} onChange={set("driver_name")} />
                        <TextField size="small" label="Driver mobile" value={form.driver_mobile || ""} onChange={set("driver_mobile")} />
                        <TextField size="small" label="Remarks" value={form.remarks || ""} onChange={set("remarks")} sx={{ gridColumn: "1 / -1" }} />
                        {form.id && (
                            <FormControlLabel
                                control={<Switch checked={Boolean(form.is_active)} onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))} />}
                                label="Active"
                            />
                        )}
                    </DialogContent>
                )}
                <DialogActions>
                    <Button onClick={() => setForm(null)} disabled={saving}>
                        Cancel
                    </Button>
                    <Button variant="contained" onClick={save} disabled={saving || !form?.vehicle_no?.trim()}>
                        {saving ? <CircularProgress size={16} color="inherit" /> : "Save"}
                    </Button>
                </DialogActions>
            </Dialog>
        </Paper>
    );
}
