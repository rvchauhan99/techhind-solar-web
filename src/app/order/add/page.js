"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useListReturnNavigation } from "@/hooks/useListReturnNavigation";
import { useState, useEffect, useMemo, Suspense } from "react";
import { toast } from "sonner";
import { toastSuccess, toastError } from "@/utils/toast";
import OrderForm from "../components/OrderForm";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import Loader from "@/components/common/Loader";
import orderService from "@/services/orderService";
import orderDocumentsService from "@/services/orderDocumentsService";
import quotationService from "@/services/quotationService";
import inquiryService from "@/services/inquiryService";
import inquiryDocumentsService from "@/services/inquiryDocumentsService";
import { useAuth } from "@/hooks/useAuth";
import { useBasePriceEnabled } from "@/hooks/useBasePriceEnabled";
import {
    LEGACY_ORDER_FORM_DOCUMENTS,
    useOrderFormDocumentConfig,
    findInquiryDocForSlot,
} from "../components/orderFormDocuments";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatDate, formatCurrency } from "@/utils/dataTableUtils";
import { calculateTotals } from "@/app/quotation/components/quotation/quotationCalculations";

/** Match QuotationDetailsContent: use persisted total_payable when set; else same calculateTotals as /quotation/[id]. */
function resolveQuotationTotalPayable(q) {
    if (!q) return null;
    const raw = q.total_payable;
    if (raw != null && raw !== "") {
        const n = Number(raw);
        if (Number.isFinite(n)) return n;
    }
    const computed = calculateTotals(q);
    return Number.isFinite(computed.totalPayable) ? computed.totalPayable : null;
}

export default function AddOrder() {
    return (
        <ProtectedRoute>
            <Suspense fallback={<Loader />}>
                <AddOrderContent />
            </Suspense>
        </ProtectedRoute>
    );
}

function AddOrderContent() {
    const router = useRouter();
  const { goToList } = useListReturnNavigation("/order");
    const searchParams = useSearchParams();
    const inquiryId = searchParams.get("inquiryId");
    const { user } = useAuth();
    const [serverError, setServerError] = useState(null);
    const [loading, setLoading] = useState(false);
    const [quotationData, setQuotationData] = useState(null);
    const [inquiryData, setInquiryData] = useState(null); // New state for inquiryData
    const [fetchingData, setFetchingData] = useState(!!inquiryId); // Initialize based on inquiryId
    const [inquiryNumber, setInquiryNumber] = useState('');
    const [confirmNoApprovedOpen, setConfirmNoApprovedOpen] = useState(false);
    const [fullQuotationDetails, setFullQuotationDetails] = useState(null);
    const { enabled: basePriceEnabled } = useBasePriceEnabled();
    const [fullQuotationDetailsLoading, setFullQuotationDetailsLoading] = useState(false);
    const [selectedQuotationDetails, setSelectedQuotationDetails] = useState(null);
    const [inquiryDocuments, setInquiryDocuments] = useState([]);
    const { documents: orderFormDocuments } = useOrderFormDocumentConfig();

    const dialogTotalPayable = useMemo(
        () => (fullQuotationDetails ? resolveQuotationTotalPayable(fullQuotationDetails) : null),
        [fullQuotationDetails]
    );

    // Get inquiry ID from URL params
    // Fetch inquiry and quotation data
    useEffect(() => {
        const fetchInquiryAndQuotation = async () => {
            if (!inquiryId) return;

            setFetchingData(true);
            try {
                // Fetch inquiry details
                const inquiryResponse = await inquiryService.getInquiryById(inquiryId);
                const inquiry = inquiryResponse?.result;

                if (inquiry) {
                    setInquiryData(inquiry);
                    setInquiryNumber(inquiry?.inquiry_number);

                    try {
                        const docsRes = await inquiryDocumentsService.listInquiryDocuments({
                            inquiry_id: inquiryId,
                            limit: 200,
                        });
                        const docs = docsRes?.data || docsRes?.result?.data || [];
                        setInquiryDocuments(Array.isArray(docs) ? docs : []);
                    } catch (docsErr) {
                        console.error("Failed to load inquiry documents", docsErr);
                        setInquiryDocuments([]);
                    }

                    // Fetch quotations for this inquiry
                    const quotationResponse = await quotationService.getQuotations({
                        inquiry_id: inquiryId,
                    });

                    const quotations = quotationResponse?.result?.data || [];

                    if (quotations.length > 0) {
                        const managerApproved = quotations.filter((q) => q.approval_status === "Approved");
                        if (managerApproved.length === 0) {
                            setQuotationData(null);
                            setSelectedQuotationDetails(null);
                            toastError("No manager-approved quotation found for this inquiry.");
                            return;
                        }
                        // Priority 1: Find quotation finalized for order among manager-approved records.
                        let selectedQuotation = managerApproved.find((q) => q.is_approved === true);

                        // Priority 2: If no finalized quotation, get latest manager-approved and show confirmation
                        if (!selectedQuotation) {
                            const sorted = [...managerApproved].sort(
                                (a, b) => new Date(b.created_at) - new Date(a.created_at)
                            );
                            selectedQuotation = sorted[0];
                            setQuotationData(selectedQuotation);
                            setConfirmNoApprovedOpen(true);
                        } else {
                            setQuotationData(selectedQuotation);
                        }

                        // Fetch full quotation details for totals and header preview
                        try {
                            const fullRes = await quotationService.getQuotationById(selectedQuotation.id);
                            const full =
                                fullRes?.result ??
                                fullRes?.data ??
                                fullRes;
                            setSelectedQuotationDetails(full);
                        } catch {
                            setSelectedQuotationDetails(null);
                        }
                    } else {
                        setSelectedQuotationDetails(null);
                    }
                }
            } catch (err) {
                console.error("Failed to fetch inquiry/quotation data", err);
                const errorMessage = err.response?.data?.message || err.message || "Failed to load data";
                setServerError(errorMessage);
                toastError(errorMessage);
            } finally {
                setFetchingData(false);
            }
        };

        fetchInquiryAndQuotation();
    }, [inquiryId]);

    // Fetch full quotation details when confirmation dialog is open (non-approved case)
    useEffect(() => {
        if (!confirmNoApprovedOpen || !quotationData?.id) {
            setFullQuotationDetails(null);
            return;
        }
        let cancelled = false;
        setFullQuotationDetailsLoading(true);
        setFullQuotationDetails(null);
        quotationService
            .getQuotationById(quotationData.id)
            .then((response) => {
                if (!cancelled) {
                    setFullQuotationDetails(response?.result ?? response?.data ?? response);
                }
            })
            .catch(() => {
                if (!cancelled) setFullQuotationDetails(null);
            })
            .finally(() => {
                if (!cancelled) setFullQuotationDetailsLoading(false);
            });
        return () => { cancelled = true; };
    }, [confirmNoApprovedOpen, quotationData?.id]);

    const handleSubmit = async (data) => {
        setLoading(true);
        setServerError(null);

        try {
            const documentTypes = (orderFormDocuments?.length
                ? orderFormDocuments
                : LEGACY_ORDER_FORM_DOCUMENTS
            ).map((d) => ({ key: d.key, label: d.label }));

            const documents = {};
            documentTypes.forEach((docType) => {
                documents[docType.key] = data[docType.key];
            });

            // Remove document fields from order data
            const orderData = { ...data };
            documentTypes.forEach((docType) => {
                delete orderData[docType.key];
            });
            delete orderData.documentIds;

            // Ensure quotation_id is sent when creating from quotation (for bom_snapshot carry-forward)
            if (quotationData?.id && !orderData.quotation_id) {
                orderData.quotation_id = quotationData.id;
            }

            // Create order first
            const res = await orderService.createOrder(orderData);
            const orderId = res?.result?.id || res?.id;
            const successMsg = res?.data?.message || res?.result?.message || "Order created successfully";
            toastSuccess(successMsg);
            console.log("✅ New Order Created:", res);

            // Upload documents if any
            if (orderId) {
                for (const docType of documentTypes) {
                    const file = documents[docType.key];
                    if (file && file instanceof File) {
                        try {
                            const matchedInquiryDoc = findInquiryDocForSlot(
                                { key: docType.key, label: docType.label },
                                inquiryDocuments
                            );
                            const uploadDocType =
                                matchedInquiryDoc?.doc_type || docType.label || docType.key;

                            const formData = new FormData();
                            formData.append('document', file);
                            formData.append('order_id', orderId);
                            formData.append('doc_type', uploadDocType);
                            formData.append('remarks', docType.label);

                            await orderDocumentsService.createOrderDocument(formData);
                            console.log(`✅ Uploaded ${docType.label}`);
                        } catch (docErr) {
                            console.error(`❌ Failed to upload ${docType.label}:`, docErr);
                        }
                    }
                }
            }

            goToList(); // Redirect to order list
        } catch (err) {
            console.error("❌ Failed to create order", err);
            const errorMessage = err.response?.data?.message || err.message || "Failed to create order";
            setServerError(errorMessage);
            toastError(errorMessage);
        } finally {
            setLoading(false);
        }
    };

    // Prepare default values from inquiry and quotation data
    const defaultValues = useMemo(() => {
        const defaults = {};

        // Set current date as default order date
        defaults.order_date = new Date().toISOString().split("T")[0];

        if (inquiryData) {
            // From inquiry - base data
            defaults.inquiry_id = inquiryData.id;
            defaults.customer_id = inquiryData.customer_id;
            defaults.customer_name = inquiryData.customer_name;
            defaults.mobile_number = inquiryData.mobile_number;
            defaults.company_name = inquiryData.company_name;
            defaults.address = inquiryData.address;
            defaults.inquiry_source_id = inquiryData.inquiry_source_id;
            defaults.reference_from = inquiryData.reference_from;
            defaults.project_scheme_id = inquiryData.project_scheme_id;
            defaults.capacity = inquiryData.capacity;
            defaults.order_type_id = inquiryData.order_type; // order_type in inquiry maps to order_type_id in order
            defaults.consumer_no = inquiryData.consumer_no;
            defaults.division_id = inquiryData.division_id;
            defaults.sub_division_id = inquiryData.sub_division_id;

            // Customer details from inquiry
            defaults.phone_no = inquiryData.phone_no;
            defaults.email = inquiryData.email;
            defaults.pin_code = inquiryData.pin_code;
            defaults.state_id = inquiryData.state_id ?? "";
            defaults.city_id = inquiryData.city_id ?? "";
            defaults.landmark_area = inquiryData.landmark_area;
            defaults.district = inquiryData.district;
            defaults.district_id = inquiryData.district_id ?? "";
            defaults.taluka = inquiryData.taluka;
            defaults.taluka_id = inquiryData.taluka_id ?? "";

            // Assignment fields from inquiry
            defaults.inquiry_by = inquiryData.inquiry_by_id || inquiryData.inquiry_by;
            defaults.handled_by = inquiryData.handled_by_id || inquiryData.handled_by;
            defaults.branch_id = inquiryData.branch_id;
            defaults.channel_partner_id = inquiryData.channel_partner_id ?? inquiryData.channel_partner;
            defaults.discom_id = inquiryData.discom_id;
            defaults.payment_type = inquiryData.payment_type; // payment_type is a string from constants
        } else if (user?.id) {
            // If no inquiry data, set logged-in user as default
            defaults.inquiry_by = user.id;
            defaults.handled_by = user.id;
        }

        // From quotation (latest fetched quotation) - OVERRIDE inquiry data if available
        if (quotationData) {
            defaults.quotation_id = quotationData.id;

            // Same Total Payable as quotation detail + modal: stored total_payable or calculateTotals (not list API total_payable)
            const payable =
                resolveQuotationTotalPayable(selectedQuotationDetails) ??
                resolveQuotationTotalPayable(quotationData) ??
                Number(quotationData.total_project_value ?? quotationData.project_cost ?? 0);
            defaults.project_cost = Number.isFinite(payable) ? payable : 0;

            // Base price (feature-flagged on API; server copies it from the quotation as source of truth)
            const baseSource = selectedQuotationDetails ?? quotationData;
            if (baseSource?.base_total_value != null && baseSource.base_total_value !== "") {
                defaults.base_total_value = Number(baseSource.base_total_value);
                defaults.base_price_per_kw = baseSource.base_price_per_kw ?? null;
            }
            if (baseSource?.total_project_value != null && baseSource.total_project_value !== "") {
                defaults.project_value = Number(baseSource.total_project_value);
            }

            defaults.discount = quotationData.discount || 0;

            // Override assignment fields from quotation if available
            if (quotationData.inquiry_by_id || quotationData.inquiry_by) {
                defaults.inquiry_by = quotationData.inquiry_by_id || quotationData.inquiry_by;
            }
            if (quotationData.handled_by_id || quotationData.handled_by) {
                defaults.handled_by = quotationData.handled_by_id || quotationData.handled_by;
            }
            if (quotationData.branch_id) {
                defaults.branch_id = quotationData.branch_id;
            }
            if (quotationData.channel_partner_id) {
                defaults.channel_partner_id = quotationData.channel_partner_id;
            }

            // Override customer details from quotation if available
            if (quotationData.phone_no) defaults.phone_no = quotationData.phone_no;
            if (quotationData.email) defaults.email = quotationData.email;
            if (quotationData.pin_code) defaults.pin_code = quotationData.pin_code;
            if (quotationData.state_id != null && quotationData.state_id !== "") {
                defaults.state_id = quotationData.state_id;
            }
            if (quotationData.city_id != null && quotationData.city_id !== "") {
                defaults.city_id = quotationData.city_id;
            }
            if (quotationData.landmark_area) defaults.landmark_area = quotationData.landmark_area;
            // District / Taluka travel together so the two never come from different records.
            if (quotationData.district_id || quotationData.taluka_id || quotationData.district || quotationData.taluka) {
                defaults.district = quotationData.district || "";
                defaults.district_id = quotationData.district_id ?? "";
                defaults.taluka = quotationData.taluka || "";
                defaults.taluka_id = quotationData.taluka_id ?? "";
            }

            // Override other fields from quotation if available
            if (quotationData.order_type_id) defaults.order_type_id = Number(quotationData.order_type_id);
            if (quotationData.project_scheme_id) defaults.project_scheme_id = Number(quotationData.project_scheme_id);
            if (quotationData.project_capacity) defaults.capacity = Number(quotationData.project_capacity);
            // Prefer panel/inverter from bom_snapshot, fallback to legacy panel_product/inverter_product
            let panelId = null;
            let inverterId = null;
            if (Array.isArray(quotationData.bom_snapshot) && quotationData.bom_snapshot.length > 0) {
                const norm = (s) => (s || "").toLowerCase().replace(/\s+/g, "_");
                for (const line of quotationData.bom_snapshot) {
                    const p = line.product_snapshot || line;
                    const t = norm(p?.product_type_name);
                    if (t === "panel" && panelId == null) panelId = line.product_id;
                    if (t === "inverter" && inverterId == null) inverterId = line.product_id;
                    if (panelId != null && inverterId != null) break;
                }
            }
            defaults.solar_panel_id = panelId != null ? Number(panelId) : (quotationData.panel_product ? Number(quotationData.panel_product) : defaults.solar_panel_id);
            defaults.inverter_id = inverterId != null ? Number(inverterId) : (quotationData.inverter_product ? Number(quotationData.inverter_product) : defaults.inverter_id);

            // Override discom and payment from quotation if available
            if (quotationData.discom_id) defaults.discom_id = Number(quotationData.discom_id);
            if (quotationData.payment_type) defaults.payment_type = quotationData.payment_type;
        }

        return defaults;
    }, [inquiryData, quotationData, selectedQuotationDetails, user?.id]);

    const title = inquiryId ? `Create Order from Inquiry #${inquiryNumber}` : "Add New Order";

    return (
        <AddEditPageShell title={title} listHref="/order" listLabel="Order">
            {fetchingData ? (
                <div className="flex justify-center items-center min-h-[400px]">
                    <Loader />
                </div>
            ) : (
                <>
                    {quotationData?.bom_snapshot?.length > 0 && (
                        <div className="mb-4 rounded-lg border bg-muted/30 p-3 text-sm">
                            <div className="font-semibold mb-2">Order scope (BOM from quotation)</div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b">
                                            <th className="py-1.5 pr-2">#</th>
                                            <th className="py-1.5 pr-2">Product</th>
                                            <th className="py-1.5 pr-2">Type</th>
                                            <th className="py-1.5 pr-2">Make</th>
                                            <th className="py-1.5 pr-2">Qty</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {quotationData.bom_snapshot.map((line, idx) => {
                                            const p = line.product_snapshot || line;
                                            return (
                                                <tr key={idx} className="border-b border-border/50">
                                                    <td className="py-1 pr-2">{idx + 1}</td>
                                                    <td className="py-1 pr-2">{p?.product_name ?? "-"}</td>
                                                    <td className="py-1 pr-2">{p?.product_type_name ?? "-"}</td>
                                                    <td className="py-1 pr-2">{p?.product_make_name ?? "-"}</td>
                                                    <td className="py-1 pr-2">{line.quantity ?? "-"}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                    <OrderForm
                        defaultValues={defaultValues}
                        quotationData={quotationData}
                        onSubmit={handleSubmit}
                        onCancel={() => goToList()}
                        loading={loading}
                        serverError={serverError}
                        onClearServerError={() => setServerError(null)}
                        enforceRequiredDocuments
                        inquiryDocuments={inquiryDocuments}
                    />
                </>
            )}
            <AlertDialog
                open={confirmNoApprovedOpen}
                onOpenChange={(open) => {
                    if (!open) {
                        setFullQuotationDetails(null);
                    }
                    setConfirmNoApprovedOpen(open);
                }}
            >
                <AlertDialogContent size="lg">
                    <AlertDialogHeader>
                        <AlertDialogTitle>No finalized quotation</AlertDialogTitle>
                        <AlertDialogDescription>
                            No finalized quotation for this inquiry. Use the latest manager-approved quotation below?
                            You can finalize a quotation from the Quotations list first.
                        </AlertDialogDescription>
                        <div className="space-y-3 text-sm">
                            {fullQuotationDetailsLoading ? (
                                <p className="text-muted-foreground">Loading quotation details…</p>
                            ) : fullQuotationDetails ? (
                                <div className="rounded-md border bg-muted/40 p-3 text-sm space-y-2">
                                    <div className="font-medium">
                                        #{fullQuotationDetails.quotation_number ?? fullQuotationDetails.id}
                                        {fullQuotationDetails.orderType?.name && (
                                            <span className="text-muted-foreground font-normal ml-2">
                                                · {fullQuotationDetails.orderType.name}
                                            </span>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground">
                                        <span>Date</span>
                                        <span>{formatDate(fullQuotationDetails.quotation_date) ?? "-"}</span>
                                        <span>Valid till</span>
                                        <span>{formatDate(fullQuotationDetails.valid_till) ?? "-"}</span>
                                        <span>Customer</span>
                                        <span>{fullQuotationDetails.customer_name ?? fullQuotationDetails.customer?.customer_name ?? "-"}</span>
                                        <span>Mobile</span>
                                        <span>{fullQuotationDetails.mobile_number ?? fullQuotationDetails.customer?.mobile_number ?? "-"}</span>
                                        <span>Inquiry</span>
                                        <span>{fullQuotationDetails.inquiry?.inquiry_number ?? fullQuotationDetails.inquiry_number ?? "-"}</span>
                                        <span>Capacity</span>
                                        <span>{fullQuotationDetails.project_capacity != null ? `${fullQuotationDetails.project_capacity} KW` : "-"}</span>
                                        <span>Project Cost</span>
                                        <span>{fullQuotationDetails.total_project_value != null ? formatCurrency(fullQuotationDetails.total_project_value) : "-"}</span>
                                        {basePriceEnabled && fullQuotationDetails.base_total_value != null && (
                                            <>
                                                <span>Base Price</span>
                                                <span>{formatCurrency(fullQuotationDetails.base_total_value)}</span>
                                            </>
                                        )}
                                        {dialogTotalPayable != null && (
                                            <>
                                                <span>Total Payable</span>
                                                <span>{formatCurrency(dialogTotalPayable)}</span>
                                            </>
                                        )}
                                        {fullQuotationDetails.discount != null && Number(fullQuotationDetails.discount) !== 0 && (
                                            <>
                                                <span>Discount</span>
                                                <span>{formatCurrency(fullQuotationDetails.discount)}</span>
                                            </>
                                        )}
                                        <span>Scheme</span>
                                        <span>{fullQuotationDetails.projectScheme?.name ?? "-"}</span>
                                        <span>Created</span>
                                        <span>{formatDate(fullQuotationDetails.created_at) ?? "-"}</span>
                                    </div>
                                </div>
                            ) : (
                                <p className="text-muted-foreground">
                                    Quotation: {quotationData?.quotation_number || `#${quotationData?.id}`}
                                </p>
                            )}
                        </div>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel
                            onClick={() => {
                                setQuotationData(null);
                                setFullQuotationDetails(null);
                                setConfirmNoApprovedOpen(false);
                                toast.info("Please finalize a quotation from the Quotations list, then try again.");
                            }}
                        >
                            Cancel
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() => {
                                setFullQuotationDetails(null);
                                setConfirmNoApprovedOpen(false);
                            }}
                        >
                            Use this quotation
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </AddEditPageShell>
    );
}
