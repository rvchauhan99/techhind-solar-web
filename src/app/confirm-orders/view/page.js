"use client";

import { useEffect, useState, useCallback, useRef, useMemo, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
    Box,
    Typography,
    CircularProgress,
    Alert,
    Grid,
    Paper,
    Tabs,
    Tab,
    Chip,
    Divider,
    Button,
    Stack,
    IconButton,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Drawer,
} from "@mui/material";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CancelIcon from "@mui/icons-material/Cancel";
import EventIcon from "@mui/icons-material/Event";
import HelpIcon from "@mui/icons-material/Help";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import confirmOrdersService from "@/services/confirmOrdersService";
import orderDocumentsService from "@/services/orderDocumentsService";
import moment from "moment";
import Input from "@/components/common/Input";
import AutocompleteField from "@/components/common/AutocompleteField";
import EstimateGenerated from "../components/EstimateGenerated";
import EstimatePaid from "../components/EstimatePaid";
import Planner from "../components/Planner";
import ChallanTabs from "./components/ChallanTabs";
import NewChallanForm from "./components/NewChallanForm";
import PreviousChallans from "./components/PreviousChallans";
import Fabrication from "../components/Fabrication";
import AssignFabricatorAndInstaller from "@/app/confirm-orders/components/AssignFabricatorAndInstaller";
import Installation from "../components/Installation";
import NetMeterApplyTabs from "./components/NetMeterApplyTabs";
import NetMeterInstalled from "../components/NetMeterInstalled";
import SubsidyClaim from "../components/SubsidyClaim";
import SubsidyDisbursed from "../components/SubsidyDisbursed";
import { COMPACT_SECTION_HEADER_CLASS } from "@/utils/formConstants";
import { toastError, toastSuccess } from "@/utils/toast";
import CustomerProjectDetails from "./components/CustomerProjectDetails";
import orderService from "@/services/orderService";
import QuotationDetailsDrawer from "@/components/common/QuotationDetailsDrawer";
import mastersService, { getReferenceOptionsSearch } from "@/services/mastersService";
import { useAuth } from "@/hooks/useAuth";
import { useBasePriceEnabled } from "@/hooks/useBasePriceEnabled";
import { formatOrderProjectCommission } from "@/utils/projectCommission";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import { RBAC_CONFIG_KEYS } from "@/lib/platformRoleAccess";
import CloseIcon from "@mui/icons-material/Close";
import {
    getOrderOutstandingAmount,
    getOrderReceivedAmount,
} from "@/utils/orderPaymentSummary";
import { formatRupeesInteger } from "@/utils/orderFormatters";
import { getOrderCancelEligibility } from "@/utils/orderCancelEligibility";
import { usePageHeader } from "@/components/layout/nav/NavContext";

const getUserOptionLabel = (opt) =>
    opt?.name ?? opt?.label ?? opt?.username ?? (opt?.id != null ? String(opt.id) : "");

const isHandledByChangeApplied = (updated, selectedId, priorId) => {
    if (!updated || updated.reassignment_noop) return false;
    const persistedId = Number(updated.handledBy?.id ?? updated.handled_by);
    const selected = Number(selectedId);
    const prior = Number(priorId);
    return Number.isFinite(persistedId) && persistedId === selected && persistedId !== prior;
};

const getValidationStatusMeta = (status) => {
    const s = String(status || "").toLowerCase();
    if (s === "approved") return { label: "Approved", color: "success" };
    if (s === "rejected") return { label: "Rejected", color: "error" };
    if (s === "pending") return { label: "Pending", color: "warning" };
    return { label: "-", color: "default" };
};

// In-flight fetch cache: reuse same promise when effect runs twice (e.g. React Strict Mode)
const inFlightFetchByOrderId = new Map();

/** Pure fetch: returns { data, docs } or throws. No React state. */
async function fetchOrderDataRaw(orderId) {
    const [orderRes, docsRes] = await Promise.all([
        confirmOrdersService.getOrderById(orderId),
        orderDocumentsService.getOrderDocuments({ order_id: orderId, limit: 1000 })
    ]);
    const data = orderRes?.result || orderRes;
    const docs = docsRes?.result?.data || docsRes?.data || [];
    return { data, docs };
}

function resolveOrderDocTypeLabel(docType, masterTypes = []) {
    if (!docType) return "";
    const str = String(docType);
    const found = Array.isArray(masterTypes)
        ? masterTypes.find((t) => String(t?.type || "") === str)
        : null;
    if (found?.type) return found.type;
    return str;
}

// --- Constants ---

const STAGES = [
    { key: "estimate_generated", label: "Estimate Generated" },
    { key: "estimate_paid", label: "Estimate Paid" },
    { key: "planner", label: "Planner" },
    { key: "delivery", label: "Delivery" },
    { key: "assign_fabricator_and_installer", label: "Assign Fabricator & Installer" },
    { key: "fabrication", label: "Fabrication" },
    { key: "installation", label: "Installation" },
    { key: "netmeter_apply", label: "Netmeter Apply" },
    { key: "netmeter_installed", label: "Netmeter Installed" },
    { key: "subsidy_claim", label: "Subsidy Claim" },
    { key: "subsidy_disbursed", label: "Subsidy Disbursed" },
];

const STAGE_WITHOUT_SUBSIDY_KEYS = new Set(["subsidy_claim", "subsidy_disbursed"]);
const DEFAULT_STAGE_STATUS = {
    estimate_generated: "pending",
    estimate_paid: "locked",
    planner: "locked",
    delivery: "locked",
    assign_fabricator_and_installer: "locked",
    fabrication: "locked",
    installation: "locked",
    netmeter_apply: "locked",
    netmeter_installed: "locked",
    subsidy_claim: "locked",
    subsidy_disbursed: "locked",
};

const getVisibleStages = (stagesStatus) => {
    const hasStagesObject = stagesStatus && typeof stagesStatus === "object" && !Array.isArray(stagesStatus);
    if (!hasStagesObject) return STAGES;
    const hasSubsidyStages =
        Object.prototype.hasOwnProperty.call(stagesStatus, "subsidy_claim") ||
        Object.prototype.hasOwnProperty.call(stagesStatus, "subsidy_disbursed");
    if (hasSubsidyStages) return STAGES;
    return STAGES.filter((stage) => !STAGE_WITHOUT_SUBSIDY_KEYS.has(stage.key));
};

// --- Components ---

function TabPanel({ children, value, index, stageKey }) {
    const noTabPadding = stageKey === "delivery" || stageKey === "installation";
    return (
        <div hidden={value !== index} style={{ padding: noTabPadding ? "0" : "10px 0" }}>
            {value === index && children}
        </div>
    );
}

const PipelineStages = ({ currentStageKey, stages = STAGES, stagesStatus = {}, onStageClick }) => {
    const getIcon = (status) => {
        if (status === "completed") return <CheckCircleIcon color="success" />;
        if (status === "pending") return <EventIcon color="error" />;
        if (status === "locked") return <CancelIcon color="error" />;
        return <HelpIcon color="disabled" />;
    };

    return (
        <Paper elevation={0} sx={{ borderBottom: 1, borderColor: "divider", overflowX: "auto", mb: 2 }} className="rounded-lg border border-border">
            <Stack direction="row" spacing={0} sx={{ minWidth: "1200px" }}>
                {stages.map((stage, index) => {
                    const status = stagesStatus[stage.key] || (index === 0 ? "pending" : "locked");
                    const isActive = currentStageKey === stage.key;
                    const currentStageIndex = stages.findIndex(s => s.key === currentStageKey);
                    const isLocked = status === "locked" && index > currentStageIndex;

                    return (
                        <Box
                            key={stage.key}
                            sx={{
                                flex: 1,
                                textAlign: "center",
                                py: 1,
                                borderRight: index < stages.length - 1 ? 1 : 0,
                                borderColor: "divider",
                                bgcolor: isActive ? "action.hover" : "transparent",
                                position: "relative",
                                cursor: isLocked ? "not-allowed" : "pointer",
                                opacity: (isLocked && !isActive) ? 0.6 : 1,
                                "&:hover": { bgcolor: isLocked ? "transparent" : "action.hover" }
                            }}
                            onClick={() => !isLocked && onStageClick(index)}
                        >
                            <Typography variant="caption" display="block" sx={{ fontWeight: isActive ? "bold" : "normal", height: "30px", px: 0.5 }}>
                                {stage.label}
                            </Typography>
                            <Box sx={{ mt: 0.5 }}>
                                {isActive ? (
                                    <Chip label="Current" size="small" color="warning" sx={{ height: "20px", fontSize: "10px" }} />
                                ) : (
                                    getIcon(status)
                                )}
                            </Box>
                        </Box>
                    );
                })}
            </Stack>
        </Paper>
    );
};

/** One line: order number, customer, mobile. The mobile wraps out of the fixed height when it does not fit. */
const OrderIdentity = ({ order }) => (
    <Box sx={{ flex: "1 1 240px", minWidth: 0, height: 24, lineHeight: "24px", overflow: "hidden", display: "flex", flexWrap: "wrap", columnGap: 2 }}>
        <Typography
            noWrap
            title={order?.customer_name || undefined}
            sx={{ maxWidth: "100%", fontSize: "0.95rem", fontWeight: 600, lineHeight: "24px" }}
        >
            <Box component="span" sx={{ color: "primary.main", mr: 1.5 }}>{order?.order_number || "-"}</Box>
            {order?.customer_name || "-"}
        </Typography>
        {order?.mobile_number ? (
            <Typography
                component="a"
                href={`tel:${order.mobile_number}`}
                noWrap
                sx={{ fontSize: "0.9rem", lineHeight: "24px", color: "text.secondary", "&:hover": { textDecoration: "underline" } }}
            >
                {order.mobile_number}
            </Typography>
        ) : null}
    </Box>
);

// --- Main Page ---

export default function ConfirmedOrderViewPage() {
    return (
        <ProtectedRoute>
            <Suspense fallback={<CircularProgress />}>
                <ConfirmedOrderViewPageContent />
            </Suspense>
        </ProtectedRoute>
    );
}

function ConfirmedOrderViewPageContent() {
    const router = useRouter();
    const { enabled: basePriceEnabled } = useBasePriceEnabled();
    const searchParams = useSearchParams();
    const orderId = searchParams.get("id");
    const { user } = useAuth();
    const canChangeHandledBy = useRoleAccess(RBAC_CONFIG_KEYS.CONFIRM_ORDERS_CHANGE_HANDLED_BY);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [orderData, setOrderData] = useState(null);
    // Record title + back link live in the global top bar.
    usePageHeader({
        crumb: orderData ? `Confirmed Order - ${orderData.order_number || "N/A"}` : undefined,
        backHref: "/confirm-orders",
        backLabel: "Confirmed Orders",
    });
    const [orderDocuments, setOrderDocuments] = useState([]);
    const [tabValue, setTabValue] = useState(0);
    const mountedRef = useRef(true);
    const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
    const [cancelReasonId, setCancelReasonId] = useState("");
    const [cancelRemarks, setCancelRemarks] = useState("");
    const [cancelReasonOptions, setCancelReasonOptions] = useState([]);
    const [cancelReasonLoading, setCancelReasonLoading] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [quotationDrawerOpen, setQuotationDrawerOpen] = useState(false);
    const [changeHandledByOpen, setChangeHandledByOpen] = useState(false);
    const [selectedHandledByUser, setSelectedHandledByUser] = useState(null);
    const [hasExplicitHandledBySelection, setHasExplicitHandledBySelection] = useState(false);
    const [reassignReason, setReassignReason] = useState("");
    const [reassigning, setReassigning] = useState(false);
    const [detailsDrawerOpen, setDetailsDrawerOpen] = useState(false);

    const fetchOrderData = useCallback(async () => {
        if (!orderId) {
            setError("Order ID is required");
            setLoading(false);
            return;
        }
        inFlightFetchByOrderId.delete(orderId);
        setLoading(true);
        setError(null);
        try {
            const result = await fetchOrderDataRaw(orderId);
            setOrderData(result.data);
            setOrderDocuments(result.docs);
            setError(null);
        } catch (err) {
            console.error("Failed to fetch order details:", err);
            const msg = err?.response?.data?.message || err?.message || "Failed to load order data";
            setError(msg);
            toastError(msg);
        } finally {
            setLoading(false);
        }
    }, [orderId]);
    useEffect(() => {
        mountedRef.current = true;
        if (!orderId) {
            setError("Order ID is required");
            setLoading(false);
            return () => { mountedRef.current = false; };
        }
        setLoading(true);
        setError(null);
        let promise = inFlightFetchByOrderId.get(orderId);
        if (!promise) {
            promise = fetchOrderDataRaw(orderId);
            inFlightFetchByOrderId.set(orderId, promise);
            promise.finally(() => inFlightFetchByOrderId.delete(orderId));
        }
        promise
            .then((result) => {
                if (mountedRef.current) {
                    setOrderData(result.data);
                    setOrderDocuments(result.docs);
                    setError(null);
                }
            })
            .catch((err) => {
                console.error("Failed to fetch order details:", err);
                if (mountedRef.current) {
                    const msg = err?.response?.data?.message || err?.message || "Failed to load order data";
                    setError(msg);
                    toastError(msg);
                }
            })
            .finally(() => {
                if (mountedRef.current) setLoading(false);
            });
        return () => {
            mountedRef.current = false;
        };
    }, [orderId]);

    const handleTabChange = (event, newValue) => {
        setTabValue(newValue);
    };

    const calculateOrderDetailHeight = () => {
        // Pipeline + toolbar + main padding; dvh for mobile; taller tab panel
        return `calc(100dvh - 108px)`;
    };

    const cancelEligibility = getOrderCancelEligibility(orderData);

    const handleOpenCancelDialog = async () => {
        setCancelReasonId("");
        setCancelRemarks("");
        setCancelDialogOpen(true);
        try {
            setCancelReasonLoading(true);
            const options = await mastersService.getReferenceOptionsSearch("reason.model", {
                reason_type: "order_cancellation",
                is_active: true,
            });
            setCancelReasonOptions(Array.isArray(options) ? options : []);
        } catch (err) {
            console.error("Failed to load cancellation reasons:", err);
            toastError("Failed to load cancellation reasons");
        } finally {
            setCancelReasonLoading(false);
        }
    };

    const handleConfirmCancel = async () => {
        if (!orderId) return;
        if (!cancelReasonId) {
            toastError("Please select a cancellation reason");
            return;
        }
        try {
            setCancelling(true);
            const selectedReason = cancelReasonOptions.find((o) => o.id == cancelReasonId);
            await orderService.cancelOrder(orderId, {
                cancellation_reason_id: cancelReasonId,
                cancellation_reason: selectedReason?.label || selectedReason?.reason || "",
                cancellation_remarks: cancelRemarks?.trim() || undefined,
            });
            toastSuccess("Order cancelled successfully");
            setCancelDialogOpen(false);
            router.push("/confirm-orders");
        } catch (err) {
            console.error("Failed to cancel order:", err);
            const msg = err?.response?.data?.message || err?.message || "Failed to cancel order";
            toastError(msg);
        } finally {
            setCancelling(false);
        }
    };

    const openChangeHandledByDialog = useCallback(() => {
        if (!orderData?.id) return;
        setSelectedHandledByUser(
            orderData.handled_by != null ? { id: Number(orderData.handled_by) } : null
        );
        setHasExplicitHandledBySelection(false);
        setReassignReason("");
        setChangeHandledByOpen(true);
    }, [orderData]);

    const closeChangeHandledByDialog = useCallback(() => {
        if (reassigning) return;
        setChangeHandledByOpen(false);
        setSelectedHandledByUser(null);
        setHasExplicitHandledBySelection(false);
        setReassignReason("");
    }, [reassigning]);

    const submitChangeHandledBy = useCallback(async () => {
        if (!orderData?.id || !selectedHandledByUser?.id) return;
        if (!hasExplicitHandledBySelection) {
            toastError("Please select a user from the dropdown list");
            return;
        }
        if (Number(selectedHandledByUser.id) === Number(orderData.handled_by)) {
            toastError("Please select a different user");
            return;
        }
        const priorHandledBy = Number(orderData.handled_by);
        try {
            setReassigning(true);
            const response = await confirmOrdersService.changeHandledBy(orderData.id, {
                handled_by: selectedHandledByUser.id,
                reason: reassignReason?.trim() || undefined,
            });
            const updated = response?.result || response;
            if (!isHandledByChangeApplied(updated, selectedHandledByUser.id, priorHandledBy)) {
                toastError(
                    updated?.message ||
                        "Handled By was not changed. Please select a different user from the dropdown."
                );
                return;
            }
            const newHandledBy = updated?.handled_by ?? selectedHandledByUser.id;
            const newHandledByName =
                updated?.handled_by_name ?? updated?.handledBy?.name ?? getUserOptionLabel(selectedHandledByUser);
            setOrderData((prev) =>
                prev
                    ? {
                          ...prev,
                          handled_by: newHandledBy,
                          handled_by_name: newHandledByName,
                      }
                    : prev
            );
            toastSuccess("Handled By updated successfully");
            closeChangeHandledByDialog();
            await fetchOrderData();
        } catch (err) {
            toastError(err?.response?.data?.message || "Failed to update Handled By");
        } finally {
            setReassigning(false);
        }
    }, [
        orderData,
        selectedHandledByUser,
        hasExplicitHandledBySelection,
        reassignReason,
        closeChangeHandledByDialog,
        fetchOrderData,
    ]);

    const pipelineStages = useMemo(() => orderData?.stages || DEFAULT_STAGE_STATUS, [orderData?.stages]);
    const visibleStages = useMemo(() => getVisibleStages(pipelineStages), [pipelineStages]);
    const currentStageKey = orderData?.current_stage_key;
    useEffect(() => {
        if (!visibleStages.length) return;
        const currentIndex = visibleStages.findIndex((s) => s.key === currentStageKey);
        if (currentIndex !== -1) {
            setTabValue(currentIndex);
        }
    }, [currentStageKey, visibleStages]);

    useEffect(() => {
        if (!visibleStages.length) return;
        setTabValue((prev) => (prev >= visibleStages.length ? 0 : prev));
    }, [visibleStages.length]);

    if (loading) {
        return (
            <Box display="flex" justifyContent="center" alignItems="center" minHeight="60vh">
                <CircularProgress />
            </Box>
        );
    }

    if (error) {
        return (
            <Alert severity="error">{error}</Alert>
        );
    }

    const totalReceivedAmount = getOrderReceivedAmount(orderData);
    const outstandingAmount = getOrderOutstandingAmount(orderData);
    const renderOrderDetailsSidebar = () => (
        <Paper sx={{ p: 1.5, height: "100%", overflowY: "auto" }} elevation={0} className="border border-border rounded-lg">
            <CustomerProjectDetails orderData={orderData} />

            {orderData?.bom_snapshot?.length > 0 && (
                <>
                    <div className={COMPACT_SECTION_HEADER_CLASS}>Scope (BOM)</div>
                    <Box mt={2} mb={2} sx={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", fontSize: "0.75rem", borderCollapse: "collapse" }}>
                            <thead>
                                <tr style={{ borderBottom: "1px solid #e0e0e0" }}>
                                    <th style={{ textAlign: "left", padding: "4px 6px" }}>#</th>
                                    <th style={{ textAlign: "left", padding: "4px 6px" }}>Product</th>
                                    <th style={{ textAlign: "left", padding: "4px 6px" }}>Type</th>
                                    <th style={{ textAlign: "left", padding: "4px 6px" }}>Make</th>
                                    <th style={{ textAlign: "left", padding: "4px 6px" }}>Qty</th>
                                </tr>
                            </thead>
                            <tbody>
                                {orderData.bom_snapshot.map((line, idx) => {
                                    const p = line.product_snapshot || line;
                                    const originalId = Number(line.original_product_id ?? line.product_id);
                                    const isSubstituted =
                                        Number.isFinite(originalId) &&
                                        Number(line.product_id) !== originalId;
                                    return (
                                        <tr key={idx} style={{ borderBottom: "1px solid #eee" }}>
                                            <td style={{ padding: "4px 6px" }}>{idx + 1}</td>
                                            <td style={{ padding: "4px 6px" }}>
                                                {p?.product_name ?? "-"}
                                                {isSubstituted && (
                                                    <span className="ml-1 text-[10px] font-medium text-amber-700">Subst.</span>
                                                )}
                                            </td>
                                            <td style={{ padding: "4px 6px" }}>{p?.product_type_name ?? "-"}</td>
                                            <td style={{ padding: "4px 6px" }}>{p?.product_make_name ?? "-"}</td>
                                            <td style={{ padding: "4px 6px" }}>{line.quantity ?? "-"}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </Box>
                </>
            )}

            <div className={COMPACT_SECTION_HEADER_CLASS}>Payment Details</div>
            <Box mt={2} mb={2}>
                <Typography variant="body2" color="text.secondary">Payment Mode:</Typography>
                <Typography variant="body1" fontWeight="bold">{orderData?.payment_type || orderData?.loan_type_name || "N/A"}</Typography>

                {orderData?.estimate_paid_by && (
                    <>
                        <Typography variant="body2" color="text.secondary" mt={2}>Paid By:</Typography>
                        <Typography variant="body1" fontWeight="bold">
                            {orderData.estimate_paid_by === "customer" ? "Customer" : orderData.estimate_paid_by === "company" ? "Company" : orderData.estimate_paid_by}
                        </Typography>
                    </>
                )}

                <Typography variant="body2" color="text.secondary" mt={2}>Total Payable:</Typography>
                <Typography variant="body1" fontWeight="bold">
                    Rs. {formatRupeesInteger(orderData?.project_cost)}
                </Typography>

                {basePriceEnabled && orderData?.base_total_value != null && (
                    <>
                        <Typography variant="body2" color="text.secondary" mt={2}>Base Price:</Typography>
                        <Typography variant="body1" fontWeight="bold">
                            Rs. {formatRupeesInteger(orderData?.base_total_value)}
                        </Typography>
                    </>
                )}

                {basePriceEnabled && formatOrderProjectCommission(orderData) && (
                    <>
                        <Typography variant="body2" color="text.secondary" mt={2}>Project Commission:</Typography>
                        <Typography variant="body1" fontWeight="bold" color="success.dark">
                            {formatOrderProjectCommission(orderData)}
                        </Typography>
                    </>
                )}

                <Typography variant="body2" color="text.secondary" mt={2}>Received:</Typography>
                <Typography variant="body1" fontWeight="bold">
                    Rs. {formatRupeesInteger(totalReceivedAmount)}
                </Typography>

                <Typography variant="body2" color="text.secondary" mt={2}>Outstanding:</Typography>
                <Typography
                    variant="h6"
                    fontWeight="bold"
                    color="white"
                    bgcolor="error.main"
                    px={1}
                    py={0.5}
                    borderRadius={0.5}
                    mt={1}
                >
                    Rs. {formatRupeesInteger(outstandingAmount)}
                </Typography>
            </Box>

            <div className={COMPACT_SECTION_HEADER_CLASS}>Third-Party Audit</div>
            <Box mt={1} mb={1}>
                <Typography variant="body2" color="text.secondary">Audited:</Typography>
                <Typography variant="body1" fontWeight="bold">
                    {orderData?.third_party_audited ? "Yes" : "No"}
                </Typography>
                <Typography variant="body2" color="text.secondary" mt={1}>Auditor:</Typography>
                <Typography variant="body1" fontWeight="bold">
                    {orderData?.third_party_auditor_name || "—"}
                </Typography>
                <Typography variant="body2" color="text.secondary" mt={1}>Audited At:</Typography>
                <Typography variant="body1" fontWeight="bold">
                    {orderData?.third_party_audit_at
                        ? moment(orderData.third_party_audit_at).format("DD-MM-YYYY HH:mm")
                        : "—"}
                </Typography>
            </Box>

            <Divider sx={{ my: 1 }} />
            <div className={COMPACT_SECTION_HEADER_CLASS}>Uploaded Documents</div>
            <Box mt={1} mb={1} sx={{ overflowX: "auto" }}>
                <table style={{ width: "100%", fontSize: "0.75rem", borderCollapse: "collapse" }}>
                    <thead>
                        <tr style={{ borderBottom: "1px solid #e0e0e0" }}>
                            <th style={{ textAlign: "left", padding: "4px 6px" }}>Type</th>
                            <th style={{ textAlign: "left", padding: "4px 6px" }}>Status</th>
                            <th style={{ textAlign: "left", padding: "4px 6px" }}>Date</th>
                        </tr>
                    </thead>
                    <tbody>
                        {(orderDocuments || []).length === 0 ? (
                            <tr>
                                <td style={{ padding: "4px 6px" }} colSpan={3}>No documents</td>
                            </tr>
                        ) : (
                            (orderDocuments || []).slice(0, 10).map((doc) => {
                                const meta = getValidationStatusMeta(doc?.validation_status);
                                return (
                                    <tr key={doc.id} style={{ borderBottom: "1px solid #eee" }}>
                                        <td style={{ padding: "4px 6px" }}>{resolveOrderDocTypeLabel(doc?.doc_type)}</td>
                                        <td style={{ padding: "4px 6px" }}>
                                            {meta.label === "-" ? "-" : <Chip size="small" label={meta.label} color={meta.color} />}
                                        </td>
                                        <td style={{ padding: "4px 6px" }}>
                                            {doc?.created_at ? moment(doc.created_at).format("DD-MM-YYYY") : "-"}
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </Box>
        </Paper>
    );

    const renderStagePanel = (stageKey) => {
        switch (stageKey) {
            case "estimate_generated":
                return (
                    <EstimateGenerated
                        orderId={orderId}
                        orderData={orderData}
                        orderDocuments={orderDocuments}
                        onSuccess={fetchOrderData}
                    />
                );
            case "estimate_paid":
                return (
                    <EstimatePaid
                        orderId={orderId}
                        orderData={orderData}
                        orderDocuments={orderDocuments}
                        onSuccess={fetchOrderData}
                    />
                );
            case "planner":
                return <Planner orderId={orderId} orderData={orderData} onSuccess={fetchOrderData} />;
            case "delivery":
                return (
                    <ChallanTabs
                        orderId={orderId}
                        orderData={orderData}
                        NewChallanComponent={NewChallanForm}
                        PreviousChallansComponent={PreviousChallans}
                        onTabChange={setTabValue}
                        onRefresh={fetchOrderData}
                    />
                );
            case "assign_fabricator_and_installer":
                return <AssignFabricatorAndInstaller orderId={orderId} orderData={orderData} onSuccess={fetchOrderData} />;
            case "fabrication":
                return <Fabrication orderId={orderId} orderData={orderData} onSuccess={fetchOrderData} />;
            case "installation":
                return <Installation orderId={orderId} orderData={orderData} onSuccess={fetchOrderData} />;
            case "netmeter_apply":
                return <NetMeterApplyTabs orderId={orderId} orderData={orderData} orderDocuments={orderDocuments} onRefresh={fetchOrderData} />;
            case "netmeter_installed":
                return <NetMeterInstalled orderId={orderId} orderData={orderData} orderDocuments={orderDocuments} onSuccess={fetchOrderData} />;
            case "subsidy_claim":
                return <SubsidyClaim orderId={orderId} orderData={orderData} onSuccess={fetchOrderData} />;
            case "subsidy_disbursed":
                return <SubsidyDisbursed orderId={orderId} orderData={orderData} onSuccess={fetchOrderData} />;
            default:
                return null;
        }
    };

    return (
        <Box>
            <Box px={1} py={0.5} display="flex" flexWrap="wrap" justifyContent="flex-end" alignItems="center" columnGap={2} rowGap={0.5}>
                <OrderIdentity order={orderData} />
                <Stack direction="row" spacing={1}>
                    <Button
                        variant="outlined"
                        size="small"
                        onClick={() => setQuotationDrawerOpen(true)}
                    >
                        Quotation
                    </Button>
                    <Button
                        variant="outlined"
                        size="small"
                        onClick={() => setDetailsDrawerOpen(true)}
                    >
                        Order Details
                    </Button>
                    {canChangeHandledBy && (
                        <Button
                            variant="outlined"
                            size="small"
                            onClick={openChangeHandledByDialog}
                        >
                            Change Handled By
                        </Button>
                    )}
                    {cancelEligibility.canCancel && (
                        <Button
                            variant="outlined"
                            color="error"
                            size="small"
                            onClick={handleOpenCancelDialog}
                        >
                            Cancel Order
                        </Button>
                    )}
                </Stack>
            </Box>
            {/* Pipeline Top Bar */}
            <PipelineStages
                currentStageKey={currentStageKey}
                stages={visibleStages}
                stagesStatus={pipelineStages}
                onStageClick={(index) => setTabValue(index)}
            />

            <Grid container spacing={1}>
                {/* Right Panel - Stage Tabs */}
                <Grid size={12}>
                    <Paper elevation={0} sx={{ height: calculateOrderDetailHeight(), display: "flex", flexDirection: "column", overflow: "hidden" }} className="border border-border rounded-lg">
                        <Tabs
                            value={tabValue}
                            onChange={handleTabChange}
                            variant="scrollable"
                            scrollButtons="auto"
                            sx={{ borderBottom: 1, borderColor: "divider", flexShrink: 0 }}
                        >
                            {visibleStages.map((stage, idx) => {
                                const status = pipelineStages[stage.key] || (idx === 0 ? "pending" : "locked");
                                const currentStageIndex = visibleStages.findIndex((s) => s.key === currentStageKey);
                                const isLocked = status === "locked" && idx > currentStageIndex;
                                return (
                                    <Tab
                                        key={stage.key}
                                        label={stage.label}
                                        disabled={isLocked}
                                        sx={{
                                            textTransform: "none",
                                            fontWeight: tabValue === idx ? "bold" : "normal"
                                        }}
                                    />
                                );
                            })}
                        </Tabs>

                        <div style={{ flex: 1, minHeight: 0, overflowY: "auto" }}>
                            {visibleStages.map((stage, idx) => (
                                <TabPanel key={stage.key} value={tabValue} index={idx} stageKey={stage.key}>
                                    {renderStagePanel(stage.key)}
                                </TabPanel>
                            ))}
                        </div>
                    </Paper>
                </Grid>
            </Grid>
            <Drawer
                anchor="left"
                open={detailsDrawerOpen}
                onClose={() => setDetailsDrawerOpen(false)}
            >
                <Box sx={{ width: { xs: 320, sm: 380 }, p: 1, height: "100vh" }}>
                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                        <Typography variant="subtitle2" fontWeight="bold">
                            Order Details
                        </Typography>
                        <IconButton size="small" onClick={() => setDetailsDrawerOpen(false)}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </Box>
                    <Box sx={{ height: "calc(100% - 34px)" }}>
                        {renderOrderDetailsSidebar()}
                    </Box>
                </Box>
            </Drawer>

            <Dialog
                open={cancelDialogOpen}
                onClose={() => !cancelling && setCancelDialogOpen(false)}
                maxWidth="xs"
                fullWidth
            >
                <DialogTitle>Cancel Order</DialogTitle>
                <DialogContent dividers>
                    <Typography variant="body2" mb={2}>
                        Are you sure you want to cancel this order? This action cannot be undone.
                    </Typography>
                    <AutocompleteField
                        options={cancelReasonOptions}
                        loading={cancelReasonLoading}
                        value={cancelReasonOptions.find((o) => o.id == cancelReasonId) || null}
                        onChange={(e, v) => setCancelReasonId(v?.id || "")}
                        getOptionLabel={(o) => o?.label || o?.reason || ""}
                        placeholder="Select Cancellation Reason"
                        label="Reason"
                        name="cancellation_reason_id"
                        required
                        fullWidth
                    />
                    <Box mt={2}>
                        <Input
                            fullWidth
                            label="Remarks (optional)"
                            name="cancellation_remarks"
                            value={cancelRemarks}
                            onChange={(e) => setCancelRemarks(e.target.value)}
                            multiline
                            rows={3}
                        />
                    </Box>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setCancelDialogOpen(false)} disabled={cancelling} size="small">
                        Close
                    </Button>
                    <Button
                        onClick={handleConfirmCancel}
                        color="error"
                        variant="contained"
                        size="small"
                        disabled={cancelling || !cancelReasonId}
                    >
                        {cancelling ? "Cancelling..." : "Confirm Cancel"}
                    </Button>
                </DialogActions>
            </Dialog>
            <Dialog open={changeHandledByOpen} onClose={closeChangeHandledByDialog} maxWidth="xs" fullWidth>
                <DialogTitle sx={{ py: 1 }}>Change Handled By</DialogTitle>
                <DialogContent sx={{ pt: "8px !important" }}>
                    <AutocompleteField
                        asyncLoadOptions={(q) =>
                            getReferenceOptionsSearch("user.model", { q, limit: 20, status: "active" })
                        }
                        referenceModel="user.model"
                        value={selectedHandledByUser}
                        onChange={(e, v) => {
                            setSelectedHandledByUser(v || null);
                            setHasExplicitHandledBySelection(true);
                        }}
                        getOptionLabel={getUserOptionLabel}
                        placeholder="Type to search and select..."
                        label="Handled By"
                        name="handled_by"
                        required
                    />
                    {hasExplicitHandledBySelection && selectedHandledByUser?.id != null && (
                        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                            Selected: {getUserOptionLabel(selectedHandledByUser)} (ID: {selectedHandledByUser.id})
                        </Typography>
                    )}
                    <Box mt={1}>
                        <Input
                            name="reassign_reason"
                            label="Reason (optional)"
                            value={reassignReason}
                            onChange={(e) => setReassignReason(e.target.value)}
                            multiline
                            rows={3}
                        />
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 2, pb: 1 }}>
                    <Button size="small" onClick={closeChangeHandledByDialog} disabled={reassigning}>
                        Close
                    </Button>
                    <Button
                        size="small"
                        variant="contained"
                        onClick={submitChangeHandledBy}
                        disabled={
                            reassigning ||
                            !hasExplicitHandledBySelection ||
                            !selectedHandledByUser?.id ||
                            Number(selectedHandledByUser.id) === Number(orderData?.handled_by)
                        }
                    >
                        {reassigning ? "Updating..." : "Update"}
                    </Button>
                </DialogActions>
            </Dialog>
            <QuotationDetailsDrawer
                open={quotationDrawerOpen}
                onClose={() => setQuotationDrawerOpen(false)}
                orderId={orderId}
                quotationId={orderData?.quotation_id}
            />
        </Box>
    );
}
