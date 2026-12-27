"use client";

import { useState, useEffect, useRef, useCallback, memo, Fragment } from "react";
import {
    Box,
    Typography,
    Alert,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
    Chip,
    FormHelperText,
    CircularProgress,
    TextField,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Collapse,
    IconButton,
    Card,
    CardContent,
    Divider,
    LinearProgress,
    Tooltip,
    Skeleton,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";
import ClearIcon from "@mui/icons-material/Clear";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import InventoryIcon from "@mui/icons-material/Inventory";
import LocalShippingIcon from "@mui/icons-material/LocalShipping";
import BarcodeScanner from "@/components/common/BarcodeScanner";
import mastersService from "@/services/mastersService";
import poInwardService from "@/services/poInwardService";
import companyService from "@/services/companyService";
import { toastError, toastWarning } from "@/utils/toast";
import {
    splitSerialInput,
    fillSerialSlots,
    findCaseInsensitiveDuplicateIndex,
    compactSerials,
    growSlotsForOverflow,
    getSerialLineStatus,
} from "@/utils/serialInput";
import { SerialStatusChip, SerialPartialSaveStrip, SerialMismatchFixLink } from "@/components/common/SerialQtyStatus";
import Input from "@/components/common/Input";
import AutocompleteField from "@/components/common/AutocompleteField";
import { getReferenceOptionsSearch } from "@/services/mastersService";
import DateField from "@/components/common/DateField";
import FormGrid from "@/components/common/FormGrid";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import LoadingButton from "@/components/common/LoadingButton";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";


// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------
const isSerialItem = (item) => {
    if (!item) return false;
    const t = item.tracking_type ? item.tracking_type.toUpperCase() : "LOT";
    return t === "SERIAL" || item.serial_required === true;
};

const fmtQtyWithUom = (qty, unit) => {
    if (qty == null || qty === "") return "—";
    return unit ? `${qty} ${unit}` : String(qty);
};

const getItemPendingQty = (item) => {
    if (!item) return 0;
    if (item.remaining_qty != null && item.remaining_qty !== "") {
        return Math.max(0, parseInt(item.remaining_qty, 10) || 0);
    }
    const ordered = parseInt(item.ordered_quantity, 10) || 0;
    const alreadyReceived = parseInt(item.already_received_quantity, 10) || 0;
    const cancelled = parseInt(item.cancelled_quantity ?? item.cancelled_qty, 10) || 0;
    return Math.max(0, ordered - alreadyReceived - cancelled);
};

const getItemCancelledQty = (item) =>
    parseInt(item?.cancelled_quantity ?? item?.cancelled_qty, 10) || 0;

// ---------------------------------------------------------------------------
// SerialEntryDialog — ISOLATED component so parent form NEVER re-renders
// during scanning. All serial state lives here.
// ---------------------------------------------------------------------------
const SerialEntryDialog = memo(function SerialEntryDialog({
    open,
    item,
    initialSerials = [],
    onDone,
    onClose,
    onValidateSerials,
    onGrowQty,
    poInwardId = null,
}) {
    const acceptedQty = item ? (parseInt(item.accepted_quantity) || 0) : 0;
    const productName = item?.product_name || "Item";
    const pending = getItemPendingQty(item);
    const targetQty = Math.max(acceptedQty, 0);
    const cap = pending;

    const [slots, setSlots] = useState([]);
    const [error, setError] = useState("");
    const [slotErrors, setSlotErrors] = useState({});
    const [validating, setValidating] = useState(false);
    const [gunValue, setGunValue] = useState("");
    const [scannerOpen, setScannerOpen] = useState(false);
    const [scanTargetIndex, setScanTargetIndex] = useState(null);
    const [processing, setProcessing] = useState(false);
    const [baselineSerials, setBaselineSerials] = useState([]);
    const gunRef = useRef(null);
    const inputRefs = useRef([]);

    const syncSlotLength = useCallback((existing, qty) => {
        const filled = (existing || []).map((s) =>
            (typeof s === "string" ? s : s?.serial_number ?? "").trim()
        );
        const len = Math.max(qty || 0, filled.filter(Boolean).length, filled.length);
        return Array.from({ length: Math.max(len, qty || 0) }, (_, i) => filled[i] ?? "");
    }, []);

    useEffect(() => {
        if (!open) return;
        const padded = syncSlotLength(initialSerials, acceptedQty);
        setSlots(padded);
        setBaselineSerials(compactSerials(padded));
        setError("");
        setSlotErrors({});
        setGunValue("");
        inputRefs.current = [];
        setTimeout(() => gunRef.current?.focus(), 150);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    useEffect(() => {
        if (!open) return;
        setSlots((prev) => {
            if (prev.length >= acceptedQty) return prev;
            return [
                ...prev,
                ...Array.from({ length: acceptedQty - prev.length }, () => ""),
            ];
        });
    }, [open, acceptedQty]);

    const handleValueChange = useCallback((index, value) => {
        setSlots((prev) => {
            const next = [...prev];
            next[index] = value;
            return next;
        });
        setError("");
        setSlotErrors((prev) => {
            const next = { ...prev };
            delete next[index];
            return next;
        });
    }, []);

    const applyOverflowGrowth = useCallback((currentSlots, overflow) => {
        if (!overflow?.length) return { nextSlots: currentSlots, grownBy: 0 };
        const { nextSlots, remaining, grownBy } = growSlotsForOverflow({
            slots: currentSlots,
            overflow,
            cap,
            caseInsensitive: true,
        });
        if (grownBy > 0 && onGrowQty) {
            onGrowQty(nextSlots.length);
        }
        if (remaining.length) {
            toastWarning(`Cannot exceed pending qty (${cap}). ${remaining.length} serial(s) not added.`);
            setError(`Cannot exceed pending qty (${cap}).`);
        }
        return { nextSlots, grownBy };
    }, [cap, onGrowQty]);

    const handleBulkOrSingle = useCallback((index, value) => {
        const tokens = splitSerialInput(value);
        if (tokens.length <= 1) {
            handleValueChange(index, value);
            return;
        }
        setSlotErrors({});
        setSlots((prev) => {
            const existingLower = new Set(prev.map((v) => (v || "").trim().toLowerCase()).filter(Boolean));
            const uniqueNew = tokens.filter((t) => !existingLower.has(t.trim().toLowerCase()));
            if (uniqueNew.length === 0) {
                setError("All serials already entered.");
                return prev;
            }
            const { nextSlots, overflow, duplicates } = fillSerialSlots({
                slots: prev,
                startIndex: index,
                incoming: uniqueNew,
                caseInsensitive: true,
            });
            if (duplicates.length) {
                setError(`Duplicate serial(s) ignored: ${duplicates.slice(0, 3).join(", ")}${duplicates.length > 3 ? "…" : ""}`);
            }
            if (overflow.length) {
                return applyOverflowGrowth(nextSlots, overflow).nextSlots;
            }
            return nextSlots;
        });
    }, [handleValueChange, applyOverflowGrowth]);

    const handleKeyDown = useCallback((index, e) => {
        if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault();
            const dupIndex = findCaseInsensitiveDuplicateIndex(slots, index);
            if (dupIndex !== -1) {
                toastError("Serial number already entered.");
                setError("Serial number already entered.");
                handleValueChange(index, "");
                return;
            }
            if (index < slots.length - 1) {
                inputRefs.current[index + 1]?.focus();
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slots, handleValueChange]);

    const handleGunKeyDown = useCallback((e) => {
        if (e.key === "Enter" || e.key === "Tab") {
            e.preventDefault();
            const trimmed = (gunValue || "").trim();
            if (!trimmed) return;
            const firstEmpty = slots.findIndex((v) => !(v || "").trim());
            const idx = firstEmpty !== -1 ? firstEmpty : Math.max(0, slots.length - 1);
            handleBulkOrSingle(idx, trimmed);
            setGunValue("");
            gunRef.current?.focus();
        }
    }, [gunValue, slots, handleBulkOrSingle]);

    const handleScanResult = useCallback((value) => {
        const tokens = splitSerialInput(value || "");
        if (!tokens.length) return;

        setProcessing(true);
        setTimeout(() => {
            try {
                if (tokens.length === 1) {
                    const trimmed = tokens[0];
                    setSlots((prev) => {
                        const alreadyIn = prev.some(
                            (v) => (v || "").trim().toLowerCase() === trimmed.toLowerCase()
                        );
                        if (alreadyIn) {
                            toastError("Serial number already entered.");
                            return prev;
                        }
                        const firstEmpty = prev.findIndex((v) => !(v || "").trim());
                        if (firstEmpty !== -1) {
                            const next = [...prev];
                            next[firstEmpty] = trimmed;
                            const nextEmpty = next.findIndex((v, i) => i > firstEmpty && !(v || "").trim());
                            setScanTargetIndex(nextEmpty !== -1 ? nextEmpty : null);
                            if (nextEmpty === -1) setScannerOpen(false);
                            return next;
                        }
                        const grown = applyOverflowGrowth(prev, [trimmed]);
                        if (grown.grownBy > 0) {
                            setScanTargetIndex(null);
                            setScannerOpen(false);
                        }
                        return grown.nextSlots;
                    });
                } else {
                    setSlots((prev) => {
                        const existingLower = new Set(prev.map((v) => (v || "").trim().toLowerCase()).filter(Boolean));
                        const uniqueNew = tokens.filter((t) => !existingLower.has(t.trim().toLowerCase()));
                        if (!uniqueNew.length) {
                            toastError("All serials already entered.");
                            return prev;
                        }
                        const startIdx = prev.findIndex((v) => !(v || "").trim());
                        const { nextSlots, overflow } = fillSerialSlots({
                            slots: prev,
                            startIndex: startIdx !== -1 ? startIdx : 0,
                            incoming: uniqueNew,
                            caseInsensitive: true,
                        });
                        const grown = overflow.length
                            ? applyOverflowGrowth(nextSlots, overflow)
                            : { nextSlots, grownBy: 0 };
                        setScannerOpen(false);
                        return grown.nextSlots;
                    });
                }
            } finally {
                setProcessing(false);
            }
        }, 120);
    }, [applyOverflowGrowth]);

    const finishSave = async (serials, { syncQty = false } = {}) => {
        const unique = new Set(serials.map((s) => s.toLowerCase()));
        if (unique.size !== serials.length) {
            setError("Duplicate serial numbers are not allowed.");
            return;
        }

        if (!onValidateSerials || !item?.product_id || serials.length === 0) {
            onDone(serials, { syncQty });
            return;
        }

        setValidating(true);
        setError("");
        setSlotErrors({});
        try {
            const result = await onValidateSerials({
                product_id: item.product_id,
                serial_numbers: serials,
                po_inward_id: poInwardId ?? undefined,
            });
            if (result?.valid === true) {
                onDone(serials, { syncQty });
                return;
            }
            if (result?.invalid_serials?.length) {
                const invalidSet = new Set(result.invalid_serials.map((x) => (x.serial_number || "").trim()));
                const message = result.invalid_serials[0]?.message || "Duplicate serial number for this product type.";
                const nextSlotErrors = {};
                slots.forEach((sn, idx) => {
                    const t = String(sn || "").trim();
                    if (t && invalidSet.has(t)) nextSlotErrors[idx] = message;
                });
                setSlotErrors(nextSlotErrors);
                setError("Some serials are already used for this product type.");
                return;
            }
            onDone(serials, { syncQty });
        } catch (err) {
            setError(err?.response?.data?.message || "Validation failed. Please try again.");
        } finally {
            setValidating(false);
        }
    };

    const handleDone = async () => {
        const trimmed = compactSerials(slots);
        if (trimmed.length === 0 && targetQty > 0) {
            setError("Scan at least one serial, or set received qty to 0.");
            return;
        }
        return finishSave(trimmed, { syncQty: false });
    };

    const handlePartialSetQty = () => {
        const trimmed = compactSerials(slots);
        if (!trimmed.length) return;
        finishSave(trimmed, { syncQty: true });
    };

    const handlePartialKeepQty = () => {
        const trimmed = compactSerials(slots);
        finishSave(trimmed, { syncQty: false });
    };

    const handleRequestClose = () => {
        const current = compactSerials(slots);
        const baseline = new Set(baselineSerials.map((s) => s.toLowerCase()));
        const added = current.filter((s) => !baseline.has(s.toLowerCase()));
        if (added.length > 0) {
            const ok = window.confirm(`Discard ${added.length} new scan(s)? Unsaved serials will be lost.`);
            if (!ok) return;
        }
        onClose();
    };

    const openScanner = () => {
        const firstEmpty = slots.findIndex((v) => !(v || "").trim());
        setScanTargetIndex(firstEmpty !== -1 ? firstEmpty : 0);
        setScannerOpen(true);
    };

    const filledCount = slots.filter((v) => (v || "").trim()).length;
    const displayQty = Math.max(targetQty, filledCount);
    const isComplete = filledCount === targetQty && targetQty > 0;
    const isPartial = filledCount > 0 && filledCount < targetQty;
    const status = getSerialLineStatus(filledCount, targetQty);

    return (
        <>
            <Dialog
                open={open}
                onClose={handleRequestClose}
                fullWidth
                maxWidth="sm"
                PaperProps={{ sx: { borderRadius: 2 } }}
            >
                <DialogTitle sx={{ pb: 1 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                        <QrCodeScannerIcon color="primary" sx={{ fontSize: 22 }} />
                        <Box sx={{ flex: 1 }}>
                            <Typography variant="subtitle1" fontWeight={700} lineHeight={1.2}>
                                Serial Number Entry
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                                {productName} · Scan up to {cap}; save anytime
                            </Typography>
                        </Box>
                        <SerialStatusChip count={filledCount} qty={targetQty} />
                    </Box>
                    <LinearProgress
                        variant="determinate"
                        value={displayQty > 0 ? Math.min(100, (filledCount / displayQty) * 100) : 0}
                        sx={{ mt: 1.5, borderRadius: 1, height: 4 }}
                        color={status === "complete" ? "success" : status === "over" ? "error" : "primary"}
                    />
                </DialogTitle>

                <DialogContent sx={{ pt: 1, pb: 1 }}>
                    {processing && (
                        <Box sx={{
                            display: "flex", alignItems: "center", gap: 1.5,
                            p: 1.5, mb: 1.5, borderRadius: 1,
                            bgcolor: "primary.50", border: 1, borderColor: "primary.200"
                        }}>
                            <CircularProgress size={18} />
                            <Typography variant="body2" color="primary.main" fontWeight={500}>
                                Processing scan, settling serial numbers…
                            </Typography>
                        </Box>
                    )}

                    <Box sx={{ mb: 1.5, p: 1.5, bgcolor: "action.hover", borderRadius: 1.5, border: 1, borderColor: "divider" }}>
                        <Typography variant="caption" color="text.secondary" sx={{ mb: 0.75, display: "block", fontWeight: 600 }}>
                            SCANNER GUN INPUT
                        </Typography>
                        <TextField
                            inputRef={gunRef}
                            size="small"
                            fullWidth
                            placeholder="Point scanner gun here, then scan…"
                            value={gunValue}
                            onChange={(e) => setGunValue(e.target.value)}
                            onKeyDown={handleGunKeyDown}
                            variant="outlined"
                            autoComplete="off"
                            helperText="Scanner types here, then auto-submits on Enter."
                        />
                    </Box>

                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="w-full mb-3 flex items-center justify-center gap-2"
                        onClick={openScanner}
                    >
                        <QrCodeScannerIcon sx={{ fontSize: 18 }} />
                        Scan with Camera
                    </Button>

                    <Divider sx={{ mb: 1.5 }}>
                        <Typography variant="caption" color="text.secondary">or type manually</Typography>
                    </Divider>

                    {error && (
                        <Alert severity="error" sx={{ mb: 1.5 }} onClose={() => setError("")}>
                            {error}
                        </Alert>
                    )}

                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.25, mb: 1 }}>
                        {slots.map((value, idx) => (
                            <TextField
                                key={idx}
                                size="small"
                                sx={{ minWidth: 180, flex: "1 1 180px" }}
                                label={`Serial ${idx + 1}${targetQty ? ` of ${Math.max(targetQty, slots.length)}` : ""}`}
                                value={value}
                                onChange={(e) => handleBulkOrSingle(idx, e.target.value)}
                                onKeyDown={(e) => handleKeyDown(idx, e)}
                                inputRef={(el) => { inputRefs.current[idx] = el; }}
                                variant="outlined"
                                autoComplete="off"
                                error={!!slotErrors[idx]}
                                helperText={slotErrors[idx] || ""}
                                color={slotErrors[idx] ? undefined : (value || "").trim() ? "success" : "primary"}
                                InputProps={{
                                    endAdornment: (value || "").trim()
                                        ? (
                                            <IconButton size="small" tabIndex={-1} edge="end"
                                                onClick={() => handleValueChange(idx, "")}>
                                                <ClearIcon fontSize="small" />
                                            </IconButton>
                                        )
                                        : null,
                                }}
                            />
                        ))}
                    </Box>
                </DialogContent>

                <DialogActions sx={{ px: 2, pb: 2, gap: 1, flexWrap: "wrap", flexDirection: "column", alignItems: "stretch" }}>
                    {isPartial && (
                        <SerialPartialSaveStrip
                            filledCount={filledCount}
                            targetQty={targetQty}
                            disabled={processing || validating}
                            onSetQty={handlePartialSetQty}
                            onKeepQty={handlePartialKeepQty}
                        />
                    )}
                    <Box sx={{ display: "flex", gap: 1, width: "100%" }}>
                        <Button type="button" variant="outline" size="sm" onClick={handleRequestClose} className="flex-1" disabled={validating}>
                            Cancel
                        </Button>
                        {!isPartial && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleDone}
                                disabled={processing || validating || filledCount === 0}
                                className={`flex-1 ${isComplete ? "bg-green-600 hover:bg-green-700" : ""}`}
                            >
                                {validating ? (
                                    <><CircularProgress size={16} sx={{ mr: 0.5 }} />Validating…</>
                                ) : isComplete ? (
                                    <><CheckCircleIcon sx={{ fontSize: 16, mr: 0.5 }} />Save Serials</>
                                ) : (
                                    "Save Serials"
                                )}
                            </Button>
                        )}
                    </Box>
                </DialogActions>
            </Dialog>

            <BarcodeScanner
                open={scannerOpen}
                onScan={handleScanResult}
                onClose={() => { setScannerOpen(false); setScanTargetIndex(null); }}
                hint={scanTargetIndex != null && slots.length > 0
                    ? `Scanning serial ${scanTargetIndex + 1} of ${slots.length}` : ""}
            />
        </>
    );
});

// ---------------------------------------------------------------------------
// Main Form Component
// ---------------------------------------------------------------------------
export default function POInwardForm({
    defaultValues = {},
    onSubmit,
    loading,
    serverError = null,
    onClearServerError = () => { },
    onCancel = null,
}) {
    const [formData, setFormData] = useState({
        purchase_order_id: "",
        warehouse_id: "",
        supplier_invoice_number: "",
        supplier_invoice_date: "",
        received_at: new Date().toISOString().split("T")[0],
        inspection_required: false,
        remarks: "",
        items: [],
    });

    const [errors, setErrors] = useState({});
    const [managedWarehouses, setManagedWarehouses] = useState([]);
    const [managedWarehousesLoading, setManagedWarehousesLoading] = useState(true);
    const [selectedPO, setSelectedPO] = useState(null);
    const [poLoading, setPoLoading] = useState(false);
    const [collapsedCardItems, setCollapsedCardItems] = useState(new Set());

    const isImport = !!(selectedPO?.is_import || defaultValues?.is_import);
    const currencyCode = String(
        selectedPO?.currency_code || defaultValues?.currency_code || "INR"
    )
        .trim()
        .toUpperCase() || "INR";
    const exchangeRate =
        Number(selectedPO?.exchange_rate || defaultValues?.exchange_rate || 1) > 0
            ? Number(selectedPO?.exchange_rate || defaultValues?.exchange_rate || 1)
            : 1;

    const managedWarehouseIds = managedWarehouses.map((w) => w.id).filter(Boolean);
    const canTransact = managedWarehouseIds.length > 0;
    const warehouseDisplayName =
        selectedPO?.shipTo?.name ||
        managedWarehouses.find((w) => w.id === parseInt(formData.warehouse_id, 10))?.name ||
        "";

    // Serial dialog state — only index stored here; all serial state lives in dialog
    const [serialDialogIndex, setSerialDialogIndex] = useState(null);

    // Guard duplicate loadPurchaseOrder calls
    const loadingPORef = useRef(false);

    const toggleCardCollapse = (index) => {
        setCollapsedCardItems((prev) => {
            const next = new Set(prev);
            if (next.has(index)) next.delete(index); else next.add(index);
            return next;
        });
    };

    useEffect(() => {
        const loadManaged = async () => {
            try {
                setManagedWarehousesLoading(true);
                const res = await companyService.getManagedWarehouses("po_inward");
                const list = res?.result ?? res?.data ?? res ?? [];
                setManagedWarehouses(Array.isArray(list) ? list : []);
            } catch (err) {
                console.error("Failed to load managed warehouses", err);
                toastError(err?.response?.data?.message || "Failed to load managed warehouses");
                setManagedWarehouses([]);
            } finally {
                setManagedWarehousesLoading(false);
            }
        };
        loadManaged();
    }, []);

    useEffect(() => {
        if (defaultValues && Object.keys(defaultValues).length > 0) {
            setFormData({
                purchase_order_id: defaultValues.purchase_order_id || "",
                warehouse_id: defaultValues.warehouse_id || "",
                supplier_invoice_number: defaultValues.supplier_invoice_number || "",
                supplier_invoice_date: defaultValues.supplier_invoice_date || "",
                received_at: defaultValues.received_at || new Date().toISOString().split("T")[0],
                inspection_required: defaultValues.inspection_required || false,
                remarks: defaultValues.remarks || "",
                items: defaultValues.items || [],
            });
            if (defaultValues.purchase_order_id) {
                loadPurchaseOrder(defaultValues.purchase_order_id, defaultValues?.id ? defaultValues.items : null);
            }
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [defaultValues]);

    const loadPurchaseOrder = async (poId, existingItems = null) => {
        if (loadingPORef.current) return;
        loadingPORef.current = true;
        setPoLoading(true);
        try {
            const response = await poInwardService.getPODetailsForInward(poId);
            const result = response.result || response;
            setSelectedPO(result);

            if (result.ship_to_id) {
                setFormData((prev) => ({ ...prev, warehouse_id: result.ship_to_id.toString() }));
            }

            if (result.items && result.items.length > 0) {
                const poIsImport = !!result.is_import;
                const fx = Number(result.exchange_rate) > 0 ? Number(result.exchange_rate) : 1;
                const poItems = result.items.map((item) => {
                    const productTrackingType = item.product?.tracking_type
                        ? item.product.tracking_type.toUpperCase()
                        : "LOT";
                    const productSerialRequired = item.product?.serial_required || false;
                    const shouldBeSerial = productTrackingType === "SERIAL" || productSerialRequired === true;
                    const trackingType = shouldBeSerial ? "SERIAL" : productTrackingType;
                    const alreadyReceived = item.received_quantity ?? item.received_qty ?? 0;
                    const cancelledQty = item.cancelled_quantity ?? item.cancelled_qty ?? 0;
                    const remainingQty =
                        item.remaining_qty != null
                            ? item.remaining_qty
                            : Math.max(0, (item.quantity ?? 0) - alreadyReceived - cancelledQty);
                    const existing = existingItems?.find((e) => e.purchase_order_item_id === item.id);
                    const rateFc = Number(item.rate) || 0;
                    const rateInrPo =
                        item.rate_inr != null && Number.isFinite(Number(item.rate_inr))
                            ? Number(item.rate_inr)
                            : parseFloat((rateFc * fx).toFixed(4));
                    return {
                        purchase_order_item_id: item.id,
                        product_id: item.product_id,
                        product_name: item.product?.product_name || "",
                        measurement_unit:
                            item.product?.measurementUnit?.unit ||
                            existing?.measurement_unit ||
                            "",
                        tracking_type: trackingType,
                        serial_required: shouldBeSerial,
                        ordered_quantity: item.quantity,
                        already_received_quantity: alreadyReceived,
                        cancelled_quantity: cancelledQty,
                        remaining_qty: remainingQty,
                        received_quantity: existing != null ? (existing.received_quantity ?? 0) : 0,
                        accepted_quantity: existing != null ? (existing.accepted_quantity ?? 0) : 0,
                        rejected_quantity: existing != null ? (existing.rejected_quantity ?? 0) : 0,
                        rate: poIsImport
                            ? (existing?.rate_inr_po ?? existing?.rate ?? rateInrPo)
                            : (existing?.rate ?? item.rate),
                        rate_fc: poIsImport ? (existing?.rate_fc ?? rateFc) : null,
                        rate_inr_po: poIsImport ? (existing?.rate_inr_po ?? rateInrPo) : null,
                        gst_percent: poIsImport ? 0 : (existing?.gst_percent ?? item.gst_percent),
                        serials: existing?.serials ?? [],
                        lot_number: existing?.lot_number ?? "",
                    };
                });
                setFormData((prev) => ({ ...prev, items: poItems }));
            }
        } catch (err) {
            console.error("Failed to load purchase order", err);
            const status = err?.response?.status;
            const msg =
                status === 403
                    ? err?.response?.data?.message || "You are not a manager of the warehouse for this purchase order"
                    : err?.response?.data?.message || err?.message || "Failed to load purchase order";
            toastError(msg);
            setSelectedPO(null);
            setFormData((prev) => ({
                ...prev,
                purchase_order_id: "",
                warehouse_id: "",
                items: [],
            }));
        } finally {
            setPoLoading(false);
            loadingPORef.current = false;
        }
    };

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        if (name === "purchase_order_id") {
            setFormData((prev) => ({ ...prev, [name]: value, warehouse_id: "", items: [] }));
            setSelectedPO(null);
            if (value) loadPurchaseOrder(value);
        } else {
            setFormData((prev) => ({
                ...prev,
                [name]: type === "checkbox" ? checked : value,
            }));
        }
        if (errors[name]) setErrors((prev) => { const n = { ...prev }; delete n[name]; return n; });
        if (serverError) onClearServerError();
    };

    const handleItemChange = (index, field, value) => {
        const newItems = [...formData.items];
        newItems[index][field] = value;
        if (field === "received_quantity") {
            const received = parseInt(value) || 0;
            // Accepted = received (no rejected qty input)
            // Do NOT trim serials when qty is lowered — keep scans and flag mismatch.
            newItems[index].accepted_quantity = received;
            newItems[index].rejected_quantity = 0;
        }
        setFormData((prev) => ({ ...prev, items: newItems }));
    };

    const handleSyncQtyToSerials = useCallback((index) => {
        setFormData((prev) => {
            const newItems = [...prev.items];
            const item = newItems[index];
            if (!item) return prev;
            const serialCount = (item.serials || []).length;
            newItems[index] = {
                ...item,
                received_quantity: serialCount,
                accepted_quantity: serialCount,
                rejected_quantity: 0,
            };
            return { ...prev, items: newItems };
        });
        setErrors((prev) => {
            const n = { ...prev };
            delete n[`item_${index}_serials`];
            delete n[`item_${index}_received`];
            return n;
        });
    }, []);

    // Fires on Tab/blur from received qty field
    const handleReceivedQtyBlur = useCallback((index) => {
        const item = formData.items[index];
        if (!item) return;
        const received = parseInt(item.received_quantity) || 0;
        const pendingQty = getItemPendingQty(item);
        if (received > pendingQty) {
            setErrors((prev) => ({
                ...prev,
                [`item_${index}_received`]: `Exceeds pending qty (${pendingQty})`,
            }));
            return;
        }
        // Clear any prior error for this field
        setErrors((prev) => { const n = { ...prev }; delete n[`item_${index}_received`]; return n; });
        // Auto-open serial dialog for serialized items when accepted qty > 0
        if (isSerialItem(item) && received > 0) {
            // Small timeout so state update from handleItemChange settles first
            setTimeout(() => setSerialDialogIndex(index), 80);
        }
    }, [formData.items]);

    // Called when SerialEntryDialog calls onDone(serials, { syncQty })
    const handleSerialDialogDone = useCallback((serials, { syncQty = false } = {}) => {
        if (serialDialogIndex == null) return;
        const idx = serialDialogIndex;
        setFormData((prev) => {
            const newItems = [...prev.items];
            const item = { ...newItems[idx], serials };
            if (syncQty) {
                const n = serials.length;
                item.received_quantity = n;
                item.accepted_quantity = n;
                item.rejected_quantity = 0;
            }
            newItems[idx] = item;
            return { ...prev, items: newItems };
        });
        setErrors((prev) => {
            const n = { ...prev };
            delete n[`item_${idx}_serials`];
            if (syncQty) delete n[`item_${idx}_received`];
            return n;
        });
        setSerialDialogIndex(null);
    }, [serialDialogIndex]);

    const handleSerialGrowQty = useCallback((newQty) => {
        if (serialDialogIndex == null) return;
        const cap = getItemPendingQty(formData.items[serialDialogIndex]);
        const qty = Math.min(Math.max(0, Number(newQty) || 0), cap);
        setFormData((prev) => {
            const newItems = [...prev.items];
            const item = newItems[serialDialogIndex];
            if (!item) return prev;
            newItems[serialDialogIndex] = {
                ...item,
                received_quantity: qty,
                accepted_quantity: qty,
                rejected_quantity: 0,
            };
            return { ...prev, items: newItems };
        });
    }, [serialDialogIndex, formData.items]);

    const openSerialDialog = (index) => {
        const item = formData.items[index];
        if (!item || !isSerialItem(item)) return;
        const acceptedQty = Math.max(0, parseInt(item.accepted_quantity) || 0);
        const serialCount = (item.serials || []).length;
        if (acceptedQty === 0 && serialCount === 0) return;
        setSerialDialogIndex(index);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        const isEdit = !!defaultValues?.id;
        const actionLabel = isEdit ? "update receipt" : "create receipt";
        const validationErrors = {};

        if (!formData.purchase_order_id) validationErrors.purchase_order_id = `Purchase Order is required to ${actionLabel}`;
        if (!formData.warehouse_id) validationErrors.warehouse_id = `Warehouse is required to ${actionLabel}`;
        if (!formData.received_at) {
            validationErrors.received_at = "Received Date is required";
        } else {
            const receivedDate = new Date(formData.received_at);
            const today = new Date(); today.setHours(23, 59, 59, 999);
            if (receivedDate > today) validationErrors.received_at = "Received Date cannot be in the future";
        }

        if (formData.items.length === 0) {
            validationErrors.items = `At least one item is required to ${actionLabel}`;
        } else {
            let hasPositiveReceived = false;
            formData.items.forEach((item, index) => {
                const receivedQty = parseInt(item.received_quantity) || 0;
                const rejectedQty = parseInt(item.rejected_quantity) || 0;
                const pendingQty = getItemPendingQty(item);
                const acceptedQty = item.accepted_quantity || 0;
                const productName = item.product_name || `Item ${index + 1}`;

                if (receivedQty < 0) {
                    validationErrors[`item_${index}_received`] = `Received qty cannot be negative for ${productName}`;
                } else if (receivedQty > pendingQty) {
                    validationErrors[`item_${index}_received`] = `Received (${receivedQty}) exceeds pending (${pendingQty}) for ${productName}`;
                } else if (receivedQty > 0) {
                    hasPositiveReceived = true;
                }
                const calculatedAccepted = receivedQty;
                if (acceptedQty !== calculatedAccepted) {
                    validationErrors[`item_${index}_accepted`] = `Accepted qty should be ${calculatedAccepted} for ${productName}`;
                }
                if (isSerialItem(item) && acceptedQty > 0) {
                    const serialCount = (item.serials || []).length;
                    if (serialCount !== acceptedQty) {
                        validationErrors[`item_${index}_serials`] =
                            `Serials ${serialCount}/${acceptedQty} for ${productName} — set qty to ${serialCount} or finish scanning`;
                    } else {
                        const sns = (item.serials || []).map((s) => (typeof s === "string" ? s.trim() : s.serial_number?.trim())).filter(Boolean);
                        const uniqueSns = new Set(sns.map((s) => s.toLowerCase()));
                        if (sns.length !== uniqueSns.size) {
                            validationErrors[`item_${index}_serials`] = `Duplicate serials found for ${productName}`;
                        }
                    }
                }
            });
            if (!validationErrors.items && !hasPositiveReceived) {
                validationErrors.items = `At least one item must have received quantity ≥ 1 to ${actionLabel}`;
            }
        }

        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);
            const firstKey = Object.keys(validationErrors)[0];
            const el = firstKey === "items"
                ? document.querySelector("[data-items-section]")
                : document.querySelector(`[name="${firstKey}"]`);
            el?.scrollIntoView({ behavior: "smooth", block: "center" });
            return;
        }

        setErrors({});
        const receivedItems = formData.items.filter(
            (item) => (parseInt(item.received_quantity) || 0) > 0
        );

        const totals = receivedItems.reduce(
            (acc, item) => {
                acc.total_received += parseInt(item.received_quantity) || 0;
                acc.total_accepted += parseInt(item.accepted_quantity) || 0;
                acc.total_rejected += parseInt(item.rejected_quantity) || 0;
                return acc;
            },
            { total_received: 0, total_accepted: 0, total_rejected: 0 }
        );

        const payload = {
            purchase_order_id: parseInt(formData.purchase_order_id),
            warehouse_id: parseInt(formData.warehouse_id),
            supplier_id: selectedPO?.supplier_id || null,
            supplier_invoice_number: formData.supplier_invoice_number || null,
            supplier_invoice_date: formData.supplier_invoice_date || null,
            received_at: formData.received_at,
            inspection_required: formData.inspection_required || false,
            remarks: formData.remarks || null,
            total_received_quantity: totals.total_received,
            total_accepted_quantity: totals.total_accepted,
            total_rejected_quantity: 0,
            items: receivedItems.map((item) => {
                const acceptedQty = parseInt(item.accepted_quantity) || 0;
                const rate = isImport
                    ? parseFloat(item.rate_inr_po ?? item.rate) || 0
                    : parseFloat(item.rate) || 0;
                const gstPercent = isImport ? 0 : parseFloat(item.gst_percent) || 0;
                const taxableAmount = rate * acceptedQty;
                const gstAmount = (taxableAmount * gstPercent) / 100;
                return {
                    purchase_order_item_id: item.purchase_order_item_id,
                    product_id: item.product_id,
                    tracking_type: item.tracking_type,
                    serial_required: item.serial_required,
                    ordered_quantity: parseInt(item.ordered_quantity),
                    received_quantity: parseInt(item.received_quantity),
                    accepted_quantity: acceptedQty,
                    rejected_quantity: 0,
                    rate,
                    rate_fc: isImport ? (parseFloat(item.rate_fc) || null) : null,
                    rate_inr_po: isImport ? (parseFloat(item.rate_inr_po ?? item.rate) || null) : null,
                    gst_percent: gstPercent,
                    taxable_amount: parseFloat(taxableAmount.toFixed(2)),
                    gst_amount: parseFloat(gstAmount.toFixed(2)),
                    total_amount: parseFloat((taxableAmount + gstAmount).toFixed(2)),
                    serials: isSerialItem(item)
                        ? (item.serials || []).map((serial) => ({ serial_number: serial }))
                        : [],
                    remarks: item.tracking_type === "LOT" && item.lot_number
                        ? `Lot: ${item.lot_number}${item.remarks ? ` | ${item.remarks}` : ""}`
                        : item.remarks || "",
                };
            }),
        };
        onSubmit(payload);
    };

    // Totals for summary bar
    const totals = formData.items.reduce(
        (acc, item) => {
            acc.ordered += parseInt(item.ordered_quantity) || 0;
            acc.pending += getItemPendingQty(item);
            acc.received += parseInt(item.received_quantity) || 0;
            acc.accepted += parseInt(item.accepted_quantity) || 0;
            return acc;
        },
        { ordered: 0, pending: 0, received: 0, accepted: 0 }
    );

    const receivedLineCount = formData.items.filter(
        (item) => (parseInt(item.received_quantity) || 0) > 0
    ).length;

    const activeSerialItem = serialDialogIndex != null ? formData.items[serialDialogIndex] : null;
    const activeSerialInitial = activeSerialItem?.serials || [];

    return (
        <Box component="form" onSubmit={handleSubmit} onKeyDown={preventEnterSubmit} noValidate>
            <FormContainer>
                <Box sx={{ p: 1 }}>
                    {serverError && (
                        <Alert severity="error" sx={{ mb: 1 }} onClose={onClearServerError}>
                            {serverError}
                        </Alert>
                    )}
                    {!managedWarehousesLoading && !canTransact && (
                        <Alert severity="warning" sx={{ mb: 1 }}>
                            You are not assigned as a warehouse manager. Contact your administrator to create PO inwards.
                        </Alert>
                    )}

                    {/* ── Receipt Fields ─────────────────────────────────────── */}
                    <div className="w-full">
                        <FormGrid cols={2} className="lg:grid-cols-4">
                            <AutocompleteField
                                name="purchase_order_id"
                                label="Purchase Order"
                                asyncLoadOptions={(q) => {
                                    if (managedWarehouseIds.length === 0) return Promise.resolve([]);
                                    return getReferenceOptionsSearch("purchaseOrder.model", {
                                        q,
                                        limit: 20,
                                        status_in: "APPROVED,PARTIAL_RECEIVED",
                                        ship_to_id_in: managedWarehouseIds.join(","),
                                    });
                                }}
                                referenceModel="purchaseOrder.model"
                                getOptionLabel={(po) =>
                                    po?.label ?? `${po?.po_number ?? po?.id ?? ""} - ${po?.supplier?.supplier_name ?? ""}`
                                }
                                value={selectedPO || (formData.purchase_order_id ? { id: formData.purchase_order_id } : null)}
                                onChange={(e, newValue) => {
                                    handleChange({ target: { name: "purchase_order_id", value: newValue?.id ?? "" } });
                                }}
                                placeholder="Type to search PO…"
                                disabled={!!(defaultValues && defaultValues.id) || !canTransact || managedWarehousesLoading}
                                required
                                error={!!errors.purchase_order_id}
                                helperText={errors.purchase_order_id}
                            />

                            <Input
                                fullWidth
                                name="warehouse_display"
                                label="Warehouse"
                                value={warehouseDisplayName}
                                disabled
                                required
                                error={!!errors.warehouse_id}
                                helperText={errors.warehouse_id || (selectedPO ? "Receiving warehouse from purchase order" : "Select a purchase order")}
                            />

                            <DateField
                                name="received_at"
                                label="Received Date"
                                value={formData.received_at}
                                onChange={handleChange}
                                required
                                error={!!errors.received_at}
                                helperText={errors.received_at}
                                maxDate={new Date().toISOString().split("T")[0]}
                            />

                            <Input
                                fullWidth
                                name="supplier_invoice_number"
                                label="Supplier Invoice No."
                                value={formData.supplier_invoice_number}
                                onChange={handleChange}
                            />

                            <DateField
                                name="supplier_invoice_date"
                                label="Supplier Invoice Date"
                                value={formData.supplier_invoice_date}
                                onChange={handleChange}
                                error={!!errors.supplier_invoice_date}
                                helperText={errors.supplier_invoice_date}
                                maxDate={new Date().toISOString().split("T")[0]}
                            />


                            <div className="md:col-span-2">
                                <Input
                                    fullWidth
                                    name="remarks"
                                    label="Remarks"
                                    value={formData.remarks}
                                    onChange={handleChange}
                                    multiline
                                    rows={1}
                                />
                            </div>
                        </FormGrid>
                    </div>

                    {/* ── PO Info Banner ──────────────────────────────────────── */}
                    {selectedPO && (
                        <div className="mt-1.5 mb-1 rounded-md border border-border bg-card px-3 py-2 flex flex-wrap gap-3 items-start">
                            <div className="flex items-center gap-2 min-w-0">
                                <LocalShippingIcon sx={{ fontSize: 18, color: "text.secondary" }} />
                                <div>
                                    <p className="text-xs text-muted-foreground font-medium">Purchase Order</p>
                                    <p className="text-sm font-semibold flex items-center gap-1.5">
                                        {selectedPO.po_number || `PO #${selectedPO.id}`}
                                        {isImport ? <Badge variant="accent">Import</Badge> : null}
                                    </p>
                                </div>
                            </div>
                            {selectedPO.supplier?.supplier_name && (
                                <div className="min-w-0">
                                    <p className="text-xs text-muted-foreground font-medium">Supplier</p>
                                    <p className="text-sm font-semibold">{selectedPO.supplier.supplier_name}</p>
                                </div>
                            )}
                            {isImport && (
                                <>
                                    <div className="min-w-0">
                                        <p className="text-xs text-muted-foreground font-medium">Currency</p>
                                        <p className="text-sm font-semibold">{currencyCode}</p>
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs text-muted-foreground font-medium">FX (INR / 1 {currencyCode})</p>
                                        <p className="text-sm font-semibold">{exchangeRate}</p>
                                    </div>
                                </>
                            )}
                            {selectedPO.status && (
                                <div className="min-w-0">
                                    <p className="text-xs text-muted-foreground font-medium">PO Status</p>
                                    <span className="inline-flex items-center text-xs font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-800">
                                        {selectedPO.status}
                                    </span>
                                </div>
                            )}
                            {selectedPO.items?.length > 0 && (
                                <div className="min-w-0">
                                    <p className="text-xs text-muted-foreground font-medium">Line Items</p>
                                    <p className="text-sm font-semibold">{selectedPO.items.length}</p>
                                </div>
                            )}
                        </div>
                    )}

                    {isImport && (
                        <p className="mt-1 text-[11px] text-muted-foreground">
                            Import shipping, BOE, charges, and attachments are captured on the Approve page after this receipt is saved as Draft.
                        </p>
                    )}

                    {/* ── Items ──────────────────────────────────────────────── */}
                    <div className="w-full mt-1">
                        <div data-items-section>
                            {errors.items && (
                                <Alert severity="error" sx={{ mb: 1 }}>{errors.items}</Alert>
                            )}

                            {/* PO loading skeleton */}
                            {poLoading && (
                                <Box sx={{ mt: 0.5 }}>
                                    {[1, 2, 3].map((i) => (
                                        <Skeleton key={i} variant="rectangular" height={48} sx={{ mb: 1, borderRadius: 1 }} />
                                    ))}
                                </Box>
                            )}

                            {!poLoading && formData.items.length > 0 ? (
                                <>
                                    {/* ── Mobile cards (xs only) ────────────── */}
                                    <Box sx={{ display: { xs: "block", sm: "none" }, mt: 0.5 }}>
                                        {formData.items.map((item, index) => {
                                            const isSerial = isSerialItem(item);
                                            const isLot = item.tracking_type === "LOT" && !isSerial;
                                            const serialCount = (item.serials || []).length;
                                            const acceptedQty = item.accepted_quantity || 0;
                                            const isCardCollapsed = collapsedCardItems.has(index);
                                            const hasError = !!(
                                                errors[`item_${index}_received`] ||
                                                errors[`item_${index}_rejected`] ||
                                                errors[`item_${index}_serials`]
                                            );
                                            const serialStatus = isSerial
                                                ? getSerialLineStatus(serialCount, acceptedQty)
                                                : "empty";
                                            const serialComplete = serialStatus === "complete";
                                            const serialBorder =
                                                errors[`item_${index}_serials`] ? "error.main"
                                                    : serialStatus === "complete" ? "success.main"
                                                        : serialStatus === "over" ? "error.main"
                                                            : serialStatus === "pending" ? "warning.main"
                                                                : "divider";
                                            const serialBg =
                                                serialStatus === "complete" ? "success.50"
                                                    : serialStatus === "over" ? "error.50"
                                                        : serialStatus === "pending" ? "warning.50"
                                                            : "action.hover";

                                            return (
                                                <Card
                                                    key={index}
                                                    sx={{ mb: 1.5, border: 1, borderColor: hasError ? "error.main" : "divider" }}
                                                    variant="outlined"
                                                >
                                                    <Box
                                                        sx={{
                                                            display: "flex", alignItems: "center", gap: 1,
                                                            px: 1.5, py: 1.25, cursor: "pointer",
                                                            borderBottom: isCardCollapsed ? "none" : 1,
                                                            borderColor: "divider", minHeight: 48,
                                                        }}
                                                        onClick={() => toggleCardCollapse(index)}
                                                    >
                                                        <Box sx={{ flex: 1, minWidth: 0 }}>
                                                            <Typography variant="subtitle2" fontWeight={600} noWrap>
                                                                {index + 1}. {item.product_name}
                                                            </Typography>
                                                            {isCardCollapsed && (
                                                                <Typography variant="caption" color="text.secondary">
                                                                    Ordered {fmtQtyWithUom(item.ordered_quantity, item.measurement_unit)}
                                                                    {acceptedQty > 0 && ` · Accepted ${fmtQtyWithUom(acceptedQty, item.measurement_unit)}`}
                                                                    {isSerial && acceptedQty > 0 && ` · Serials ${serialCount}/${acceptedQty}`}
                                                                </Typography>
                                                            )}
                                                        </Box>
                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, flexShrink: 0 }}>
                                                            {isSerial && <Chip label="SERIAL" size="small" color="primary" sx={{ height: 18, fontSize: "0.6rem" }} />}
                                                            {isLot && <Chip label="LOT" size="small" color="secondary" sx={{ height: 18, fontSize: "0.6rem" }} />}
                                                            {hasError && <Chip label="!" size="small" color="error" sx={{ height: 18, fontSize: "0.6rem", minWidth: 18 }} />}
                                                            {isCardCollapsed ? <ExpandMoreIcon fontSize="small" color="action" /> : <ExpandLessIcon fontSize="small" color="action" />}
                                                        </Box>
                                                    </Box>

                                                    <Collapse in={!isCardCollapsed} timeout="auto" unmountOnExit>
                                                        <CardContent sx={{ p: 1.5, "&:last-child": { pb: 1.5 } }}>
                                                            {(() => {
                                                                const pendingQty = getItemPendingQty(item);
                                                                const cancelledQty = getItemCancelledQty(item);
                                                                return (
                                                                    <Box sx={{ display: "flex", gap: 3, mb: 1.5, flexWrap: "wrap" }}>
                                                                        {[
                                                                            { label: "Ordered", val: item.ordered_quantity },
                                                                            { label: "Pending", val: pendingQty },
                                                                            ...(cancelledQty > 0 ? [{ label: "Cancelled", val: cancelledQty }] : []),
                                                                            { label: "Accepted", val: acceptedQty, color: acceptedQty > 0 ? "success.main" : undefined },
                                                                        ].map(({ label, val, color }) => (
                                                                            <Box key={label}>
                                                                                <Typography variant="caption" color="text.secondary" display="block">{label}</Typography>
                                                                                <Typography variant="body2" fontWeight="medium" color={color}>
                                                                                    {fmtQtyWithUom(val, item.measurement_unit)}
                                                                                </Typography>
                                                                            </Box>
                                                                        ))}
                                                                    </Box>
                                                                );
                                                            })()}

                                                            <Input
                                                                type="number"
                                                                size="small"
                                                                label={item.measurement_unit ? `Received Qty (${item.measurement_unit})` : "Received Qty"}
                                                                fullWidth
                                                                value={item.received_quantity}
                                                                onChange={(e) => handleItemChange(index, "received_quantity", e.target.value)}
                                                                onBlur={() => handleReceivedQtyBlur(index)}
                                                                disabled={getItemPendingQty(item) <= 0 && (parseInt(item.received_quantity, 10) || 0) <= 0}
                                                                inputProps={{ min: 0, max: getItemPendingQty(item) }}
                                                                error={!!errors[`item_${index}_received`]}
                                                                helperText={errors[`item_${index}_received`]}
                                                                sx={{ mb: 1 }}
                                                            />

                                                            {isLot && (
                                                                <Input
                                                                    size="small"
                                                                    fullWidth
                                                                    label="Lot/Batch Number (Optional)"
                                                                    value={item.lot_number || ""}
                                                                    onChange={(e) => handleItemChange(index, "lot_number", e.target.value)}
                                                                />
                                                            )}

                                                            {isSerial && (acceptedQty > 0 || serialCount > 0) && (
                                                                <Box sx={{ mt: 1.25 }}>
                                                                    <Box
                                                                        sx={{
                                                                            display: "flex", alignItems: "center",
                                                                            justifyContent: "space-between",
                                                                            p: 1.25, borderRadius: 1.5, border: 1,
                                                                            borderColor: serialBorder,
                                                                            bgcolor: serialBg,
                                                                            cursor: "pointer", minHeight: 44,
                                                                        }}
                                                                        onClick={() => openSerialDialog(index)}
                                                                    >
                                                                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                                                                            <QrCodeScannerIcon fontSize="small" color="action" />
                                                                            <SerialStatusChip count={serialCount} qty={acceptedQty} />
                                                                        </Box>
                                                                        <Typography variant="caption" color="primary.main" fontWeight={600}>
                                                                            {serialComplete ? "✓ Done — Tap to edit" : "Tap to enter →"}
                                                                        </Typography>
                                                                    </Box>
                                                                    {errors[`item_${index}_serials`] && (
                                                                        <Box sx={{ mt: 0.5 }}>
                                                                            <FormHelperText error>
                                                                                {errors[`item_${index}_serials`]}
                                                                            </FormHelperText>
                                                                            {serialCount !== acceptedQty && serialCount > 0 && (
                                                                                <SerialMismatchFixLink
                                                                                    count={serialCount}
                                                                                    qty={acceptedQty}
                                                                                    onSetQty={() => handleSyncQtyToSerials(index)}
                                                                                />
                                                                            )}
                                                                        </Box>
                                                                    )}
                                                                </Box>
                                                            )}
                                                        </CardContent>
                                                    </Collapse>
                                                </Card>
                                            );
                                        })}
                                    </Box>

                                    {/* ── Desktop table (sm+) ─────────────────── */}
                                    <Box sx={{ display: { xs: "none", sm: "block" } }}>
                                        <TableContainer component={Paper} variant="outlined" sx={{ mt: 0.5 }}>
                                            <Table size="small">
                                                <TableHead>
                                                    <TableRow sx={{ bgcolor: "action.hover" }}>
                                                        <TableCell sx={{ fontWeight: 700, fontSize: "0.75rem", py: 0.75 }}>#</TableCell>
                                                        <TableCell sx={{ fontWeight: 700, fontSize: "0.75rem", py: 0.75 }}>Product</TableCell>
                                                        <TableCell sx={{ fontWeight: 700, fontSize: "0.75rem", py: 0.75 }}>UOM</TableCell>
                                                        <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.75rem", py: 0.75 }}>Ordered</TableCell>
                                                        <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.75rem", py: 0.75 }}>Can</TableCell>
                                                        <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.75rem", py: 0.75 }}>Pending</TableCell>
                                                        <TableCell sx={{ fontWeight: 700, fontSize: "0.75rem", py: 0.75, minWidth: 100 }}>Received</TableCell>
                                                        <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.75rem", py: 0.75 }}>Accepted</TableCell>
                                                        {isImport && (
                                                            <TableCell align="right" sx={{ fontWeight: 700, fontSize: "0.75rem", py: 0.75 }}>
                                                                Rate ({currencyCode} / INR)
                                                            </TableCell>
                                                        )}
                                                        <TableCell sx={{ fontWeight: 700, fontSize: "0.75rem", py: 0.75 }}>Tracking / Serials</TableCell>
                                                    </TableRow>
                                                </TableHead>
                                                <TableBody>
                                                    {formData.items.map((item, index) => {
                                                        const isSerial = isSerialItem(item);
                                                        const isLot = item.tracking_type === "LOT" && !isSerial;
                                                        const serialCount = (item.serials || []).length;
                                                        const acceptedQty = item.accepted_quantity || 0;
                                                        const serialStatus = isSerial
                                                            ? getSerialLineStatus(serialCount, acceptedQty)
                                                            : "empty";
                                                        const serialComplete = serialStatus === "complete";
                                                        const pendingQty = getItemPendingQty(item);
                                                        const cancelledQty = getItemCancelledQty(item);
                                                        const lineClosed = pendingQty <= 0 && (parseInt(item.received_quantity, 10) || 0) <= 0;
                                                        const canOpenSerial = acceptedQty > 0 || serialCount > 0;
                                                        const tableSerialBorder =
                                                            errors[`item_${index}_serials`] ? "error.main"
                                                                : serialStatus === "complete" ? "success.main"
                                                                    : serialStatus === "over" ? "error.main"
                                                                        : serialStatus === "pending" ? "warning.main"
                                                                            : acceptedQty > 0 ? "primary.main" : "divider";
                                                        const tableSerialBg =
                                                            serialStatus === "complete" ? "success.50"
                                                                : serialStatus === "over" ? "error.50"
                                                                    : serialStatus === "pending" ? "warning.50"
                                                                        : acceptedQty > 0 ? "primary.50" : "transparent";

                                                        return (
                                                            <TableRow
                                                                key={index}
                                                                sx={{ "&:nth-of-type(odd)": { bgcolor: "action.hover" } }}
                                                            >
                                                                <TableCell sx={{ color: "text.secondary", fontSize: "0.78rem", py: 0.5 }}>
                                                                    {index + 1}
                                                                </TableCell>
                                                                <TableCell sx={{ py: 0.5 }}>
                                                                    <Typography variant="body2" fontWeight={500}>
                                                                        {item.product_name}
                                                                    </Typography>
                                                                    <Box sx={{ display: "flex", gap: 0.5, mt: 0.25, flexWrap: "wrap" }}>
                                                                        {isSerial && <Chip label="SERIAL" size="small" color="primary" sx={{ height: 16, fontSize: "0.6rem" }} />}
                                                                        {isLot && <Chip label="LOT" size="small" color="secondary" sx={{ height: 16, fontSize: "0.6rem" }} />}
                                                                    </Box>
                                                                </TableCell>
                                                                <TableCell sx={{ fontSize: "0.78rem", py: 0.5 }}>{item.measurement_unit || "—"}</TableCell>
                                                                <TableCell align="right" sx={{ fontSize: "0.82rem", py: 0.5 }}>{fmtQtyWithUom(item.ordered_quantity, item.measurement_unit)}</TableCell>
                                                                <TableCell align="right" sx={{ fontSize: "0.82rem", py: 0.5 }}>{fmtQtyWithUom(cancelledQty, item.measurement_unit)}</TableCell>
                                                                <TableCell align="right" sx={{ fontSize: "0.82rem", fontWeight: 600, py: 0.5 }}>{fmtQtyWithUom(pendingQty, item.measurement_unit)}</TableCell>
                                                                <TableCell sx={{ py: 0.5 }}>
                                                                    <Input
                                                                        type="number"
                                                                        size="small"
                                                                        fullWidth
                                                                        value={item.received_quantity}
                                                                        onChange={(e) => handleItemChange(index, "received_quantity", e.target.value)}
                                                                        onBlur={() => handleReceivedQtyBlur(index)}
                                                                        disabled={lineClosed}
                                                                        inputProps={{ min: 0, max: pendingQty }}
                                                                        error={!!errors[`item_${index}_received`]}
                                                                        helperText={errors[`item_${index}_received`]}
                                                                    />
                                                                </TableCell>
                                                                <TableCell align="right" sx={{ py: 0.5 }}>
                                                                    <Typography
                                                                        variant="body2"
                                                                        fontWeight={700}
                                                                        color={acceptedQty > 0 ? "success.main" : "text.secondary"}
                                                                    >
                                                                        {fmtQtyWithUom(acceptedQty, item.measurement_unit)}
                                                                    </Typography>
                                                                    {errors[`item_${index}_accepted`] && (
                                                                        <FormHelperText error>{errors[`item_${index}_accepted`]}</FormHelperText>
                                                                    )}
                                                                </TableCell>
                                                                {isImport && (
                                                                    <TableCell align="right" sx={{ py: 0.5, fontSize: "0.75rem" }}>
                                                                        <div>{currencyCode} {Number(item.rate_fc || 0).toFixed(2)}</div>
                                                                        <div className="text-muted-foreground">₹{Number((item.rate_inr_po ?? item.rate) || 0).toFixed(2)}</div>
                                                                    </TableCell>
                                                                )}
                                                                <TableCell sx={{ py: 0.5 }}>
                                                                    {isSerial ? (
                                                                        <Box>
                                                                            <Tooltip title={serialComplete ? "All serials entered — click to edit" : "Click to enter serial numbers"}>
                                                                                <Box
                                                                                    sx={{
                                                                                        display: "inline-flex", alignItems: "center", gap: 0.75,
                                                                                        px: 1.25, py: 0.5, borderRadius: 1.5,
                                                                                        border: 1,
                                                                                        borderColor: tableSerialBorder,
                                                                                        bgcolor: tableSerialBg,
                                                                                        cursor: canOpenSerial ? "pointer" : "default",
                                                                                        transition: "all 0.15s",
                                                                                        "&:hover": canOpenSerial ? { opacity: 0.8 } : {},
                                                                                    }}
                                                                                    onClick={() => canOpenSerial && openSerialDialog(index)}
                                                                                >
                                                                                    <QrCodeScannerIcon sx={{ fontSize: 14, color: canOpenSerial ? "primary.main" : "text.disabled" }} />
                                                                                    <SerialStatusChip count={serialCount} qty={acceptedQty} />
                                                                                </Box>
                                                                            </Tooltip>
                                                                            {errors[`item_${index}_serials`] && (
                                                                                <Box sx={{ mt: 0.25 }}>
                                                                                    <FormHelperText error>
                                                                                        {errors[`item_${index}_serials`]}
                                                                                    </FormHelperText>
                                                                                    {serialCount !== acceptedQty && serialCount > 0 && (
                                                                                        <SerialMismatchFixLink
                                                                                            count={serialCount}
                                                                                            qty={acceptedQty}
                                                                                            onSetQty={() => handleSyncQtyToSerials(index)}
                                                                                        />
                                                                                    )}
                                                                                </Box>
                                                                            )}
                                                                        </Box>
                                                                    ) : isLot ? (
                                                                        <Input
                                                                            size="small"
                                                                            fullWidth
                                                                            placeholder="Lot/Batch No. (Optional)"
                                                                            value={item.lot_number || ""}
                                                                            onChange={(e) => handleItemChange(index, "lot_number", e.target.value)}
                                                                        />
                                                                    ) : (
                                                                        <Typography variant="caption" color="text.disabled">N/A</Typography>
                                                                    )}
                                                                </TableCell>
                                                            </TableRow>
                                                        );
                                                    })}
                                                </TableBody>
                                            </Table>
                                        </TableContainer>
                                    </Box>
                                </>
                            ) : !poLoading && formData.items.length === 0 ? (
                                <Alert severity="info" sx={{ mt: 1 }} icon={<InventoryIcon />}>
                                    Select a Purchase Order above to load items for this receipt.
                                </Alert>
                            ) : null}
                        </div>
                    </div>

                    {/* ── Summary Stats Bar ───────────────────────────────────── */}
                    {formData.items.length > 0 && (
                        <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                            {[
                                { label: "Line Items", value: receivedLineCount, color: "#6366f1" },
                                { label: "Total Ordered", value: totals.ordered, color: "#64748b" },
                                { label: "This Receipt", value: totals.received, color: "#0ea5e9" },
                                { label: "Accepted", value: totals.accepted, color: "#22c55e" },
                                { label: "Balance Pending", value: Math.max(0, totals.pending - totals.received), color: totals.pending - totals.received > 0 ? "#f59e0b" : "#22c55e" },
                            ].map(({ label, value, color }) => (
                                <div
                                    key={label}
                                    className="relative overflow-hidden rounded-md border border-border bg-card px-2.5 py-2 pl-3"
                                    style={{ borderLeft: `3px solid ${color}` }}
                                >
                                    <p className="text-[10px] text-muted-foreground font-medium leading-none mb-0.5">{label}</p>
                                    <p className="text-lg font-bold leading-none" style={{ color }}>{value}</p>
                                </div>
                            ))}
                        </div>
                    )}
                </Box>

                <FormActions>
                    {onCancel && (
                        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={loading}>
                            Cancel
                        </Button>
                    )}
                    <LoadingButton
                        type="submit"
                        size="sm"
                        loading={loading}
                        className="min-w-[140px]"
                        disabled={!canTransact || managedWarehousesLoading}
                    >
                        {defaultValues?.id ? "Update Receipt" : "Create Receipt"}
                    </LoadingButton>
                </FormActions>
            </FormContainer>

            {/* Serial Entry Dialog — isolated, parent never re-renders during scan */}
            <SerialEntryDialog
                open={serialDialogIndex != null}
                item={activeSerialItem}
                initialSerials={activeSerialInitial}
                onDone={handleSerialDialogDone}
                onClose={() => setSerialDialogIndex(null)}
                onGrowQty={handleSerialGrowQty}
                onValidateSerials={poInwardService.validateSerials}
                poInwardId={defaultValues?.id ?? null}
            />
        </Box>
    );
}
