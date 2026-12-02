"use client";

import { useState, useEffect, useRef } from "react";
import Input from "@/components/common/Input";
import AutocompleteField from "@/components/common/AutocompleteField";
import DateField from "@/components/common/DateField";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
import { Button } from "@/components/ui/button";
import { IconUpload } from "@tabler/icons-react";
import mastersService, { getDefaultState, getReferenceOptionsSearch } from "@/services/mastersService";
import orderService from "@/services/orderService";
import orderDocumentsService from "@/services/orderDocumentsService";
import { resolveDocumentUrl } from "@/services/apiClient";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";
import { useBasePriceEnabled } from "@/hooks/useBasePriceEnabled";
import AddressFields, { DEFAULT_COUNTRY, isIndiaCountry } from "@/components/common/AddressFields";
import { validatePostalCode } from "@/utils/validators";
import {
    LEGACY_ORDER_FORM_DOCUMENTS,
    useOrderFormDocumentConfig,
    isDocumentSatisfied,
    findInquiryDocForSlot,
    getUnmatchedInquiryDocs,
} from "./orderFormDocuments";
import inquiryDocumentsService from "@/services/inquiryDocumentsService";

const resolveLocationId = (value, options) => {
    if (value == null || value === "") return "";
    const trimmed = String(value).trim();
    if (/^\d+$/.test(trimmed)) {
        const n = parseInt(trimmed, 10);
        if (!Number.isNaN(n) && n > 0) return n;
    }
    if (typeof value === "number" && Number.isInteger(value) && value > 0) return value;
    const needle = trimmed.toLowerCase();
    if (!needle || !Array.isArray(options)) return "";
    const match = options.find(
        (o) => String(o?.name ?? o?.label ?? "").trim().toLowerCase() === needle
    );
    return match?.id != null ? match.id : "";
};

const toNullableLocationId = (value, options) => {
    const resolved = resolveLocationId(value, options);
    if (resolved === "" || resolved == null) return null;
    const n = parseInt(resolved, 10);
    return !Number.isNaN(n) && n > 0 ? n : null;
};

const channelPartnerMustDifferFromHandledBy = (handledBy, channelPartner) => {
    if (!channelPartner || channelPartner === "") return null;
    if (!handledBy) return null;
    if (String(handledBy) === String(channelPartner)) {
        return "Channel Partner cannot be the same as Handled By";
    }
    return null;
};

export default function OrderForm({
    defaultValues = {},
    quotationData = null, // Add quotationData prop
    onSubmit,
    onCancel,
    loading = false,
    serverError = null,
    onClearServerError,
    amendMode = false,
    enforceRequiredDocuments = false,
    inquiryDocuments = [],
}) {
    const { documents: orderFormDocuments, documentKeys } = useOrderFormDocumentConfig();
    const { enabled: basePriceEnabled } = useBasePriceEnabled();

    const [formData, setFormData] = useState({
        // Order details
        order_date: "",
        status: "pending",
        capacity: "",
        existing_pv_capacity: "",
        project_cost: "",
        base_total_value: "",
        project_value: "",
        discount: "0",
        order_remarks: "",

        // References
        inquiry_id: "",
        quotation_id: "",
        project_scheme_id: "",
        order_type_id: "",
        solar_panel_id: "",
        inverter_id: "",
        project_phase_id: "",

        // Customer (readonly)
        customer_id: "",
        customer_name: "",
        mobile_number: "",
        company_name: "",
        address: "",
        email: "",
        phone_no: "",
        pin_code: "",
        state_id: "",
        state_text: "",
        city_id: "",
        landmark_area: "",
        district: "",
        country: DEFAULT_COUNTRY,

        // Assignment
        inquiry_source_id: "",
        inquiry_by: "",
        handled_by: "",
        reference_from: "",
        branch_id: "",
        channel_partner_id: "",

        // Discom details
        discom_id: "",
        consumer_no: "",
        division_id: "",
        sub_division_id: "",
        circle: "",
        demand_load: "",

        // Government registration
        date_of_registration_gov: "",
        application_no: "",
        guvnl_no: "",
        feasibility_date: "",
        geda_registration_date: "",

        // Payment
        payment_type: "",
        loan_type_id: "",

        // Documents — seeded from legacy keys; config keys merged below / in effects
        ...LEGACY_ORDER_FORM_DOCUMENTS.reduce((acc, doc) => {
            acc[doc.key] = defaultValues[doc.key] !== undefined ? defaultValues[doc.key] : null;
            return acc;
        }, {}),

        ...Object.keys(defaultValues).reduce((acc, key) => {
            const legacyKeys = LEGACY_ORDER_FORM_DOCUMENTS.map((d) => d.key);
            if (legacyKeys.includes(key) || key === "documentIds") {
                if (key !== "documentIds") acc[key] = defaultValues[key];
            } else {
                acc[key] = defaultValues[key] === null ? '' : defaultValues[key];
            }
            return acc;
        }, {}),
    });

    const [errors, setErrors] = useState({});
    const [dropdowns, setDropdowns] = useState({
        solarPanels: [],
        inverters: [],
    });
    const [paymentTypeOptions, setPaymentTypeOptions] = useState([]);
    const [locationOptions, setLocationOptions] = useState({
        states: [],
        cities: [],
    });
    const hasLoaded = useRef(false);

    const getOptionLabel = (opt) =>
        opt?.source_name ?? opt?.type_name ?? opt?.name ?? opt?.label ?? opt?.username ?? (opt?.id != null ? String(opt.id) : "");

    // Load only non-master dropdown options (solar panels, inverters, payment types)
    useEffect(() => {
        const loadDropdowns = async () => {
            if (hasLoaded.current) return;
            hasLoaded.current = true;
            try {
                const [constantsRes, solarPanelsRes, invertersRes, statesRes, citiesRes] = await Promise.all([
                    mastersService.getConstants(),
                    orderService.getSolarPanels(),
                    orderService.getInverters(),
                    mastersService.getReferenceOptions("state.model"),
                    mastersService.getReferenceOptions("city.model"),
                ]);
                setDropdowns({
                    solarPanels: Array.isArray(solarPanelsRes?.result) ? solarPanelsRes.result : [],
                    inverters: Array.isArray(invertersRes?.result) ? invertersRes.result : [],
                });
                setLocationOptions({
                    states: Array.isArray(statesRes?.result) ? statesRes.result : [],
                    cities: Array.isArray(citiesRes?.result) ? citiesRes.result : [],
                });
                const payload = constantsRes?.result || constantsRes;
                setPaymentTypeOptions(payload?.paymentTypes || []);
            } catch (err) {
                console.error("Failed to load dropdown options", err);
            }
        };
        loadDropdowns();
    }, []);

    // Auto-populate default state for new orders
    useEffect(() => {
        const loadDefaultState = async () => {
            // Only auto-populate if no defaultValues (new order) and state_id is not set
            if (!defaultValues || Object.keys(defaultValues).length === 0) {
                if (!formData.state_id) {
                    try {
                        const defaultStateRes = await getDefaultState();
                        const defaultState = defaultStateRes?.result || defaultStateRes?.data || defaultStateRes;
                        if (defaultState?.id) {
                            setFormData((prev) => {
                                // Only set if state_id is still not set
                                if (!prev.state_id) {
                                    return {
                                        ...prev,
                                        state_id: defaultState.id,
                                    };
                                }
                                return prev;
                            });
                        }
                    } catch (err) {
                        console.error("Failed to load default state:", err);
                        // Continue without default state
                    }
                }
            }
        };

        loadDefaultState();
    }, [defaultValues, formData.state_id]);

    // Resolve state/city names to numeric IDs once location masters are loaded
    useEffect(() => {
        if (!locationOptions.states.length && !locationOptions.cities.length) return;
        setFormData((prev) => {
            const nextStateId = resolveLocationId(prev.state_id, locationOptions.states);
            const nextCityId = resolveLocationId(prev.city_id, locationOptions.cities);
            if (nextStateId === prev.state_id && nextCityId === prev.city_id) return prev;
            return {
                ...prev,
                ...(nextStateId !== "" ? { state_id: nextStateId } : {}),
                ...(nextCityId !== "" ? { city_id: nextCityId } : {}),
            };
        });
    }, [locationOptions.states, locationOptions.cities]);

    // Update form data when defaultValues change
    useEffect(() => {
        if (Object.keys(defaultValues).length > 0) {
            setFormData(prev => {
                const updated = { ...prev };
                let changed = false;
                Object.keys(defaultValues).forEach(key => {
                    const value = defaultValues[key];
                    const isDocKey = documentKeys.includes(key)
                        || LEGACY_ORDER_FORM_DOCUMENTS.some((d) => d.key === key);

                    if (isDocKey) {
                        if (value !== undefined && updated[key] !== value) {
                            updated[key] = value;
                            changed = true;
                        }
                    } else if (key === "documentIds") {
                        // ignore — used only for view links
                    } else {
                        // For all other fields (presumably strings/numbers), convert null to empty string
                        if (value !== undefined) {
                            let v = value === null ? '' : value;
                            if (key === "state_id" && locationOptions.states.length) {
                                v = resolveLocationId(v, locationOptions.states) || v;
                            }
                            if (key === "city_id" && locationOptions.cities.length) {
                                v = resolveLocationId(v, locationOptions.cities) || v;
                            }
                            if (updated[key] !== v) {
                                updated[key] = v;
                                changed = true;
                            }
                        }
                    }
                });
                if (!updated.country) {
                    updated.country = DEFAULT_COUNTRY;
                    changed = true;
                }
                return changed ? updated : prev;
            });
        }
    }, [defaultValues, locationOptions.states, locationOptions.cities, documentKeys]);

    // Ensure dynamic document keys exist on form state when config loads
    useEffect(() => {
        if (!documentKeys.length) return;
        setFormData((prev) => {
            let changed = false;
            const next = { ...prev };
            documentKeys.forEach((key) => {
                if (next[key] === undefined) {
                    next[key] = defaultValues[key] !== undefined ? defaultValues[key] : null;
                    changed = true;
                }
            });
            return changed ? next : prev;
        });
    }, [documentKeys, defaultValues]);

    // Auto-populate solar_panel_id and inverter_id from quotationData (prefer bom_snapshot, fallback to panel_product/inverter_product)
    useEffect(() => {
        if (quotationData && formData.quotation_id) {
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
            const solar_panel_id = panelId != null ? Number(panelId) : (quotationData.panel_product ? Number(quotationData.panel_product) : undefined);
            const inverter_id = inverterId != null ? Number(inverterId) : (quotationData.inverter_product ? Number(quotationData.inverter_product) : undefined);
            setFormData(prev => {
                const nextCapacity = quotationData.project_capacity ? Number(quotationData.project_capacity) : prev.capacity;
                const nextScheme = quotationData.project_scheme_id ? Number(quotationData.project_scheme_id) : prev.project_scheme_id;
                const nextOrderType = quotationData.order_type_id ? Number(quotationData.order_type_id) : prev.order_type_id;
                const nextPanel = solar_panel_id ?? prev.solar_panel_id;
                const nextInverter = inverter_id ?? prev.inverter_id;
                if (
                    prev.capacity === nextCapacity
                    && prev.project_scheme_id === nextScheme
                    && prev.order_type_id === nextOrderType
                    && prev.solar_panel_id === nextPanel
                    && prev.inverter_id === nextInverter
                ) {
                    return prev;
                }
                return {
                    ...prev,
                    capacity: nextCapacity,
                    project_scheme_id: nextScheme,
                    order_type_id: nextOrderType,
                    solar_panel_id: nextPanel,
                    inverter_id: nextInverter,
                };
            });
        }
    }, [quotationData, formData.quotation_id]);

    const handleChange = (field, value) => {
        if (field === "state_id") {
            setFormData((prev) => ({ ...prev, state_id: value, city_id: "" }));
        } else {
            setFormData((prev) => ({ ...prev, [field]: value }));
        }

        if (field === "handled_by" || field === "channel_partner_id") {
            const nextHandledBy = field === "handled_by" ? value : formData.handled_by;
            const nextChannelPartner = field === "channel_partner_id" ? value : formData.channel_partner_id;
            const cpError = channelPartnerMustDifferFromHandledBy(nextHandledBy, nextChannelPartner);
            setErrors((prev) => {
                const updated = { ...prev };
                if (cpError) {
                    updated.channel_partner_id = cpError;
                } else {
                    delete updated.channel_partner_id;
                }
                return updated;
            });
        } else if (errors[field]) {
            setErrors((prev) => {
                const newErrors = { ...prev };
                delete newErrors[field];
                return newErrors;
            });
        }

        if (serverError && onClearServerError) {
            onClearServerError();
        }
    };

    const handleChangeEvent = (e) => {
        const { name, value } = e.target;
        if (name != null) handleChange(name, value);
    };

    const validate = () => {
        const newErrors = {};

        // Required fields
        if (!formData.order_date) newErrors.order_date = "Order date is required";
        if (!formData.inquiry_source_id) newErrors.inquiry_source_id = "Inquiry source is required";
        if (!formData.inquiry_by) newErrors.inquiry_by = "Inquiry by is required";
        if (!formData.handled_by) newErrors.handled_by = "Handled by is required";
        if (!formData.branch_id) newErrors.branch_id = "Branch is required";
        if (!formData.project_scheme_id) newErrors.project_scheme_id = "Project scheme is required";
        if (!formData.capacity) newErrors.capacity = "Capacity is required";
        if (!formData.project_cost) newErrors.project_cost = "Project cost is required";
        if (!formData.order_type_id) newErrors.order_type_id = "Order type is required";
        if (!formData.customer_id) newErrors.customer_id = "Customer is required";
        if (!formData.discom_id) newErrors.discom_id = "Discom is required";
        if (!formData.consumer_no) newErrors.consumer_no = "Consumer number is required";
        if (!formData.pin_code) {
            newErrors.pin_code = "Postal code is required";
        } else {
            const postal = validatePostalCode(formData.pin_code, formData.country);
            if (!postal.isValid) newErrors.pin_code = postal.message;
        }
        if (!formData.address) newErrors.address = "Address is required";
        if (!formData.payment_type) newErrors.payment_type = "Payment type is required";

        const india = isIndiaCountry(formData.country);
        if (!formData.state_id) {
            newErrors.state_id = "State is required";
        } else if (
            locationOptions.states.length &&
            toNullableLocationId(formData.state_id, locationOptions.states) == null
        ) {
            newErrors.state_id = "Please select a valid state";
        }
        if (india) {
            if (
                formData.city_id &&
                locationOptions.cities.length &&
                toNullableLocationId(formData.city_id, locationOptions.cities) == null
            ) {
                newErrors.city_id = "Please select a valid city";
            }
        }

        const cpError = channelPartnerMustDifferFromHandledBy(
            formData.handled_by,
            formData.channel_partner_id
        );
        if (cpError) {
            newErrors.channel_partner_id = cpError;
        }

        if (enforceRequiredDocuments) {
            orderFormDocuments.forEach((doc) => {
                if (!doc.required) return;
                if (!isDocumentSatisfied(doc, formData, inquiryDocuments)) {
                    newErrors[doc.key] = `${doc.label} is required`;
                }
            });
        }

        setErrors(newErrors);
        return Object.keys(newErrors).length === 0;
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (validate()) {
            onSubmit({
                ...formData,
                state_id: toNullableLocationId(formData.state_id, locationOptions.states),
                state_text: formData.state_text || "",
                city_id: toNullableLocationId(formData.city_id, locationOptions.cities),
                country: formData.country || DEFAULT_COUNTRY,
            });
        }
    };

    return (
        <FormContainer>
            <form
                id="order-form"
                onSubmit={handleSubmit}
                onKeyDown={preventEnterSubmit}
                className="mx-auto ml-2 pr-1 max-w-full"
                noValidate
            >
                {serverError && (
                    <div
                        role="alert"
                        className="mb-2 rounded-md border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive flex items-center justify-between gap-2"
                    >
                        <span>{serverError}</span>
                        {onClearServerError && (
                            <Button type="button" variant="link" size="sm" className="text-destructive hover:underline p-0 h-auto" onClick={onClearServerError}>
                                Dismiss
                            </Button>
                        )}
                    </div>
                )}

                <FormSection title="Inquiry Information">
                    <FormGrid cols={3}>
                        <AutocompleteField
                            name="inquiry_source_id"
                            label="Inquiry Source"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("inquiry_source.model", { q, limit: 20 })}
                            referenceModel="inquiry_source.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.inquiry_source_id ? { id: formData.inquiry_source_id } : null}
                            onChange={(e, newValue) => handleChange("inquiry_source_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.inquiry_source_id}
                            helperText={errors.inquiry_source_id}
                            required
                        />
                        <AutocompleteField
                            name="inquiry_by"
                            label="Inquiry By"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("user.model", { q, limit: 20, status: "active" })}
                            referenceModel="user.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.inquiry_by ? { id: formData.inquiry_by } : null}
                            onChange={(e, newValue) => handleChange("inquiry_by", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.inquiry_by}
                            helperText={errors.inquiry_by}
                            disabled={!!formData.inquiry_id && !amendMode}
                            required
                        />
                        <AutocompleteField
                            name="handled_by"
                            label="Handled By"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("user.model", { q, limit: 20, status: "active" })}
                            referenceModel="user.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.handled_by ? { id: formData.handled_by } : null}
                            onChange={(e, newValue) => handleChange("handled_by", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.handled_by}
                            helperText={errors.handled_by}
                            disabled={!!formData.inquiry_id && !amendMode}
                            required
                        />
                        <Input
                            name="reference_from"
                            label="Reference From"
                            value={formData.reference_from || ""}
                            onChange={handleChangeEvent}
                            disabled={!!formData.inquiry_id}
                        />
                    </FormGrid>
                </FormSection>

                <FormSection title="Project Details">
                    <FormGrid cols={3}>
                        <DateField
                            name="order_date"
                            label="Date of Order"
                            value={formData.order_date || ""}
                            onChange={handleChangeEvent}
                            error={!!errors.order_date}
                            helperText={errors.order_date}
                            required
                        />
                        <AutocompleteField
                            name="branch_id"
                            label="Branch"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("company_branch.model", { q, limit: 20 })}
                            referenceModel="company_branch.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.branch_id ? { id: formData.branch_id } : null}
                            onChange={(e, newValue) => handleChange("branch_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.branch_id}
                            helperText={errors.branch_id}
                            disabled={!!formData.inquiry_id}
                            required
                        />
                        <AutocompleteField
                            name="channel_partner_id"
                            label="Channel Partner"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("user.model", { q, limit: 20, status: "active" })}
                            referenceModel="user.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.channel_partner_id ? { id: formData.channel_partner_id } : null}
                            onChange={(e, newValue) => handleChange("channel_partner_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.channel_partner_id}
                            helperText={errors.channel_partner_id}
                            disabled={!!formData.inquiry_id && !amendMode}
                        />
                        <AutocompleteField
                            name="project_scheme_id"
                            label="Project Scheme"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("project_scheme.model", { q, limit: 20 })}
                            referenceModel="project_scheme.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.project_scheme_id ? { id: formData.project_scheme_id } : null}
                            onChange={(e, newValue) => handleChange("project_scheme_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.project_scheme_id}
                            helperText={errors.project_scheme_id}
                            disabled={!!formData.inquiry_id}
                            required
                        />
                        <Input
                            type="number"
                            name="capacity"
                            label="Capacity"
                            value={formData.capacity ?? ""}
                            onChange={handleChangeEvent}
                            error={!!errors.capacity}
                            helperText={errors.capacity}
                            disabled={!!formData.inquiry_id}
                            required
                            inputProps={{ min: 0, step: 0.01 }}
                        />
                        <Input
                            type="number"
                            name="existing_pv_capacity"
                            label="Existing PV Capacity"
                            value={formData.existing_pv_capacity ?? ""}
                            onChange={handleChangeEvent}
                            disabled={!!formData.inquiry_id}
                            inputProps={{ min: 0, step: 0.01 }}
                        />
                        <Input
                            type="number"
                            name="project_cost"
                            label="Total Payable"
                            value={formData.project_cost ?? ""}
                            onChange={handleChange}
                            placeholder="Enter Total Payable"
                            error={!!errors.project_cost}
                            helperText={errors.project_cost}
                            required
                            disabled={!!formData.inquiry_id}
                        />
                        {basePriceEnabled && (
                            <Input
                                type="number"
                                name="base_total_value"
                                label="Base Price"
                                value={formData.base_total_value ?? ""}
                                onChange={handleChange}
                                placeholder="Enter Base Price"
                                error={!!errors.base_total_value}
                                helperText={errors.base_total_value}
                                disabled={!!formData.inquiry_id}
                                inputProps={{ min: 0, step: 1 }}
                            />
                        )}
                        {basePriceEnabled && (
                            <Input
                                type="number"
                                name="project_value"
                                label="Project Value (excl. GST)"
                                value={formData.project_value ?? ""}
                                onChange={handleChange}
                                placeholder="Used for project commission"
                                error={!!errors.project_value}
                                helperText={errors.project_value}
                                disabled={!!formData.inquiry_id}
                                inputProps={{ min: 0, step: 1 }}
                            />
                        )}
                        <AutocompleteField
                            name="order_type_id"
                            label="Order Type"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("order_type.model", { q, limit: 20 })}
                            referenceModel="order_type.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.order_type_id ? { id: formData.order_type_id } : null}
                            onChange={(e, newValue) => handleChange("order_type_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.order_type_id}
                            helperText={errors.order_type_id}
                            disabled={!!formData.inquiry_id}
                            required
                        />
                        <AutocompleteField
                            name="solar_panel_id"
                            label="Solar Panel"
                            options={dropdowns.solarPanels}
                            getOptionLabel={(item) => (item?.label || item?.product_name || item?.name) ?? ""}
                            value={dropdowns.solarPanels.find((p) => p.id === formData.solar_panel_id) || (formData.solar_panel_id ? { id: formData.solar_panel_id } : null)}
                            onChange={(e, newValue) => handleChange("solar_panel_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            disabled={!!formData.inquiry_id}
                        />
                        <AutocompleteField
                            name="inverter_id"
                            label="Inverter"
                            options={dropdowns.inverters}
                            getOptionLabel={(item) => (item?.label || item?.product_name || item?.name) ?? ""}
                            value={dropdowns.inverters.find((p) => p.id === formData.inverter_id) || (formData.inverter_id ? { id: formData.inverter_id } : null)}
                            onChange={(e, newValue) => handleChange("inverter_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            disabled={!!formData.inquiry_id}
                        />
                        <Input
                            name="order_remarks"
                            label="Order Remarks"
                            value={formData.order_remarks || ""}
                            onChange={handleChangeEvent}
                            multiline
                            rows={1}
                        />
                    </FormGrid>
                </FormSection>

                <FormSection title="Customer Details">
                    <FormGrid cols={3}>
                        <Input
                            name="customer_name"
                            label="Customer Name"
                            value={formData.customer_name ?? ""}
                            onChange={handleChangeEvent}
                        />
                        <Input
                            name="mobile_number"
                            label="Mobile Number"
                            value={formData.mobile_number ?? ""}
                            onChange={handleChangeEvent}
                        />
                        <Input
                            name="company_name"
                            label="Company Name"
                            value={formData.company_name ?? ""}
                            onChange={handleChangeEvent}
                        />
                        <Input
                            name="phone_no"
                            label="Phone No"
                            value={formData.phone_no ?? ""}
                            onChange={handleChangeEvent}
                        />
                        <Input
                            name="email"
                            label="Email Id"
                            value={formData.email ?? ""}
                            onChange={handleChangeEvent}
                        />
                        <AddressFields
                            values={formData}
                            onChange={handleChangeEvent}
                            errors={errors}
                            fieldNames={{
                                country: "country",
                                state_id: "state_id",
                                state: "state_text",
                                pincode: "pin_code",
                            }}
                            requiredState
                            requiredPostal
                        />
                        <AutocompleteField
                            name="city_id"
                            label="City"
                            options={locationOptions.cities.filter((c) => {
                                if (!formData.state_id) return false;
                                const cityStateId = typeof c.state_id === "string" ? parseInt(c.state_id, 10) : c.state_id;
                                const selectedStateId = typeof formData.state_id === "string" ? parseInt(formData.state_id, 10) : formData.state_id;
                                return cityStateId === selectedStateId;
                            })}
                            getOptionLabel={(c) => c?.name ?? c?.label ?? ""}
                            value={(() => {
                                const filtered = locationOptions.cities.filter((c) => {
                                    if (!formData.state_id) return false;
                                    const cityStateId = typeof c.state_id === "string" ? parseInt(c.state_id, 10) : c.state_id;
                                    const selectedStateId = typeof formData.state_id === "string" ? parseInt(formData.state_id, 10) : formData.state_id;
                                    return cityStateId === selectedStateId;
                                });
                                return filtered.find((c) => c.id == formData.city_id) || (formData.city_id ? { id: formData.city_id } : null);
                            })()}
                            onChange={(e, newValue) => handleChange("city_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            disabled={!formData.state_id}
                        />
                        <Input
                            name="address"
                            label="Address"
                            value={formData.address ?? ""}
                            onChange={handleChangeEvent}
                            multiline
                            rows={1}
                            error={!!errors.address}
                            helperText={errors.address}
                            required
                        />
                        <Input
                            name="landmark_area"
                            label="Landmark / Area"
                            value={formData.landmark_area ?? ""}
                            onChange={handleChangeEvent}
                        />
                        <Input
                            name="district"
                            label="District"
                            value={formData.district ?? ""}
                            onChange={handleChangeEvent}
                        />
                </FormGrid>
                </FormSection>

                <FormSection title="Connection Details">
                    <FormGrid cols={3}>
                        <AutocompleteField
                            name="discom_id"
                            label="Discom"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("discom.model", { q, limit: 20 })}
                            getOptionLabel={getOptionLabel}
                            value={formData.discom_id ? { id: formData.discom_id } : null}
                            onChange={(e, newValue) => handleChange("discom_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.discom_id}
                            helperText={errors.discom_id}
                            required
                        />
                        <Input
                            name="consumer_no"
                            label="Consumer No"
                            value={formData.consumer_no ?? ""}
                            onChange={handleChangeEvent}
                            error={!!errors.consumer_no}
                            helperText={errors.consumer_no}
                            required
                        />
                        <AutocompleteField
                            name="division_id"
                            label="Division"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("division.model", { q, limit: 20 })}
                            getOptionLabel={getOptionLabel}
                            value={formData.division_id ? { id: formData.division_id } : null}
                            onChange={(e, newValue) => handleChange("division_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                        />
                        <AutocompleteField
                            name="sub_division_id"
                            label="Sub Division"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("sub_division.model", { q, limit: 20 })}
                            getOptionLabel={getOptionLabel}
                            value={formData.sub_division_id ? { id: formData.sub_division_id } : null}
                            onChange={(e, newValue) => handleChange("sub_division_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                        />
                        <Input
                            name="circle"
                            label="Circle"
                            value={formData.circle ?? ""}
                            onChange={handleChangeEvent}
                        />
                        <Input
                            type="number"
                            name="demand_load"
                            label="Demand Load"
                            value={formData.demand_load ?? ""}
                            onChange={handleChangeEvent}
                            inputProps={{ min: 0, step: 0.01 }}
                        />
                        <AutocompleteField
                            name="project_phase_id"
                            label="Project Phase"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("project_phase.model", { q, limit: 20 })}
                            getOptionLabel={getOptionLabel}
                            value={formData.project_phase_id ? { id: formData.project_phase_id } : null}
                            onChange={(e, newValue) => handleChange("project_phase_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                        />
                        <DateField
                            name="date_of_registration_gov"
                            label="Date of Registration Gov"
                            value={formData.date_of_registration_gov || ""}
                            onChange={handleChangeEvent}
                        />
                        <Input
                            name="application_no"
                            label="Application No"
                            value={formData.application_no ?? ""}
                            onChange={handleChangeEvent}
                        />
                        <Input
                            name="guvnl_no"
                            label="GUVNL No"
                            value={formData.guvnl_no ?? ""}
                            onChange={handleChangeEvent}
                        />
                        <DateField
                            name="feasibility_date"
                            label="Feasibility Date"
                            value={formData.feasibility_date || ""}
                            onChange={handleChangeEvent}
                        />
                        <DateField
                            name="geda_registration_date"
                            label="GEDA Registration Date"
                            value={formData.geda_registration_date || ""}
                            onChange={handleChangeEvent}
                        />
                    </FormGrid>
                </FormSection>

                <FormSection title="Loan Process / Payment Mode">
                    <FormGrid cols={3}>
                        <AutocompleteField
                            name="payment_type"
                            label="Payment Type"
                            options={paymentTypeOptions.map((item) => ({ value: item, label: item }))}
                            getOptionLabel={(opt) => (typeof opt === "string" ? opt : opt?.label ?? opt?.value ?? "")}
                            value={formData.payment_type ? { value: formData.payment_type, label: formData.payment_type } : null}
                            onChange={(e, newValue) => handleChange("payment_type", newValue?.value ?? newValue ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.payment_type}
                            helperText={errors.payment_type}
                            required
                        />
                        <AutocompleteField
                            name="loan_type_id"
                            label="Loan Type"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("loan_type.model", { q, limit: 20 })}
                            getOptionLabel={getOptionLabel}
                            value={formData.loan_type_id ? { id: formData.loan_type_id } : null}
                            onChange={(e, newValue) => handleChange("loan_type_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                        />
                    </FormGrid>
                </FormSection>

                <FormSection title="Document Uploads">
                    <FormGrid cols={3}>
                        {orderFormDocuments.map(({ key, label, accept, required }) => {
                            const inquiryDoc = findInquiryDocForSlot({ key, label }, inquiryDocuments);
                            const pickedFile = formData[key] instanceof File ? formData[key] : null;
                            const existingPath = typeof formData[key] === "string" && formData[key].trim() !== ""
                                ? formData[key]
                                : null;

                            return (
                            <div key={key} className="space-y-1">
                                <Button variant="outline" className="w-full justify-start gap-2 h-9" asChild>
                                    <label className="cursor-pointer flex items-center gap-2 w-full justify-start">
                                        <IconUpload className="size-4 shrink-0" />
                                        <span>
                                            {label}
                                            {required ? (
                                                <span className="text-destructive" aria-hidden="true"> *</span>
                                            ) : null}
                                        </span>
                                        <input
                                            type="file"
                                            className="hidden"
                                            accept={accept || "image/*,application/pdf"}
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) handleChange(key, file);
                                            }}
                                        />
                                    </label>
                                </Button>
                                {errors[key] && (
                                    <p className="text-xs text-destructive">{errors[key]}</p>
                                )}
                                {pickedFile && (
                                    <div className="space-y-0.5">
                                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                            <span className="truncate max-w-[70%]" title={pickedFile.name}>
                                                {pickedFile.name}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    try {
                                                        const url = URL.createObjectURL(pickedFile);
                                                        window.open(url, "_blank", "noopener,noreferrer");
                                                        // Revoke after the new tab has a chance to load the blob
                                                        setTimeout(() => URL.revokeObjectURL(url), 60_000);
                                                    } catch (e) {
                                                        console.error("Failed to open local document preview", e);
                                                    }
                                                }}
                                                className="text-primary hover:underline text-xs shrink-0"
                                            >
                                                (View)
                                            </button>
                                        </div>
                                        {inquiryDoc && (
                                            <p className="text-xs text-muted-foreground">
                                                Will replace inquiry copy
                                            </p>
                                        )}
                                    </div>
                                )}
                                {!pickedFile && existingPath && (
                                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                        <span>Current File</span>
                                        {defaultValues?.documentIds?.[key] ? (
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    try {
                                                        const url = await orderDocumentsService.getDocumentUrl(defaultValues.documentIds[key]);
                                                        if (url) window.open(url, "_blank");
                                                    } catch (e) {
                                                        console.error("Failed to get document URL", e);
                                                    }
                                                }}
                                                className="text-primary hover:underline text-xs"
                                            >
                                                (View)
                                            </button>
                                        ) : (
                                            <a
                                                href={resolveDocumentUrl(existingPath)}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-primary hover:underline text-xs"
                                            >
                                                (View)
                                            </a>
                                        )}
                                    </div>
                                )}
                                {!pickedFile && !existingPath && inquiryDoc && (
                                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                                        <span>Attached (from inquiry)</span>
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                try {
                                                    const url = await inquiryDocumentsService.getDocumentUrl(inquiryDoc.id);
                                                    if (url) window.open(url, "_blank");
                                                } catch (e) {
                                                    console.error("Failed to get inquiry document URL", e);
                                                }
                                            }}
                                            className="text-primary hover:underline text-xs"
                                        >
                                            (View)
                                        </button>
                                    </div>
                                )}
                            </div>
                            );
                        })}
                    </FormGrid>
                    {(() => {
                        const unmatched = getUnmatchedInquiryDocs(orderFormDocuments, inquiryDocuments);
                        if (!unmatched.length) return null;
                        return (
                            <div className="mt-2 space-y-1">
                                <p className="text-xs font-medium text-muted-foreground">Other inquiry documents</p>
                                <div className="flex flex-wrap gap-x-4 gap-y-1">
                                    {unmatched.map((doc) => (
                                        <div key={doc.id || `${doc.doc_type}-${doc.created_at}`} className="flex items-center gap-2 text-sm text-muted-foreground">
                                            <span>{doc.doc_type || "Document"}</span>
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    try {
                                                        const url = await inquiryDocumentsService.getDocumentUrl(doc.id);
                                                        if (url) window.open(url, "_blank");
                                                    } catch (e) {
                                                        console.error("Failed to get inquiry document URL", e);
                                                    }
                                                }}
                                                className="text-primary hover:underline text-xs"
                                            >
                                                (View)
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        );
                    })()}
                </FormSection>
            </form>
            <FormActions>
                <Button variant="outline" size="sm" onClick={onCancel} disabled={loading}>
                    Cancel
                </Button>
                <Button type="submit" form="order-form" size="sm" loading={loading}>
                    Save Order
                </Button>
            </FormActions>
        </FormContainer>
    );
}
