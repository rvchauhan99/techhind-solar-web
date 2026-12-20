"use client";

/**
 * Delivery site location of an order, for route planning.
 * Shows where the order sits on the map (exact, or approximated from the address) and lets the team set
 * the exact point: paste a Google Maps link / coordinates, take the site visit's GPS, or drop a pin.
 */

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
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
    Stack,
    TextField,
    Typography,
} from "@mui/material";
import PlaceIcon from "@mui/icons-material/Place";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import deliveryLocationService, { googleMapsPointUrl } from "@/services/deliveryLocationService";
import { toastSuccess, toastErrorFromApi } from "@/utils/toast";

const PinPickerMap = dynamic(() => import("./PinPickerMap"), {
    ssr: false,
    loading: () => <Box sx={{ height: 320, bgcolor: "action.hover", borderRadius: 2 }} />,
});

const SOURCE_LABELS = {
    site_visit: "from site visit GPS",
    map_pin: "pin set on map",
    maps_link: "from Google Maps link",
    coordinates: "from coordinates",
    mobile_gps: "from mobile GPS",
    post_office: "village from address",
    pincode: "pincode area",
};

function accuracyChip(resolved) {
    if (!resolved) return <Chip size="small" color="error" label="Needs location" />;
    if (resolved.accuracy === "exact") return <Chip size="small" color="success" label="Exact" />;
    if (resolved.accuracy === "village") return <Chip size="small" color="warning" label="Approx. ~1–3 km" />;
    return <Chip size="small" color="warning" variant="outlined" label="Approx. pincode area" />;
}

export default function DeliveryLocationCard({ orderId, readOnly = false }) {
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState(false);
    const [input, setInput] = useState("");
    const [pin, setPin] = useState(null);
    const [saving, setSaving] = useState(false);

    const load = useCallback(async () => {
        if (!orderId) return;
        setLoading(true);
        try {
            setData(await deliveryLocationService.getDeliveryLocation(orderId));
        } catch (err) {
            toastErrorFromApi(err, "Could not load the delivery location");
        } finally {
            setLoading(false);
        }
    }, [orderId]);

    useEffect(() => {
        load();
    }, [load]);

    const openDialog = () => {
        setInput("");
        setPin(data?.location ? { lat: data.location.lat, lng: data.location.lng } : null);
        setOpen(true);
    };

    const save = async (body, message) => {
        setSaving(true);
        try {
            const result = await deliveryLocationService.setDeliveryLocation(orderId, body);
            setData(result);
            if (result?.location) setPin({ lat: result.location.lat, lng: result.location.lng });
            toastSuccess(message);
            return result;
        } catch (err) {
            toastErrorFromApi(err, "Could not save the location");
            return null;
        } finally {
            setSaving(false);
        }
    };

    const applyInput = async () => {
        if (!input.trim()) return;
        const r = await save({ input: input.trim() }, "Location saved from link");
        if (r) setInput("");
    };

    const savePin = async () => {
        if (!pin) return;
        const r = await save({ latitude: pin.lat, longitude: pin.lng, source: "map_pin" }, "Pin saved");
        if (r) setOpen(false);
    };

    const useSiteVisit = async () => {
        const r = await save({ use_site_visit: true }, "Site visit location applied");
        if (r) setOpen(false);
    };

    const removeExact = async () => {
        setSaving(true);
        try {
            setData(await deliveryLocationService.clearDeliveryLocation(orderId));
            setPin(null);
            toastSuccess("Exact location removed; the address is used instead");
            setOpen(false);
        } catch (err) {
            toastErrorFromApi(err, "Could not remove the location");
        } finally {
            setSaving(false);
        }
    };

    const resolved = data?.resolved || null;
    const approx = data?.approximate_location || null;
    const approxCircle = approx ? { lat: approx.lat, lng: approx.lng, radiusKm: approx.accuracy === "village" ? 1.5 : approx.spread_km || 5 } : null;
    const warnings = [...(data?.warnings || []), ...(!data?.location && approx?.warning ? [approx.warning] : [])];

    return (
        <Paper variant="outlined" sx={{ p: 1.5, mx: 2, mt: 2 }}>
            {loading ? (
                <Stack direction="row" spacing={1} alignItems="center">
                    <CircularProgress size={16} />
                    <Typography variant="body2">Loading delivery location…</Typography>
                </Stack>
            ) : (
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
                    <PlaceIcon color={resolved?.accuracy === "exact" ? "success" : resolved ? "warning" : "error"} />
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                            <Typography variant="subtitle2">Delivery location</Typography>
                            {accuracyChip(resolved)}
                            {resolved?.source && (
                                <Typography variant="caption" color="text.secondary">
                                    {SOURCE_LABELS[resolved.source] || resolved.source}
                                    {resolved.label ? ` · ${resolved.label}` : ""}
                                </Typography>
                            )}
                        </Stack>
                        <Typography variant="body2" color="text.secondary" noWrap>
                            {resolved
                                ? `${resolved.lat.toFixed(5)}, ${resolved.lng.toFixed(5)}`
                                : "No exact pin and the address has no usable pincode. Set the location to include this order in route planning."}
                        </Typography>
                        {warnings.map((w) => (
                            <Typography key={w} variant="caption" color="warning.main" display="block">
                                {w}
                            </Typography>
                        ))}
                    </Box>
                    <Stack direction="row" spacing={1}>
                        {resolved && (
                            <Button
                                size="small"
                                endIcon={<OpenInNewIcon fontSize="small" />}
                                href={googleMapsPointUrl(resolved.lat, resolved.lng)}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                Google Maps
                            </Button>
                        )}
                        {!readOnly && (
                            <Button size="small" variant="contained" onClick={openDialog}>
                                {data?.location ? "Change pin" : "Set exact pin"}
                            </Button>
                        )}
                    </Stack>
                </Stack>
            )}

            <Dialog open={open} onClose={() => !saving && setOpen(false)} maxWidth="md" fullWidth>
                <DialogTitle>Set delivery location</DialogTitle>
                <DialogContent dividers>
                    <Stack spacing={2}>
                        {data?.address && (
                            <Typography variant="body2" color="text.secondary">
                                Address:{" "}
                                {[data.address.address, data.address.landmark_area, data.address.taluka, data.address.city_name, data.address.state_name, data.address.pin_code]
                                    .filter(Boolean)
                                    .join(", ") || "—"}
                            </Typography>
                        )}
                        <Stack direction="row" spacing={1}>
                            <TextField
                                size="small"
                                fullWidth
                                label="Paste a Google Maps link or coordinates"
                                placeholder="https://maps.app.goo.gl/…  or  23.0225, 72.5714"
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter") applyInput();
                                }}
                                disabled={saving}
                            />
                            <Button variant="outlined" onClick={applyInput} disabled={saving || !input.trim()}>
                                Apply
                            </Button>
                        </Stack>
                        {data?.site_visit_location && (
                            <Alert
                                severity="info"
                                action={
                                    <Button color="inherit" size="small" onClick={useSiteVisit} disabled={saving}>
                                        Use it
                                    </Button>
                                }
                            >
                                The site visit recorded GPS at {data.site_visit_location.lat.toFixed(5)},{" "}
                                {data.site_visit_location.lng.toFixed(5)}
                                {data.site_visit_location.visit_date ? ` on ${data.site_visit_location.visit_date}` : ""}.
                            </Alert>
                        )}
                        <Typography variant="caption" color="text.secondary">
                            Or click the map to place the pin, then drag it onto the roof. The dashed circle is where the
                            address points to.
                        </Typography>
                        <PinPickerMap value={pin} onChange={setPin} approximate={approxCircle} />
                    </Stack>
                </DialogContent>
                <DialogActions>
                    {data?.location && (
                        <Button color="error" onClick={removeExact} disabled={saving} sx={{ mr: "auto" }}>
                            Remove exact pin
                        </Button>
                    )}
                    <Button onClick={() => setOpen(false)} disabled={saving}>
                        Cancel
                    </Button>
                    <Button variant="contained" onClick={savePin} disabled={saving || !pin}>
                        Save pin
                    </Button>
                </DialogActions>
            </Dialog>
        </Paper>
    );
}
