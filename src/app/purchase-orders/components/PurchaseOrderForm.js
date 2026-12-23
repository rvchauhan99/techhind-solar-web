"use client";

import { useState, useEffect, useRef } from "react";
import {
    Box,
    Typography,
    Alert,
    CircularProgress,
    Drawer,
    IconButton,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Paper,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import DeleteIcon from "@mui/icons-material/Delete";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import GetAppIcon from "@mui/icons-material/GetApp";
import mastersService from "@/services/mastersService";
import productService from "@/services/productService";
import { formatProductAutocompleteLabel } from "@/utils/productAutocompleteLabel";
import supplierService from "@/services/supplierService";
import companyService from "@/services/companyService";
import purchaseOrderService from "@/services/purchaseOrderService";
import { toastError } from "@/utils/toast";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import LoadingButton from "@/components/common/LoadingButton";
import Input from "@/components/common/Input";
import { applyDiscountFieldChange, previewLineDiscount } from "@/utils/lineDiscount";
import AutocompleteField from "@/components/common/AutocompleteField";
import DateField from "@/components/common/DateField";
import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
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

const DEFAULT_COUNTRY = "India";
const DEFAULT_CURRENCY = "INR";
const GSTIN_RE = /^[0-9]{2}[A-Z0-9]{13}$/i;

const extractStateCodeFromValidGstin = (gstin) => {
    const normalized = String(gstin || "").trim().toUpperCase();
    if (!GSTIN_RE.test(normalized)) return "";
    return normalized.slice(0, 2);
};
const normalizeStateId = (value) => {
    if (value == null || value === "") return "";
    const n = Number(value);
    return Number.isInteger(n) && n > 0 ? String(n) : "";
};
const normalizeCountryKey = (value) =>
    String(value || DEFAULT_COUNTRY).trim().toLowerCase() || "india";
const resolveBranchCountry = (warehouse) => {
    if (!warehouse) return DEFAULT_COUNTRY;
    const country = warehouse.branch?.country || warehouse.country || DEFAULT_COUNTRY;
    return String(country).trim() || DEFAULT_COUNTRY;
};
const formatMoneyAmount = (amount, currencyCode = DEFAULT_CURRENCY) => {
    const n = Number(amount) || 0;
    const ccy = String(currencyCode || DEFAULT_CURRENCY).toUpperCase();
    if (ccy === "INR") return `₹${n.toFixed(2)}`;
    return `${ccy} ${n.toFixed(2)}`;
};
const formatFcWithInr = (fcAmount, exchangeRate, currencyCode) => {
    const fc = Number(fcAmount) || 0;
    const rate = Number(exchangeRate) || 0;
    if (!(rate > 0)) return formatMoneyAmount(fc, currencyCode);
    const inr = parseFloat((fc * rate).toFixed(2));
    return `${formatMoneyAmount(fc, currencyCode)} (₹${inr.toFixed(2)})`;
};

const resolvePoGstTypeForUi = ({
    isImport = false,
    supplierGstin = "",
    branchGstin = "",
    supplierStateId = "",
    branchStateId = "",
    supplierState = "",
    branchState = "",
} = {}) => {
    if (isImport) return "IMPORT";

    const supplierCode = extractStateCodeFromValidGstin(supplierGstin);
    const branchCode = extractStateCodeFromValidGstin(branchGstin);
    const normalizedSupplierStateId = normalizeStateId(supplierStateId);
    const normalizedBranchStateId = normalizeStateId(branchStateId);
    const normalizedSupplierState = String(supplierState || "").trim().toLowerCase();
    const normalizedBranchState = String(branchState || "").trim().toLowerCase();

    if (supplierCode && branchCode) {
        return supplierCode === branchCode ? "CGST_SGST" : "IGST";
    }
    if (normalizedSupplierStateId && normalizedBranchStateId) {
        return normalizedSupplierStateId === normalizedBranchStateId ? "CGST_SGST" : "IGST";
    }
    if (normalizedSupplierState && normalizedBranchState) {
        return normalizedSupplierState === normalizedBranchState ? "CGST_SGST" : "IGST";
    }
    return "CGST_SGST";
};

export default function PurchaseOrderForm({ defaultValues = {}, onSubmit, loading, serverError = null, onClearServerError = () => { }, onCancel = null }) {
    const [supplierDetails, setSupplierDetails] = useState({
        state: "",
        state_id: null,
        gstin: "",
        country: DEFAULT_COUNTRY,
        currency_code: DEFAULT_CURRENCY,
    });
    const [shipToCountry, setShipToCountry] = useState(DEFAULT_COUNTRY);
    const [formData, setFormData] = useState({
        po_date: new Date().toISOString().split("T")[0],
        due_date: new Date(new Date().setDate(new Date().getDate() + 30)).toISOString().split("T")[0],
        supplier_id: "",
        bill_to_id: "",
        ship_to_id: "",
        payment_terms: "",
        delivery_terms: "",
        dispatch_terms: "",
        jurisdiction: "",
        remarks: "",
        exchange_rate: "",
        currency_code: DEFAULT_CURRENCY,
        is_import: false,
        items: [],
    });

    const [errors, setErrors] = useState({});
    const [itemErrors, setItemErrors] = useState({}); // For individual item input fields (not used for validation)
    const [tableItemErrors, setTableItemErrors] = useState({}); // For table row validation errors

    // Current item being added
    const [currentItem, setCurrentItem] = useState({
        product_id: "",
        product_name: "",
        hsn_code: "",
        rate: "",
        per_watt_rate: "",
        quantity: "",
        discount_percent: "",
        discount_amount: "",
        discount_basis: "percent",
        gst_percent: "",
        measurement_unit: "",
        product_capacity: "",
        product_type_name: "",
    });

    const [options, setOptions] = useState({
        suppliers: [],
        companies: [],
        warehouses: [],
        products: [],
    });
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [attachments, setAttachments] = useState([]);
    const [deleteAttachmentDialogOpen, setDeleteAttachmentDialogOpen] = useState(false);
    const [attachmentToDelete, setAttachmentToDelete] = useState(null);
    const [deletingAttachment, setDeletingAttachment] = useState(false);
    const [uploadedFiles, setUploadedFiles] = useState([]);
    const fileInputRef = useRef(null);
    const [pdfTerms, setPdfTerms] = useState([]);
    const [pdfTermsOpen, setPdfTermsOpen] = useState(false);

    useEffect(() => {
        let cancelled = false;
        purchaseOrderService
            .getPurchaseOrderPdfTerms(formData.bill_to_id)
            .then((res) => {
                const rows = res?.result ?? res?.data ?? [];
                if (!cancelled) setPdfTerms(Array.isArray(rows) ? rows : []);
            })
            .catch(() => {
                if (!cancelled) setPdfTerms([]);
            });
        return () => {
            cancelled = true;
        };
    }, [formData.bill_to_id]);

    useEffect(() => {
        if (defaultValues && Object.keys(defaultValues).length > 0) {
            const newFormData = {
                po_date: defaultValues.po_date || new Date().toISOString().split("T")[0],
                due_date: defaultValues.due_date || "",
                supplier_id: defaultValues.supplier_id || "",
                bill_to_id: defaultValues.bill_to_id || "",
                ship_to_id: defaultValues.ship_to_id || "",
                payment_terms: defaultValues.payment_terms || "",
                delivery_terms: defaultValues.delivery_terms || "",
                dispatch_terms: defaultValues.dispatch_terms || "",
                jurisdiction: defaultValues.jurisdiction || "",
                remarks: defaultValues.remarks || "",
                exchange_rate:
                    defaultValues.is_import && defaultValues.exchange_rate != null && defaultValues.exchange_rate !== ""
                        ? String(defaultValues.exchange_rate)
                        : "",
                currency_code: defaultValues.currency_code || DEFAULT_CURRENCY,
                is_import: !!defaultValues.is_import,
                items: (defaultValues.items || []).map((item) => ({
                    ...item,
                    measurement_unit:
                        item.measurement_unit ||
                        item.product?.measurementUnit?.unit ||
                        item.product?.measurement_unit?.unit ||
                        "",
                })),
            };
            setFormData(newFormData);
            if (defaultValues.supplier) {
                setSupplierDetails({
                    state: String(defaultValues.supplier?.state?.name || defaultValues.supplier?.state_name || "").trim(),
                    state_id: defaultValues.supplier?.state?.id || defaultValues.supplier?.state_id || null,
                    gstin: String(defaultValues.supplier?.gstin || "").trim(),
                    country: String(defaultValues.supplier?.country || DEFAULT_COUNTRY).trim() || DEFAULT_COUNTRY,
                    currency_code: String(defaultValues.supplier?.currency_code || defaultValues.currency_code || DEFAULT_CURRENCY).trim().toUpperCase() || DEFAULT_CURRENCY,
                });
            }
            if (defaultValues.shipTo) {
                setShipToCountry(resolveBranchCountry(defaultValues.shipTo));
            }
            setAttachments(defaultValues.attachments || []);

            // Load warehouses for the bill_to_id if it exists
            if (newFormData.bill_to_id) {
                companyService.listWarehouses(parseInt(newFormData.bill_to_id))
                    .then((warehousesRes) => {
                        const warehouses = warehousesRes?.result || warehousesRes?.data || warehousesRes || [];
                        setOptions((prev) => ({
                            ...prev,
                            warehouses: Array.isArray(warehouses) ? warehouses : [],
                        }));
                    })
                    .catch((err) => {
                        console.error("Failed to load warehouses for default values", err);
                    });
            }
        }
    }, [defaultValues]);

    // Load initial options (company profile for Bill To; Supplier and Product use async search)
    useEffect(() => {
        const loadInitialOptions = async () => {
            setLoadingOptions(true);
            try {
                const companyProfileRes = await companyService.getCompanyProfile();
                const companyProfile = companyProfileRes?.result || companyProfileRes?.data || companyProfileRes;
                const companies = companyProfile ? [companyProfile] : [];

                setOptions((prev) => ({
                    ...prev,
                    companies,
                }));

                // Auto-select first company if not already set
                if (companies.length > 0) {
                    const currentBillToId = formData.bill_to_id || defaultValues.bill_to_id;
                    if (!currentBillToId) {
                        setFormData((prev) => ({
                            ...prev,
                            bill_to_id: companies[0].id,
                        }));
                    }
                }
            } catch (err) {
                console.error("Failed to load initial options", err);
            } finally {
                setLoadingOptions(false);
            }
        };
        loadInitialOptions();
    }, []);

    useEffect(() => {
        const supplierId = formData.supplier_id ? parseInt(formData.supplier_id, 10) : null;
        if (!supplierId) {
            setSupplierDetails({
                state: "",
                state_id: null,
                gstin: "",
                country: DEFAULT_COUNTRY,
                currency_code: DEFAULT_CURRENCY,
            });
            return;
        }
        supplierService
            .getSupplierById(supplierId)
            .then((res) => {
                const s = res?.result ?? res;
                setSupplierDetails({
                    state: String(s?.state?.name || s?.state_name || "").trim(),
                    state_id: s?.state?.id || s?.state_id || null,
                    gstin: String(s?.gstin || "").trim(),
                    country: String(s?.country || DEFAULT_COUNTRY).trim() || DEFAULT_COUNTRY,
                    currency_code: String(s?.currency_code || DEFAULT_CURRENCY).trim().toUpperCase() || DEFAULT_CURRENCY,
                });
            })
            .catch(() =>
                setSupplierDetails({
                    state: "",
                    state_id: null,
                    gstin: "",
                    country: DEFAULT_COUNTRY,
                    currency_code: DEFAULT_CURRENCY,
                })
            );
    }, [formData.supplier_id]);

    // Keep ship-to country from selected warehouse (branch.country || warehouse.country)
    useEffect(() => {
        if (!formData.ship_to_id) {
            setShipToCountry(DEFAULT_COUNTRY);
            return;
        }
        const warehouse = options.warehouses.find((w) => Number(w.id) === Number(formData.ship_to_id));
        if (warehouse) {
            setShipToCountry(resolveBranchCountry(warehouse));
        }
    }, [formData.ship_to_id, options.warehouses]);

    const isImport =
        normalizeCountryKey(supplierDetails.country) !== normalizeCountryKey(shipToCountry);
    const currencyCode = isImport
        ? String(supplierDetails.currency_code || formData.currency_code || DEFAULT_CURRENCY).toUpperCase()
        : DEFAULT_CURRENCY;
    const exchangeRateNum = Number(formData.exchange_rate);

    // Sync computed import/currency onto formData; force GST % to 0 when import
    useEffect(() => {
        setFormData((prev) => {
            const nextCurrency = isImport
                ? String(supplierDetails.currency_code || prev.currency_code || DEFAULT_CURRENCY).toUpperCase()
                : DEFAULT_CURRENCY;
            const nextExchangeRate = isImport ? prev.exchange_rate : "";
            let nextItems = prev.items;
            if (isImport && Array.isArray(prev.items) && prev.items.some((item) => Number(item.gst_percent) !== 0)) {
                nextItems = prev.items.map((item) => ({ ...item, gst_percent: 0 }));
            }
            if (
                prev.is_import === isImport &&
                prev.currency_code === nextCurrency &&
                prev.exchange_rate === nextExchangeRate &&
                nextItems === prev.items
            ) {
                return prev;
            }
            return {
                ...prev,
                is_import: isImport,
                currency_code: nextCurrency,
                exchange_rate: nextExchangeRate,
                items: nextItems,
            };
        });
        if (isImport) {
            setCurrentItem((prev) => {
                if (prev.gst_percent === 0 || prev.gst_percent === "0") return prev;
                return { ...prev, gst_percent: 0 };
            });
        }
    }, [isImport, supplierDetails.currency_code]);

    // Load warehouses when bill_to_id changes
    useEffect(() => {
        const loadWarehouses = async () => {
            const billToId = formData.bill_to_id;
            if (!billToId) {
                setOptions((prev) => ({
                    ...prev,
                    warehouses: [],
                }));
                return;
            }

            try {
                const warehousesRes = await companyService.listWarehouses(parseInt(billToId));
                const warehouses = warehousesRes?.result || warehousesRes?.data || warehousesRes || [];
                const warehousesArray = Array.isArray(warehouses) ? warehouses : [];

                setOptions((prev) => ({
                    ...prev,
                    warehouses: warehousesArray,
                }));

                // Clear ship_to_id if current selection doesn't belong to the new company
                if (formData.ship_to_id) {
                    const currentWarehouse = warehousesArray.find(w => w.id === parseInt(formData.ship_to_id));
                    if (!currentWarehouse) {
                        setFormData((prev) => ({
                            ...prev,
                            ship_to_id: "",
                        }));
                    }
                }
            } catch (err) {
                console.error("Failed to load warehouses", err);
                setOptions((prev) => ({
                    ...prev,
                    warehouses: [],
                }));
            }
        };

        loadWarehouses();
    }, [formData.bill_to_id]);

    const handleChange = (e) => {
        const { name, value } = e.target;

        // If bill_to_id changes, clear ship_to_id to force re-selection
        if (name === "bill_to_id") {
            setFormData((prev) => ({
                ...prev,
                [name]: value,
                ship_to_id: "", // Clear warehouse selection when company changes
            }));
        } else {
            setFormData((prev) => ({
                ...prev,
                [name]: value,
            }));
        }

        if (errors[name]) {
            setErrors((prev) => {
                const newErrors = { ...prev };
                delete newErrors[name];
                return newErrors;
            });
        }
        if (serverError) {
            onClearServerError();
        }
    };

    const handleItemChange = (e) => {
        const { name, value } = e.target;
        setCurrentItem((prev) => {
            const next = {
                ...prev,
                [name]: value,
            };
            const isPanel = String(prev.product_type_name || "").trim().toLowerCase() === "panel";
            const capacity = Number(prev.product_capacity);
            const hasCapacity = Number.isFinite(capacity) && capacity > 0;

            if (isPanel && hasCapacity && name === "per_watt_rate") {
                const perWatt = Number(value);
                next.rate = Number.isFinite(perWatt) && perWatt > 0 ? (perWatt * capacity).toFixed(2) : "";
            }
            if (isPanel && hasCapacity && name === "rate") {
                const rate = Number(value);
                next.per_watt_rate = Number.isFinite(rate) && rate > 0 ? (rate / capacity).toFixed(4) : "";
            }
            return applyDiscountFieldChange(next, name, "rate");
        });

        // Clear item errors when user starts typing
        if (itemErrors[name]) {
            setItemErrors((prev) => {
                const newErrors = { ...prev };
                delete newErrors[name];
                return newErrors;
            });
        }

        // Auto-fill HSN and GST from product (product_name set via AutocompleteField onChange)
        if (name === "product_id" && value) {
            const product = options.products.find((p) => p.id === parseInt(value));
            if (product) {
                setCurrentItem((prev) => ({
                    ...prev,
                    product_id: value,
                    product_name: product.product_name || prev.product_name,
                    hsn_code: product.hsn_ssn_code || "",
                    gst_percent: isImport ? 0 : (product.gst_percent || ""),
                    measurement_unit: product.measurement_unit_name || prev.measurement_unit || "",
                    product_capacity: product.capacity ?? "",
                    product_type_name: product.product_type_name || "",
                }));
            }
        }
    };

    const handleAddItem = (e) => {
        e.preventDefault();
        e.stopPropagation();

        // Validate required fields before adding to table
        const validationErrors = {};

        // Product validation (mandatory)
        if (!currentItem.product_id) {
            validationErrors.product_id = "Product is required";
        } else {
            // Check for duplicate products
            const productId = parseInt(currentItem.product_id);
            const isDuplicate = formData.items.some(item => item.product_id === productId);
            if (isDuplicate) {
                validationErrors.product_id = "This product is already added. Please remove it first or update the quantity.";
            }
        }

        // Rate validation (mandatory)
        if (!currentItem.rate || currentItem.rate === "" || Number(currentItem.rate) <= 0) {
            validationErrors.rate = "Rate is required and must be greater than 0";
        }

        // Quantity validation (mandatory)
        if (!currentItem.quantity || currentItem.quantity === "" || Number(currentItem.quantity) <= 0) {
            validationErrors.quantity = "Quantity is required and must be greater than 0";
        }

        // GST validation (mandatory for domestic; forced 0 for import)
        if (isImport) {
            // Import PO: GST always 0 — no validation needed
        } else if (currentItem.gst_percent === "" || currentItem.gst_percent === null || currentItem.gst_percent === undefined) {
            validationErrors.gst_percent = "GST % is required";
        } else if (Number(currentItem.gst_percent) < 0) {
            validationErrors.gst_percent = "GST % cannot be negative";
        } else if (Number(currentItem.gst_percent) > 100) {
            validationErrors.gst_percent = "GST % cannot exceed 100%";
        }

        const discountPreview = previewLineDiscount({
            quantity: currentItem.quantity,
            rate: currentItem.rate,
            discount_percent: currentItem.discount_percent,
            discount_amount: currentItem.discount_amount,
            discount_basis: currentItem.discount_basis,
        });
        if (discountPreview.invalid) {
            if (currentItem.discount_basis === "amount") {
                validationErrors.discount_amount = "Discount amount cannot exceed unit rate";
            } else {
                validationErrors.discount_percent = "Discount % must be between 0 and 100";
            }
        }

        // If validation fails, show errors and don't add item
        if (Object.keys(validationErrors).length > 0) {
            setItemErrors(validationErrors);
            return;
        }

        // All validations passed - add item to table
        const product = options.products.find((p) => p.id === parseInt(currentItem.product_id));

        const newItem = {
            product_id: parseInt(currentItem.product_id),
            product_name: currentItem.product_name || product?.product_name || "",
            hsn_code: currentItem.hsn_code || (product?.hsn_ssn_code || ""),
            rate: parseFloat(currentItem.rate),
            per_watt_rate: currentItem.per_watt_rate ? parseFloat(currentItem.per_watt_rate) : null,
            quantity: parseInt(currentItem.quantity),
            discount_percent: discountPreview.discount_percent,
            discount_amount: discountPreview.discount_amount,
            discount_basis: discountPreview.discount_basis,
            gst_percent: isImport ? 0 : parseFloat(currentItem.gst_percent),
            measurement_unit: currentItem.measurement_unit || product?.measurement_unit?.unit || "",
            product_capacity: currentItem.product_capacity || product?.capacity || "",
            product_type_name: currentItem.product_type_name || product?.product_type_name || "",
        };

        setFormData((prev) => ({
            ...prev,
            items: [...prev.items, newItem],
        }));

        // Clear the input fields and errors
        setCurrentItem({
            product_id: "",
            product_name: "",
            hsn_code: "",
            rate: "",
            per_watt_rate: "",
            quantity: "",
            discount_percent: "",
            discount_amount: "",
            discount_basis: "percent",
            gst_percent: isImport ? 0 : "",
            measurement_unit: "",
            product_capacity: "",
            product_type_name: "",
        });
        setItemErrors({});
    };

    const handleRemoveItem = (index) => {
        setFormData((prev) => ({
            ...prev,
            items: prev.items.filter((_, i) => i !== index),
        }));
        // Clear errors for this row and reindex remaining errors
        setTableItemErrors((prev) => {
            const newErrors = {};
            Object.keys(prev).forEach((key) => {
                const keyIndex = parseInt(key);
                if (keyIndex < index) {
                    newErrors[keyIndex] = prev[keyIndex];
                } else if (keyIndex > index) {
                    newErrors[keyIndex - 1] = prev[keyIndex];
                }
            });
            return newErrors;
        });
    };

    const calculateTotals = () => {
        let totalQuantity = 0;
        let taxableAmountFc = 0;
        let totalGstAmountFc = 0;

        formData.items.forEach((item) => {
            totalQuantity += item.quantity;
            const discount = previewLineDiscount({
                quantity: item.quantity,
                rate: item.rate,
                discount_percent: item.discount_percent,
                discount_amount: item.discount_amount,
                discount_basis: item.discount_basis,
            });
            const itemTaxable = discount.taxable ?? Math.max(0, discount.lineValue - (discount.line_discount ?? 0));
            const gstPercent = isImport ? 0 : item.gst_percent;
            const itemGst = (itemTaxable * gstPercent) / 100;
            taxableAmountFc += itemTaxable;
            totalGstAmountFc += itemGst;
        });

        const grandTotalFc = taxableAmountFc + totalGstAmountFc;
        const rate = isImport && Number.isFinite(exchangeRateNum) && exchangeRateNum > 0 ? exchangeRateNum : 1;
        const taxableAmount = isImport
            ? parseFloat((taxableAmountFc * rate).toFixed(2))
            : parseFloat(taxableAmountFc.toFixed(2));
        const totalGstAmount = isImport
            ? parseFloat((totalGstAmountFc * rate).toFixed(2))
            : parseFloat(totalGstAmountFc.toFixed(2));
        const grandTotal = parseFloat((taxableAmount + totalGstAmount).toFixed(2));
        const finalAmount = Math.round(grandTotal);
        const roundOffAmount = parseFloat((finalAmount - grandTotal).toFixed(2));

        return {
            total_quantity: totalQuantity,
            taxable_amount_fc: parseFloat(taxableAmountFc.toFixed(2)),
            total_gst_amount_fc: parseFloat(totalGstAmountFc.toFixed(2)),
            grand_total_fc: parseFloat(grandTotalFc.toFixed(2)),
            taxable_amount: taxableAmount,
            total_gst_amount: totalGstAmount,
            grand_total: grandTotal,
            final_amount: parseFloat(finalAmount.toFixed(2)),
            round_off_amount: roundOffAmount,
        };
    };

    const handleSubmit = (e) => {
        e.preventDefault();

        const validationErrors = {};

        // Required field validations
        if (!formData.supplier_id) {
            validationErrors.supplier_id = "Supplier is required";
        }
        if (!formData.bill_to_id) {
            validationErrors.bill_to_id = "Bill To (Company) is required";
        }
        if (!formData.ship_to_id) {
            validationErrors.ship_to_id = "Ship To (Warehouse) is required";
        }
        if (!formData.po_date) {
            validationErrors.po_date = "PO Date is required";
        }
        if (!formData.due_date) {
            validationErrors.due_date = "Due Date is required";
        }

        if (isImport && !(Number(formData.exchange_rate) > 0)) {
            validationErrors.exchange_rate = "Exchange rate is required and must be greater than 0";
        }

        // Date validation: due_date should be after or equal to po_date
        if (formData.po_date && formData.due_date) {
            const poDate = new Date(formData.po_date);
            const dueDate = new Date(formData.due_date);
            if (dueDate < poDate) {
                validationErrors.due_date = "Due Date must be on or after PO Date";
            }
        }

        // Items validation - validate all table rows on submit
        const tableErrors = {};
        if (formData.items.length === 0) {
            validationErrors.items = "At least one item is required";
        } else {
            // Validate each item in the table (mandatory: product, quantity, rate, GST)
            formData.items.forEach((item, index) => {
                const itemErrors = {};
                let hasError = false;

                // Product validation (mandatory)
                if (!item.product_id) {
                    itemErrors.product_id = "Product is required";
                    hasError = true;
                }

                // Rate validation (mandatory)
                if (!item.rate || item.rate <= 0) {
                    itemErrors.rate = "Rate is required and must be greater than 0";
                    hasError = true;
                }

                // Quantity validation (mandatory)
                if (!item.quantity || item.quantity <= 0) {
                    itemErrors.quantity = "Quantity is required and must be greater than 0";
                    hasError = true;
                }

                // GST validation (mandatory for domestic; forced 0 for import)
                if (isImport) {
                    // Import: GST forced to 0
                } else if (item.gst_percent === null || item.gst_percent === undefined) {
                    itemErrors.gst_percent = "GST % is required";
                    hasError = true;
                } else if (item.gst_percent < 0) {
                    itemErrors.gst_percent = "GST % cannot be negative";
                    hasError = true;
                } else if (item.gst_percent > 100) {
                    itemErrors.gst_percent = "GST % cannot exceed 100%";
                    hasError = true;
                }

                const lineDiscount = previewLineDiscount({
                    quantity: item.quantity,
                    rate: item.rate,
                    discount_percent: item.discount_percent,
                    discount_amount: item.discount_amount,
                    discount_basis: item.discount_basis,
                });
                if (lineDiscount.invalid) {
                    if (item.discount_basis === "amount") {
                        itemErrors.discount_amount = "Discount amount cannot exceed unit rate";
                    } else {
                        itemErrors.discount_percent = "Discount % must be between 0 and 100";
                    }
                    hasError = true;
                }

                // Check for duplicate products
                const duplicateIndex = formData.items.findIndex((itm, idx) =>
                    idx !== index && itm.product_id === item.product_id && item.product_id
                );
                if (duplicateIndex !== -1) {
                    itemErrors.product_id = "This product is already added in another row";
                    hasError = true;
                }

                if (hasError) {
                    tableErrors[index] = itemErrors;
                }
            });

            if (Object.keys(tableErrors).length > 0) {
                validationErrors.items = isImport
                    ? "Please fix errors in the items table. All items must have Product, Quantity, and Rate"
                    : "Please fix errors in the items table. All items must have Product, Quantity, Rate, and GST %";
                setTableItemErrors(tableErrors);
            } else {
                setTableItemErrors({});
            }
        }

        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);
            // Scroll to first error or items table if items have errors
            if (validationErrors.items) {
                const itemsSection = document.querySelector('[data-items-section]');
                if (itemsSection) {
                    itemsSection.scrollIntoView({ behavior: "smooth", block: "center" });
                }
            } else {
                const firstErrorField = Object.keys(validationErrors)[0];
                const element = document.querySelector(`[name="${firstErrorField}"]`);
                if (element) {
                    element.scrollIntoView({ behavior: "smooth", block: "center" });
                }
            }
            return;
        }

        setErrors({});
        setTableItemErrors({});

        const totals = calculateTotals();
        const itemsPayload = isImport
            ? formData.items.map((item) => ({ ...item, gst_percent: 0 }))
            : formData.items;
        const payload = {
            ...formData,
            supplier_id: parseInt(formData.supplier_id),
            bill_to_id: parseInt(formData.bill_to_id),
            ship_to_id: parseInt(formData.ship_to_id),
            currency_code: currencyCode,
            is_import: isImport,
            exchange_rate: isImport ? Number(formData.exchange_rate) : 1,
            items: itemsPayload,
            ...totals,
        };

        onSubmit(payload, uploadedFiles);
    };

    const handleFileUpload = (e) => {
        const files = Array.from(e.target.files);
        setUploadedFiles((prev) => [...prev, ...files]);
        e.target.value = ""; // Reset input
    };

    const handleRemoveUploadedFile = (index) => {
        setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
    };

    const handleDeleteAttachmentClick = (poId, attachmentIndex) => {
        setAttachmentToDelete({ poId, attachmentIndex });
        setDeleteAttachmentDialogOpen(true);
    };

    const handleDeleteAttachmentConfirm = async () => {
        if (!attachmentToDelete) return;
        setDeletingAttachment(true);
        try {
            await purchaseOrderService.deleteAttachment(attachmentToDelete.poId, attachmentToDelete.attachmentIndex);
            setAttachments((prev) => prev.filter((_, i) => i !== attachmentToDelete.attachmentIndex));
            setDeleteAttachmentDialogOpen(false);
            setAttachmentToDelete(null);
        } catch (error) {
            console.error("Error deleting attachment:", error);
            toastError(error?.response?.data?.message || "Failed to delete attachment");
        } finally {
            setDeletingAttachment(false);
        }
    };

    const handleDownloadAttachment = async (poId, attachmentIndex) => {
        try {
            const response = await purchaseOrderService.getAttachmentUrl(poId, attachmentIndex);
            const url = response.result?.url || response.url;
            if (url) {
                // Open signed URL in new tab (token-based access to private file)
                window.open(url, "_blank");
            } else {
                toastError("Failed to get download URL");
            }
        } catch (error) {
            console.error("Error downloading attachment:", error);
            toastError(error?.response?.data?.message || "Failed to download attachment");
        }
    };

    const formatFileSize = (bytes) => {
        if (bytes === 0) return "0 Bytes";
        const k = 1024;
        const sizes = ["Bytes", "KB", "MB", "GB"];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return Math.round(bytes / Math.pow(k, i) * 100) / 100 + " " + sizes[i];
    };

    if (loadingOptions) {
        return (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 200 }}>
                <CircularProgress />
            </Box>
        );
    }

    const totals = calculateTotals();
    const selectedWarehouse = options.warehouses.find((w) => Number(w.id) === Number(formData.ship_to_id)) || null;
    const sellerState = String(supplierDetails.state || "").trim();
    const sellerGstin = String(supplierDetails.gstin || "").trim();
    const sellerStateId = supplierDetails.state_id || null;
    const buyerState = String(
        selectedWarehouse?.state?.name ||
        selectedWarehouse?.state_name ||
        selectedWarehouse?.state ||
        ""
    ).trim();
    const buyerStateId =
        selectedWarehouse?.branch?.state_id ||
        selectedWarehouse?.state?.id ||
        selectedWarehouse?.state_id ||
        null;
    const buyerGstin = String(
        selectedWarehouse?.branch?.gst_number ||
        selectedWarehouse?.branch_gst_number ||
        selectedWarehouse?.gst_number ||
        ""
    ).trim();
    const gstType = resolvePoGstTypeForUi({
        isImport,
        supplierGstin: sellerGstin,
        branchGstin: buyerGstin,
        supplierStateId: sellerStateId,
        branchStateId: buyerStateId,
        supplierState: sellerState,
        branchState: buyerState,
    });
    const isIgst = gstType === "IGST";
    const isImportGst = gstType === "IMPORT";
    const applicableGstLabel = isImportGst
        ? "Import – no domestic GST"
        : isIgst
            ? "IGST"
            : "CGST / SGST";
    const applicableGstValue = isImportGst
        ? formatMoneyAmount(0, currencyCode)
        : isIgst
            ? `₹${totals.total_gst_amount.toFixed(2)}`
            : `₹${(totals.total_gst_amount / 2).toFixed(2)} / ₹${(totals.total_gst_amount / 2).toFixed(2)}`;
    const signedRoundOff = (val) => {
        const n = Number(val) || 0;
        const sign = n > 0 ? "+" : n < 0 ? "-" : "";
        return `${sign}₹${Math.abs(n).toFixed(2)}`;
    };
    const displayExchangeRate = isImport && Number.isFinite(exchangeRateNum) && exchangeRateNum > 0 ? exchangeRateNum : 0;

    return (
        <Box>
            <FormContainer>
                <form id="purchase-order-form" onSubmit={handleSubmit} onKeyDown={preventEnterSubmit} className="mx-auto ml-2 pr-1 max-w-full" noValidate>
                    {serverError && (
                        <Alert severity="error" sx={{ mb: 1 }} onClose={onClearServerError}>
                            {serverError}
                        </Alert>
                    )}

                    <div className="w-full">
                        {isImport && (
                            <div className="mb-1 flex items-center gap-2">
                                <Badge variant="accent">Import PO</Badge>
                                <Typography variant="caption" color="text.secondary">
                                    Supplier country differs from ship-to warehouse country
                                </Typography>
                            </div>
                        )}
                        <FormSection title="General" className="mt-0">
                        <FormGrid cols={2} className="lg:grid-cols-4 gap-1.5">
                            <DateField
                                name="po_date"
                                label="PO Date"
                                placeholder="Select PO date"
                                value={formData.po_date}
                                onChange={handleChange}
                                required
                                error={!!errors.po_date}
                                helperText={errors.po_date}
                            />
                            <DateField
                                name="due_date"
                                label="Due Date"
                                placeholder="Select due date"
                                value={formData.due_date}
                                onChange={handleChange}
                                required
                                error={!!errors.due_date}
                                helperText={errors.due_date}
                                minDate={formData.po_date || undefined}
                            />
                            <AutocompleteField
                                label="Supplier *"
                                placeholder="Search and select supplier"
                                options={[]}
                                asyncLoadOptions={async (q) => {
                                    const res = await supplierService.getSuppliers({ q: q || undefined, limit: 20 });
                                    const data = res?.result?.data ?? res?.data ?? [];
                                    return Array.isArray(data) ? data : [];
                                }}
                                resolveOptionById={async (id) => {
                                    if (id == null || id === "") return null;
                                    const s = await supplierService.getSupplierById(id);
                                    const row = s?.result ?? s;
                                    return row ? { id: row.id, supplier_name: row.supplier_name, supplier_code: row.supplier_code } : null;
                                }}
                                getOptionLabel={(s) => (s?.supplier_name ? `${s.supplier_name} (${s.supplier_code ?? ""})` : String(s?.id ?? ""))}
                                value={formData.supplier_id ? { id: formData.supplier_id } : null}
                                onChange={(e, newValue) => handleChange({ target: { name: "supplier_id", value: newValue?.id ?? "" } })}
                                required
                                error={!!errors.supplier_id}
                                helperText={errors.supplier_id}
                            />
                            <AutocompleteField
                                label="Bill To (Company) *"
                                placeholder="Search and select company"
                                options={options.companies}
                                getOptionLabel={(c) => (c?.company_name ? `${c.company_name} (${c.company_code ?? ""})` : String(c?.id ?? ""))}
                                value={options.companies.find((c) => c.id === parseInt(formData.bill_to_id)) || (formData.bill_to_id ? { id: formData.bill_to_id } : null)}
                                onChange={(e, newValue) => handleChange({ target: { name: "bill_to_id", value: newValue?.id ?? "" } })}
                                required
                                error={!!errors.bill_to_id}
                                helperText={errors.bill_to_id}
                            />
                            <AutocompleteField
                                label="Ship To (Warehouse) *"
                                placeholder="Search and select warehouse"
                                options={options.warehouses}
                                getOptionLabel={(w) => w?.name ?? String(w?.id ?? "")}
                                value={options.warehouses.find((w) => w.id === parseInt(formData.ship_to_id)) || (formData.ship_to_id ? { id: formData.ship_to_id } : null)}
                                onChange={(e, newValue) => handleChange({ target: { name: "ship_to_id", value: newValue?.id ?? "" } })}
                                required
                                error={!!errors.ship_to_id}
                                helperText={errors.ship_to_id}
                            />
                            {isImport && (
                                <>
                                    <Input
                                        name="currency_code"
                                        label="Currency"
                                        value={currencyCode}
                                        onChange={() => {}}
                                        disabled
                                    />
                                    <Input
                                        name="exchange_rate"
                                        label={`Exchange rate (INR per 1 ${currencyCode})`}
                                        placeholder="Enter exchange rate"
                                        type="number"
                                        value={formData.exchange_rate}
                                        onChange={handleChange}
                                        inputProps={{ min: 0, step: 0.000001 }}
                                        required
                                        error={!!errors.exchange_rate}
                                        helperText={errors.exchange_rate}
                                    />
                                </>
                            )}
                            <Input
                                name="payment_terms"
                                label="Payment Terms"
                                placeholder="Enter payment terms"
                                value={formData.payment_terms}
                                onChange={handleChange}
                            />
                            <Input
                                name="delivery_terms"
                                label="Delivery Terms"
                                placeholder="Enter delivery terms"
                                value={formData.delivery_terms}
                                onChange={handleChange}
                            />
                            <Input
                                name="dispatch_terms"
                                label="Dispatch Terms"
                                placeholder="Enter dispatch terms"
                                value={formData.dispatch_terms}
                                onChange={handleChange}
                            />
                            <div className="md:col-span-2 lg:col-span-2">
                                <Input
                                    name="remarks"
                                    label="Remarks"
                                    placeholder="Enter any additional remarks"
                                    value={formData.remarks}
                                    onChange={handleChange}
                                    multiline
                                    rows={1}
                                />
                            </div>
                            {pdfTerms.length > 0 && (
                                <div className="flex items-end pb-0.5">
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        className="h-8 text-xs whitespace-nowrap"
                                        onClick={() => setPdfTermsOpen(true)}
                                    >
                                        PDF terms ({pdfTerms.length})
                                    </Button>
                                </div>
                            )}
                        </FormGrid>
                        </FormSection>
                    </div>

                    <FormSection title="Items" className="mt-1" data-items-section>
                        {errors.items && (
                            <Alert severity="error" sx={{ mb: 1 }}>
                                {errors.items}
                            </Alert>
                        )}

                        {/* Add Item Form */}
                        <Paper variant="outlined" sx={{ px: 0.5, py: 0.375, mb: 0.5 }}>
                            <div className="flex flex-wrap gap-1.5 items-start w-full">
                                <div className="flex-[2_2_200px] min-w-[200px]">
                                    <AutocompleteField
                                        label="Product *"
                                        placeholder="Search and select product"
                                        options={[]}
                                        asyncLoadOptions={async (q) => {
                                            const res = await productService.getProducts({ q: q || undefined, limit: 20, visibility: "active" });
                                            const data = res?.result?.data ?? res?.data ?? [];
                                            return Array.isArray(data) ? data : [];
                                        }}
                                        resolveOptionById={async (id) => {
                                            if (id == null || id === "") return null;
                                            const p = await productService.getProductById(id);
                                            const row = p?.result ?? p;
                                            return row
                                                ? {
                                                    id: row.id,
                                                    product_name: row.product_name,
                                                    model_number: row.model_number ?? null,
                                                    hsn_ssn_code: row.hsn_ssn_code,
                                                    gst_percent: row.gst_percent,
                                                    measurement_unit_name: row.measurement_unit_name || null,
                                                    capacity: row.capacity ?? null,
                                                    product_type_name: row.product_type_name || null,
                                                }
                                                : null;
                                        }}
                                        getOptionLabel={(p) => formatProductAutocompleteLabel(p) || String(p?.id ?? "")}
                                        value={currentItem.product_id ? { id: currentItem.product_id } : null}
                                        onChange={(e, newValue) => {
                                            handleItemChange({ target: { name: "product_id", value: newValue?.id ?? "" } });
                                            if (newValue) {
                                                setCurrentItem((prev) => ({
                                                    ...prev,
                                                    product_id: newValue.id ?? prev.product_id,
                                                    product_name: newValue.product_name ?? prev.product_name,
                                                    hsn_code: newValue.hsn_ssn_code ?? prev.hsn_code,
                                                    gst_percent: isImport ? 0 : (newValue.gst_percent ?? prev.gst_percent),
                                                    measurement_unit:
                                                        newValue.measurement_unit_name ||
                                                        prev.measurement_unit ||
                                                        "",
                                                    product_capacity: newValue.capacity ?? prev.product_capacity ?? "",
                                                    product_type_name: newValue.product_type_name ?? prev.product_type_name ?? "",
                                                }));
                                            }
                                        }}
                                        error={!!itemErrors.product_id}
                                        helperText={itemErrors.product_id}
                                        required
                                    />
                                </div>
                                <div className="flex-1 min-w-[100px]">
                                    <Input
                                        name="hsn_code"
                                        label="HSN Code"
                                        placeholder="Enter HSN"
                                        value={currentItem.hsn_code}
                                        onChange={handleItemChange}
                                        error={!!itemErrors.hsn_code}
                                        helperText={itemErrors.hsn_code}
                                    />
                                </div>
                                <div className="flex-1 min-w-[100px]">
                                    <Input
                                        name="quantity"
                                        label={
                                            currentItem.measurement_unit
                                                ? `Qty (${currentItem.measurement_unit})`
                                                : "Qty"
                                        }
                                        placeholder="Enter qty"
                                        type="number"
                                        value={currentItem.quantity}
                                        onChange={handleItemChange}
                                        inputProps={{ min: 1 }}
                                        error={!!itemErrors.quantity}
                                        helperText={itemErrors.quantity}
                                        required
                                    />
                                </div>
                                {String(currentItem.product_type_name || "").trim().toLowerCase() === "panel" && (
                                    <div className="flex-1 min-w-[100px]">
                                        <Input
                                            name="per_watt_rate"
                                            label={isImport ? `Per Watt (${currencyCode})` : "Per Watt (₹)"}
                                            placeholder="Enter rate"
                                            type="number"
                                            value={currentItem.per_watt_rate}
                                            onChange={handleItemChange}
                                            inputProps={{ min: 0, step: 0.0001 }}
                                        />
                                    </div>
                                )}
                                <div className="flex-1 min-w-[100px]">
                                    <Input
                                        name="rate"
                                        label={isImport ? `Rate (${currencyCode})` : "Rate (₹)"}
                                        placeholder="Enter rate"
                                        type="number"
                                        value={currentItem.rate}
                                        onChange={handleItemChange}
                                        inputProps={{ min: 0, step: 0.01 }}
                                        error={!!itemErrors.rate}
                                        helperText={itemErrors.rate}
                                        required
                                    />
                                </div>
                                <div className="flex-1 min-w-[90px]">
                                    <Input
                                        name="discount_percent"
                                        label="Disc % / Qty"
                                        type="number"
                                        placeholder="%"
                                        value={currentItem.discount_percent}
                                        onChange={handleItemChange}
                                        inputProps={{ min: 0, max: 100, step: 0.01 }}
                                        error={!!itemErrors.discount_percent}
                                        helperText={itemErrors.discount_percent}
                                    />
                                </div>
                                <div className="flex-1 min-w-[110px]">
                                    <Input
                                        name="discount_amount"
                                        label="Disc Amt / Qty"
                                        type="number"
                                        placeholder="Amt"
                                        value={currentItem.discount_amount}
                                        onChange={handleItemChange}
                                        inputProps={{ min: 0, step: 1 }}
                                        error={!!itemErrors.discount_amount}
                                        helperText={itemErrors.discount_amount}
                                    />
                                </div>
                                {!isImport && (
                                    <div className="flex-1 min-w-[90px]">
                                        <Input
                                            name="gst_percent"
                                            label="GST %"
                                            placeholder="%"
                                            type="number"
                                            value={currentItem.gst_percent}
                                            onChange={handleItemChange}
                                            inputProps={{ min: 0, step: 0.01, max: 100 }}
                                            error={!!itemErrors.gst_percent}
                                            helperText={itemErrors.gst_percent}
                                            required
                                        />
                                    </div>
                                )}
                                <div className="flex-none pt-[22px]">
                                    <Button
                                        type="button"
                                        variant="default"
                                        size="sm"
                                        startIcon={<AddIcon />}
                                        onClick={handleAddItem}
                                        className="h-10"
                                    >
                                        Add
                                    </Button>
                                </div>
                            </div>
                        </Paper>

                        {/* Items Table with Price Details */}
                        {formData.items.length > 0 && (
                            <TableContainer component={Paper} sx={{ maxHeight: 400 }}>
                                <Table size="small" stickyHeader sx={{ '& .MuiTableCell-root': { px: 0.75, py: 0.375, fontSize: '0.75rem', lineHeight: 1.25, whiteSpace: 'nowrap' }, '& .MuiTableCell-head': { py: 0.375, fontWeight: 600, fontSize: '0.625rem', textTransform: 'uppercase', letterSpacing: '0.03em' } }}>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Product</TableCell>
                                            <TableCell>HSN Code</TableCell>
                                            <TableCell align="right">Qty</TableCell>
                                            <TableCell align="right">{isImport ? `Per Watt (${currencyCode}/W)` : "Per Watt (₹/W)"}</TableCell>
                                            <TableCell align="right">{isImport ? `Rate (${currencyCode})` : "Rate (₹)"}</TableCell>
                                            <TableCell align="right">Disc % / Qty</TableCell>
                                            <TableCell align="right">Disc Amt / Qty</TableCell>
                                            {!isImport && <TableCell align="right">GST %</TableCell>}
                                            <TableCell align="right">Taxable Amount</TableCell>
                                            {!isImport && <TableCell align="right">GST Amount</TableCell>}
                                            <TableCell align="right">Total Amount</TableCell>
                                            <TableCell>Actions</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {formData.items.map((item, index) => {
                                            const displayLabel = item.product_name ?? item.product?.product_name;
                                            const lineDiscount = previewLineDiscount({
                                                quantity: item.quantity,
                                                rate: item.rate,
                                                discount_percent: item.discount_percent,
                                                discount_amount: item.discount_amount,
                                                discount_basis: item.discount_basis,
                                            });
                                            const itemTaxableFc = lineDiscount.taxable ?? Math.max(0, lineDiscount.lineValue - (lineDiscount.line_discount ?? 0));
                                            const itemGstFc = isImport ? 0 : (itemTaxableFc * item.gst_percent) / 100;
                                            const itemTotalFc = itemTaxableFc + itemGstFc;
                                            const productTypeName = String(item.product_type_name || item.product?.productType?.name || "").trim().toLowerCase();
                                            const capacity = Number(item.product_capacity ?? item.product?.capacity);
                                            const isPanelWithCapacity = productTypeName === "panel" && Number.isFinite(capacity) && capacity > 0;
                                            const derivedPerWatt = isPanelWithCapacity
                                                ? (item.per_watt_rate ?? (Number(item.rate) > 0 ? Number(item.rate) / capacity : null))
                                                : null;
                                            const rowErrors = tableItemErrors[index] || {};
                                            const hasRowError = Object.keys(rowErrors).length > 0;

                                            return (
                                                <TableRow
                                                    key={index}
                                                    sx={{
                                                        bgcolor: hasRowError ? "error.light" : "inherit",
                                                        "&:hover": {
                                                            bgcolor: hasRowError ? "error.light" : "action.hover",
                                                        },
                                                    }}
                                                >
                                                    <TableCell>
                                                        {displayLabel || <Typography color="error" variant="caption">- Select Product -</Typography>}
                                                        {rowErrors.product_id && (
                                                            <Typography variant="caption" color="error" display="block">
                                                                {rowErrors.product_id}
                                                            </Typography>
                                                        )}
                                                    </TableCell>
                                                    <TableCell>{item.hsn_code || "-"}</TableCell>
                                                    <TableCell align="right">
                                                        {item.quantity} {item.measurement_unit ? `(${item.measurement_unit})` : ""}
                                                        {rowErrors.quantity && (
                                                            <Typography variant="caption" color="error" display="block">
                                                                {rowErrors.quantity}
                                                            </Typography>
                                                        )}
                                                    </TableCell>
                                                    <TableCell align="right">
                                                        {derivedPerWatt && Number(derivedPerWatt) > 0
                                                            ? (isImport
                                                                ? formatFcWithInr(derivedPerWatt, displayExchangeRate, currencyCode)
                                                                : `₹${Number(derivedPerWatt).toFixed(2)}`)
                                                            : "-"}
                                                    </TableCell>
                                                    <TableCell align="right">
                                                        {item.rate > 0
                                                            ? (isImport
                                                                ? formatFcWithInr(item.rate, displayExchangeRate, currencyCode)
                                                                : `₹${parseFloat(item.rate).toFixed(2)}`)
                                                            : <Typography color="error" variant="caption">Invalid</Typography>}
                                                        {rowErrors.rate && (
                                                            <Typography variant="caption" color="error" display="block">
                                                                {rowErrors.rate}
                                                            </Typography>
                                                        )}
                                                    </TableCell>
                                                    <TableCell align="right">
                                                        {Number(item.discount_percent) > 0 ? `${item.discount_percent}%` : "–"}
                                                        {rowErrors.discount_percent && (
                                                            <Typography variant="caption" color="error" display="block">
                                                                {rowErrors.discount_percent}
                                                            </Typography>
                                                        )}
                                                    </TableCell>
                                                    <TableCell align="right">
                                                        {Number(item.discount_amount) > 0 ? item.discount_amount : "–"}
                                                        {rowErrors.discount_amount && (
                                                            <Typography variant="caption" color="error" display="block">
                                                                {rowErrors.discount_amount}
                                                            </Typography>
                                                        )}
                                                    </TableCell>
                                                    {!isImport && (
                                                        <TableCell align="right">
                                                            {item.gst_percent >= 0 && item.gst_percent <= 100 ? `${item.gst_percent}%` : <Typography color="error" variant="caption">Invalid</Typography>}
                                                            {rowErrors.gst_percent && (
                                                                <Typography variant="caption" color="error" display="block">
                                                                    {rowErrors.gst_percent}
                                                                </Typography>
                                                            )}
                                                        </TableCell>
                                                    )}
                                                    <TableCell align="right">
                                                        {isImport
                                                            ? formatFcWithInr(itemTaxableFc, displayExchangeRate, currencyCode)
                                                            : `₹${itemTaxableFc.toFixed(2)}`}
                                                    </TableCell>
                                                    {!isImport && (
                                                        <TableCell align="right">₹{itemGstFc.toFixed(2)}</TableCell>
                                                    )}
                                                    <TableCell align="right">
                                                        <strong>
                                                            {isImport
                                                                ? formatFcWithInr(itemTotalFc, displayExchangeRate, currencyCode)
                                                                : `₹${itemTotalFc.toFixed(2)}`}
                                                        </strong>
                                                    </TableCell>
                                                    <TableCell>
                                                        <IconButton
                                                            size="small"
                                                            color="error"
                                                            onClick={() => handleRemoveItem(index)}
                                                        >
                                                            <DeleteIcon />
                                                        </IconButton>
                                                    </TableCell>
                                                </TableRow>
                                            );
                                        })}
                                    </TableBody>
                                </Table>
                            </TableContainer>
                        )}

                        {/* Totals Summary */}
                        {formData.items.length > 0 && (
                            <Paper sx={{ px: 0.75, py: 0.5, mt: 0.5, bgcolor: "grey.50" }}>
                                <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
                                    <Box
                                        sx={{
                                            minWidth: 240,
                                            display: "flex",
                                            flexDirection: "column",
                                            gap: 0.25,
                                            "& .MuiTypography-root": { fontSize: 12, lineHeight: 1.25 },
                                        }}
                                    >
                                        <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                                            <Typography variant="caption" color="text.secondary">Total Quantity</Typography>
                                            <Typography variant="caption" fontWeight={600}>{totals.total_quantity}</Typography>
                                        </Box>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                                            <Typography variant="caption" color="text.secondary">Taxable Amount</Typography>
                                            <Typography variant="caption" fontWeight={600}>
                                                {isImport
                                                    ? formatFcWithInr(totals.taxable_amount_fc, displayExchangeRate, currencyCode)
                                                    : `₹${totals.taxable_amount.toFixed(2)}`}
                                            </Typography>
                                        </Box>
                                        <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                                            <Typography variant="caption" color="text.secondary">{applicableGstLabel}</Typography>
                                            <Typography variant="caption" fontWeight={600}>{applicableGstValue}</Typography>
                                        </Box>
                                        {!isImport && (
                                            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                                                <Typography variant="caption" color="text.secondary">Total GST Amount</Typography>
                                                <Typography variant="caption" fontWeight={600}>₹{totals.total_gst_amount.toFixed(2)}</Typography>
                                            </Box>
                                        )}
                                        <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                                            <Typography variant="caption" color="text.secondary">Grand Total</Typography>
                                            <Typography variant="caption" fontWeight={600}>
                                                {isImport
                                                    ? formatFcWithInr(totals.grand_total_fc, displayExchangeRate, currencyCode)
                                                    : `₹${totals.grand_total.toFixed(2)}`}
                                            </Typography>
                                        </Box>
                                        <Box sx={{ borderTop: "1px solid", borderColor: "divider", pt: 0.5, mt: 0.25, display: "flex", flexDirection: "column", gap: 0.25 }}>
                                            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                                                <Typography variant="caption" color="text.secondary">Round Off</Typography>
                                                <Typography variant="caption" fontWeight={600}>{signedRoundOff(totals.round_off_amount)}</Typography>
                                            </Box>
                                            <Box sx={{ display: "flex", justifyContent: "space-between", gap: 2 }}>
                                                <Typography variant="body2" fontWeight={700}>Final Amount{isImport ? " (INR)" : ""}</Typography>
                                                <Typography variant="body2" fontWeight={700}>₹{Number(totals.final_amount).toFixed(2)}</Typography>
                                            </Box>
                                        </Box>
                                    </Box>
                                </Box>
                            </Paper>
                        )}
                    </FormSection>

                    <FormSection title="Attachments" className="mt-1">
                        <Paper variant="outlined" sx={{ px: 0.5, py: 0.375 }}>
                            <FormGrid cols={2} className="lg:grid-cols-4 gap-1.5 mb-0.5">
                                <div className="md:col-span-2 lg:col-span-3">
                                    <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.3 }}>
                                        Private files · signed URL download
                                    </Typography>
                                </div>

                                {/* Upload New Files */}
                                <div className="flex items-end md:col-span-2 lg:col-span-1">
                                    <Button
                                        variant="outline"
                                        size="sm"
                                        disabled={loading}
                                        startIcon={<CloudUploadIcon />}
                                        type="button"
                                        fullWidth
                                        onClick={() => fileInputRef.current?.click()}
                                    >
                                        Upload Documents
                                    </Button>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        hidden
                                        multiple
                                        disabled={loading}
                                        onChange={handleFileUpload}
                                        accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png"
                                    />
                                </div>
                            </FormGrid>

                            {/* New Files to Upload */}
                            {uploadedFiles.length > 0 && (
                                <Box sx={{ mb: 0.5 }}>
                                    <Typography variant="caption" fontWeight={600} sx={{ display: "block", mb: 0.25 }}>New files</Typography>
                                    {uploadedFiles.map((file, index) => (
                                        <Box key={index} sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.375 }}>
                                            <AttachFileIcon sx={{ fontSize: 16 }} />
                                            <Typography variant="caption" sx={{ flex: 1 }}>
                                                {file.name} ({formatFileSize(file.size)})
                                            </Typography>
                                            <IconButton
                                                size="small"
                                                color="error"
                                                onClick={() => handleRemoveUploadedFile(index)}
                                            >
                                                <DeleteIcon fontSize="small" />
                                            </IconButton>
                                        </Box>
                                    ))}
                                </Box>
                            )}

                            {/* Existing Attachments */}
                            {attachments.length > 0 && (
                                <Box>
                                    <Typography variant="caption" fontWeight={600} sx={{ display: "block", mb: 0.25 }}>Existing</Typography>
                                    {attachments.map((attachment, index) => (
                                        <Box key={index} sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.375, px: 0.5, py: 0.25, bgcolor: "#f9f9f9", borderRadius: 0.5 }}>
                                            <AttachFileIcon sx={{ fontSize: 16 }} />
                                            <Typography variant="caption" sx={{ flex: 1 }}>
                                                {attachment.filename} ({formatFileSize(attachment.size || 0)})
                                            </Typography>
                                            <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10 }}>
                                                {attachment.uploaded_at ? new Date(attachment.uploaded_at).toLocaleDateString() : ""}
                                            </Typography>
                                            {defaultValues?.id && (
                                                <>
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => handleDownloadAttachment(defaultValues.id, index)}
                                                        title="Download (Signed URL - Valid for 1 hour)"
                                                    >
                                                        <GetAppIcon fontSize="small" />
                                                    </IconButton>
                                                    <IconButton
                                                        size="small"
                                                        color="error"
                                                        onClick={() => handleDeleteAttachmentClick(defaultValues.id, index)}
                                                        title="Delete"
                                                    >
                                                        <DeleteIcon fontSize="small" />
                                                    </IconButton>
                                                </>
                                            )}
                                        </Box>
                                    ))}
                                </Box>
                            )}

                            {attachments.length === 0 && uploadedFiles.length === 0 && (
                                <Typography variant="caption" color="text.secondary">
                                    No attachments
                                </Typography>
                            )}
                        </Paper>
                    </FormSection>
                </form>

                {/* Sticky Action Buttons */}
                <FormActions>
                    {onCancel && (
                        <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={loading}>
                            Cancel
                        </Button>
                    )}
                    <LoadingButton
                        type="submit"
                        form="purchase-order-form"
                        size="sm"
                        loading={loading}
                        className="min-w-[120px]"
                    >
                        {defaultValues?.id ? "Update" : "Create"}
                    </LoadingButton>
                </FormActions>
            </FormContainer>

            <Drawer
                anchor="right"
                open={pdfTermsOpen}
                onClose={() => setPdfTermsOpen(false)}
                PaperProps={{ sx: { width: { xs: "100%", sm: 440 }, maxWidth: "92vw" } }}
            >
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 1.5, py: 0.5, borderBottom: 1, borderColor: "divider" }}>
                    <Typography variant="subtitle2" fontWeight={600}>
                        Terms printed on the PDF
                    </Typography>
                    <IconButton size="small" aria-label="Close" onClick={() => setPdfTermsOpen(false)}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </Box>
                <ol className="list-decimal space-y-1.5 overflow-auto py-2 pl-8 pr-3 text-xs">
                    {pdfTerms.map((term, idx) => (
                        <li key={idx} className="whitespace-pre-line break-words">
                            {term.title ? <strong>{term.title}: </strong> : null}
                            {term.content}
                        </li>
                    ))}
                </ol>
                <p className="px-3 pb-3 text-xs text-muted-foreground">
                    Terms are managed in Masters → Terms &amp; Conditions. They are fixed on the PO when it is approved.
                </p>
            </Drawer>

            <AlertDialog open={deleteAttachmentDialogOpen} onOpenChange={(open) => { if (!open) { setDeleteAttachmentDialogOpen(false); setAttachmentToDelete(null); } }}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Attachment</AlertDialogTitle>
                        <AlertDialogDescription>
                            Are you sure you want to delete this attachment? This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deletingAttachment}>Cancel</AlertDialogCancel>
                        <AlertDialogAction variant="destructive" onClick={handleDeleteAttachmentConfirm} disabled={deletingAttachment} loading={deletingAttachment}>
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </Box>
    );
}

