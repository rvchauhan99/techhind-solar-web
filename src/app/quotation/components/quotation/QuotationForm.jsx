"use client";

import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
    Box,
    Grid,
    Typography,
    Accordion,
    AccordionSummary,
    AccordionDetails,
} from "@mui/material";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import Input from "@/components/common/Input";
import AutocompleteField from "@/components/common/AutocompleteField";
import DateField from "@/components/common/DateField";
import PhoneField from "@/components/common/PhoneField";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import mastersService, { getDefaultState, getDefaultBranch, getReferenceOptionsSearch } from "@/services/mastersService";
import quotationService from "@/services/quotationService";
import { useAuth } from "@/hooks/useAuth";
import { useBasePriceEnabled } from "@/hooks/useBasePriceEnabled";
import { computeProjectCommission, formatInr } from "@/utils/projectCommission";
import { Button } from "@/components/ui/button";
import LoadingButton from "@/components/common/LoadingButton";
import Alert from "@mui/material/Alert";
import { toastError } from "@/utils/toast";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";
import { isIndiaCountry } from "@/components/common/AddressFields";
import LocationHierarchyFields from "@/components/common/LocationHierarchyFields";

import { sortTechnicalSections, DEFAULT_EXPANDED_ACCORDIONS, getProjectDrivenResetPatch } from "./quotationConfig";
import { useQuotationState } from "./useQuotationState";
import { needsPartnerOption } from "./quotationValidation";
import { mapBomResponseToForm } from "./useProjectBomMapper";
import {
    calculateTotals,
    syncTotalFromCapacityAndRate,
    syncRateFromCapacityAndTotal,
    roundToRupee,
} from "./quotationCalculations";
import TechnicalSection from "./TechnicalSection";
import ExtraMaterialsSection from "./ExtraMaterialsSection";
import SubstituteSelector from "./SubstituteSelector";
import { buildSubstitutePatch, getTotalPriceEffect, isLineSwapped } from "./bomSubstituteSelection";
import { formatPriceEffect } from "./bomSubstituteUtils";

const COMPACT_FORM_SPACING = 0.5; // Tighter grid spacing

const COMPACT_SECTION_HEADER_STYLE = {
    background: "linear-gradient(90deg, #f8fafc 0%, #f1f5f9 100%)",
    padding: "6px 12px",
    borderRadius: "6px",
    marginTop: 1.5,
    marginBottom: 1,
    borderLeft: "4px solid #0f172a",
    display: "flex",
    alignItems: "center",
    boxShadow: "0 1px 2px rgba(0,0,0,0.03)",
};

const titleProps = {
    variant: "subtitle2",
    fontWeight: 700,
    fontSize: "0.80rem",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
    color: "#1e293b" // slate-800
};

const accordionStyles = {
    mb: 0.5,
    border: "1px solid",
    borderColor: "#e2e8f0",
    borderRadius: "6px !important",
    boxShadow: "0 1px 2px rgba(0,0,0,0.02)",
    "&:before": { display: "none" },
    "&.Mui-expanded": { margin: "0 0 6px 0", boxShadow: "0 2px 6px rgba(0,0,0,0.06)", borderColor: "#cbd5e1" },
};
const accordionSummaryStyles = {
    bgcolor: "#f8fafc",
    borderRadius: "6px",
    minHeight: "36px",
    padding: "0 12px",
    "&.Mui-expanded": { minHeight: "36px", bgcolor: "#f1f5f9", borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
    "& .MuiAccordionSummary-content": { margin: "6px 0" },
    "&:hover": { bgcolor: "#f1f5f9" },
};
const accordionDetailsStyles = { pt: 1, pb: 1, px: 2, bgcolor: "background.paper" };

const normalize = (res) => res?.result ?? res?.data ?? (Array.isArray(res) ? res : []);

export default function QuotationForm({
    defaultValues = {},
    onSubmit,
    loading,
    serverError = null,
    onClearServerError = () => { },
    onCancel = null,
}) {
    const { user } = useAuth();
    const { enabled: basePriceEnabled, projectCommissionRate } = useBasePriceEnabled();
    const {
        formData,
        errors,
        setErrors,
        handleChange,
        handleAutocompleteChange,
        patchForm,
        validate,
        buildPayload,
    } = useQuotationState({ user, defaultValues });

    const getOptionLabel = (opt) => opt?.name ?? opt?.label ?? opt?.project_capacity ?? (opt?.id != null ? String(opt.id) : "");

    const [options, setOptions] = useState({
        projectPrices: [],
        productMakes: [],
        products: [],
    });
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [lastFetchedProductBySection, setLastFetchedProductBySection] = useState({});
    const bomProductsBySectionRef = useRef({});
    const projectLoadSeqRef = useRef(0);
    const projectPriceIdRef = useRef(formData.project_price_id);
    const [expandedAccordions, setExpandedAccordions] = useState(DEFAULT_EXPANDED_ACCORDIONS);

    useEffect(() => {
        projectPriceIdRef.current = formData.project_price_id;
    }, [formData.project_price_id]);

    const handleAccordionChange = useCallback((panel) => (event, isExpanded) => {
        setExpandedAccordions((prev) => ({ ...prev, [panel]: isExpanded }));
    }, []);

    // Load productMakes and products for TechnicalSection; masters use async AutocompleteField.
    useEffect(() => {
        let cancelled = false;
        const loadOptions = async () => {
            setLoadingOptions(true);
            try {
                const [makesRes, productsRes] = await Promise.all([
                    quotationService.getAllProductMakes(),
                    quotationService.getAllProducts(),
                ]);
                const productList = Array.isArray(productsRes?.result) ? productsRes.result : [];
                productList.sort((a, b) => {
                    const orderA = a.productType?.display_order != null ? Number(a.productType.display_order) : Number.MAX_SAFE_INTEGER;
                    const orderB = b.productType?.display_order != null ? Number(b.productType.display_order) : Number.MAX_SAFE_INTEGER;
                    if (orderA !== orderB) return orderA - orderB;
                    return (a.product_name || "").localeCompare(b.product_name || "");
                });
                if (!cancelled) {
                    setOptions((vv) => ({
                        ...vv,
                        productMakes: Array.isArray(makesRes?.result) ? makesRes.result : (Array.isArray(normalize(makesRes)) ? normalize(makesRes) : []),
                        products: productList,
                    }));
                }
            } catch (err) {
                if (!cancelled) setOptions((vv) => ({ ...vv, productMakes: [], products: [] }));
            } finally {
                if (!cancelled) setLoadingOptions(false);
            }
        };
        loadOptions();
        return () => { cancelled = true; };
    }, []);

    const handleProjectPriceChange = useCallback(async (projectPriceId, options = {}) => {
        const { clearOnly = false, optionId = "", optionChanged = false } = options;
        const nextId = projectPriceId || "";

        // Soft clear via Autocomplete X — keep technical/price details
        if (!nextId) {
            if (clearOnly) {
                ++projectLoadSeqRef.current; // invalidate in-flight BOM loads
                projectPriceIdRef.current = "";
                patchForm({ project_price_id: "", project_price_option_id: "", project_option_snapshot: null });
                return;
            }
            ++projectLoadSeqRef.current;
            projectPriceIdRef.current = "";
            bomProductsBySectionRef.current = {};
            setLastFetchedProductBySection({});
            patchForm({ ...getProjectDrivenResetPatch(), project_price_id: "" });
            return;
        }

        // Same project re-selected — no wipe/reload
        if (!optionChanged && String(projectPriceIdRef.current) === String(nextId)) {
            return;
        }

        const seq = ++projectLoadSeqRef.current;
        projectPriceIdRef.current = nextId;
        const resetPatch = getProjectDrivenResetPatch();

        // Strict clear first so prior project tech/price cannot linger
        bomProductsBySectionRef.current = {};
        setLastFetchedProductBySection({});
        patchForm({ ...resetPatch, project_price_id: nextId, project_price_option_id: optionId });

        try {
            const response = await quotationService.getProjectPriceBomDetails({
                id: nextId,
                project_price_option_id: optionId || null,
            });
            if (seq !== projectLoadSeqRef.current) return;

            const data = response?.result ?? response?.data ?? response;
            if (!data || response?.status === false || response?.success === false) {
                toastError(response?.message || "Failed to load project BOM details");
                return;
            }

            const { formPatch, bomProductBySection } = mapBomResponseToForm(response);
            bomProductsBySectionRef.current = bomProductBySection;
            patchForm({ ...formPatch, project_price_id: nextId });
            setLastFetchedProductBySection(bomProductBySection);
        } catch (err) {
            if (seq !== projectLoadSeqRef.current) return;
            bomProductsBySectionRef.current = {};
            setLastFetchedProductBySection({});
            toastError(err?.response?.data?.message || err?.message || "Failed to load project details");
        }
    }, [patchForm]);

    /** Use a substitute (or the standard item again) on a project BOM line. */
    const handleSubstituteSelect = useCallback(
        (line, productId) => {
            const result = buildSubstitutePatch(formData, line, productId, options.products);
            if (!result) return;
            patchForm(result.patch);
            if (result.fallback) {
                const { key, product } = result.fallback;
                bomProductsBySectionRef.current = { ...bomProductsBySectionRef.current, [key]: product };
                setLastFetchedProductBySection((prev) => ({ ...prev, [key]: product }));
            }
        },
        [formData, options.products, patchForm]
    );

    /** Scheme / order type / state drive the project list — always wipe selected project + details. */
    const handleProjectFilterChange = useCallback(
        (name, nextValue) => {
            const value = nextValue ?? "";
            const prev = formData[name];
            handleChange({ target: { name, value } });
            if (String(prev ?? "") === String(value)) return;
            handleProjectPriceChange("");
        },
        [formData, handleChange, handleProjectPriceChange]
    );

    const handleAddressFieldChange = useCallback(
        (e) => {
            const { name } = e.target;
            if (name === "state_id") {
                handleProjectFilterChange("state_id", e.target.value);
                return;
            }
            handleChange(e);
        },
        [handleChange, handleProjectFilterChange]
    );

    useEffect(() => {
        if (!formData.project_scheme_id || !formData.state_id || !formData.order_type_id) {
            setOptions((prev) => ({ ...prev, projectPrices: [] }));
            return;
        }
        let cancelled = false;
        quotationService.getAllProjectPrices(formData.project_scheme_id, formData.state_id, formData.order_type_id, formData.inquiry_id).then((r) => {
            if (cancelled) return;
            const projectPrices = r?.result ?? [];
            setOptions((prev) => ({ ...prev, projectPrices }));
        }).catch(() => {
            if (!cancelled) setOptions((prev) => ({ ...prev, projectPrices: [] }));
        });
        return () => { cancelled = true; };
        // Omit project_price_id — selecting a project must not refetch/clear the list.
        // eslint-disable-next-line react-hooks/exhaustive-deps -- project_price_id intentionally excluded
    }, [formData.project_scheme_id, formData.state_id, formData.order_type_id, formData.inquiry_id]);

    const handlePricePerKwChange = useCallback((e) => {
        const value = e.target.value === undefined ? "" : e.target.value;
        const capacity = Number(formData.project_capacity);
        const syncedTotal = syncTotalFromCapacityAndRate({
            project_capacity: capacity,
            price_per_kw: value,
        });
        if (syncedTotal != null) {
            patchForm({ price_per_kw: value, total_project_value: syncedTotal });
            setErrors((prev) => {
                const next = { ...prev };
                delete next.price_per_kw;
                delete next.total_project_value;
                return next;
            });
        } else {
            patchForm({ price_per_kw: value });
        }
    }, [formData.project_capacity, patchForm, setErrors]);

    const handleTotalProjectValueChange = useCallback((e) => {
        const value = e.target.value === undefined ? "" : e.target.value;
        const capacity = Number(formData.project_capacity);
        if (capacity > 0 && value !== "" && !Number.isNaN(Number(value))) {
            const roundedTotal = roundToRupee(value);
            const pricePerKw = syncRateFromCapacityAndTotal({
                project_capacity: capacity,
                total_project_value: roundedTotal,
            });
            patchForm({
                total_project_value: roundedTotal,
                ...(pricePerKw != null ? { price_per_kw: pricePerKw } : {}),
            });
            setErrors((prev) => {
                const next = { ...prev };
                delete next.price_per_kw;
                delete next.total_project_value;
                return next;
            });
        } else {
            patchForm({ total_project_value: value });
        }
    }, [formData.project_capacity, patchForm, setErrors]);

    // Base price pair (feature-flagged): same two-way rate/total sync as project price.
    const handleBasePricePerKwChange = useCallback((e) => {
        const value = e.target.value === undefined ? "" : e.target.value;
        if (value === "") {
            patchForm({ base_price_per_kw: "", base_total_value: "" });
            return;
        }
        const syncedTotal = syncTotalFromCapacityAndRate({
            project_capacity: formData.project_capacity,
            price_per_kw: value,
        });
        patchForm({
            base_price_per_kw: value,
            ...(syncedTotal != null ? { base_total_value: syncedTotal } : {}),
        });
        setErrors((prev) => {
            const next = { ...prev };
            delete next.base_price_per_kw;
            delete next.base_total_value;
            return next;
        });
    }, [formData.project_capacity, patchForm, setErrors]);

    const handleBaseTotalValueChange = useCallback((e) => {
        const value = e.target.value === undefined ? "" : e.target.value;
        if (value === "") {
            patchForm({ base_total_value: "", base_price_per_kw: "" });
            return;
        }
        const capacity = Number(formData.project_capacity);
        if (capacity > 0 && !Number.isNaN(Number(value))) {
            const roundedTotal = roundToRupee(value);
            const baseRate = syncRateFromCapacityAndTotal({
                project_capacity: capacity,
                total_project_value: roundedTotal,
            });
            patchForm({
                base_total_value: roundedTotal,
                ...(baseRate != null ? { base_price_per_kw: baseRate } : {}),
            });
        } else {
            patchForm({ base_total_value: value });
        }
        setErrors((prev) => {
            const next = { ...prev };
            delete next.base_price_per_kw;
            delete next.base_total_value;
            return next;
        });
    }, [formData.project_capacity, patchForm, setErrors]);

    useEffect(() => {
        if (!defaultValues?.id && defaultValues?.inquiry_id != null && defaultValues?.inquiry_number != null) {
            quotationService.getQuotationCountByInquiry(defaultValues.inquiry_id).then((countResponse) => {
                const count = countResponse?.result?.count ?? 0;
                patchForm({ quotation_number: `${defaultValues.inquiry_number}/${count + 1}` });
            }).catch(() => patchForm({ quotation_number: "#" }));
        } else if (!defaultValues?.id) {
            patchForm({ quotation_number: "#" });
        }
    }, [defaultValues?.id, defaultValues?.inquiry_id, defaultValues?.inquiry_number, patchForm]);

    useEffect(() => {
        if (user?.id && !formData.user_id) patchForm({ user_id: user.id });
    }, [user?.id, formData.user_id, patchForm]);

    useEffect(() => {
        if (defaultValues && Object.keys(defaultValues).length > 0) return;
        if (formData.state_id) return;
        getDefaultState().then((res) => {
            const defaultState = res?.result ?? res?.data ?? res;
            if (defaultState?.id) patchForm({ state_id: defaultState.id });
        }).catch(() => { });
    }, [defaultValues, formData.state_id, patchForm]);

    useEffect(() => {
        if (defaultValues && Object.keys(defaultValues).length > 0) return;
        if (formData.branch_id) return;
        getDefaultBranch().then((res) => {
            const defaultBranch = res?.result ?? res?.data ?? res;
            if (defaultBranch?.id) patchForm({ branch_id: defaultBranch.id });
        }).catch(() => { });
    }, [defaultValues, formData.branch_id, patchForm]);

    const sortedTechnicalSections = useMemo(
        () => sortTechnicalSections((options.products || []).map((p) => p.productType)),
        [options.products]
    );

    const fallbackBySection = lastFetchedProductBySection;
    const totals = useMemo(() => calculateTotals(formData), [formData]);
    const isCustomerIdentityLocked =
        formData.inquiry_id != null && formData.inquiry_id !== "";

    // The company asks for a Channel Partner option and the inquiry has a channel partner.
    const optionRequired = (options.projectPrices || []).some((p) => p.project_option_required);

    const handleSubmit = (e) => {
        e.preventDefault();
        if (serverError) onClearServerError();
        const validationErrors = validate({ optionRequired });
        if (Object.keys(validationErrors).length > 0) {
            toastError("Please fill in all required fields correctly.");

            const firstErrorKey = Object.keys(validationErrors)[0];

            // Try to map error key to accordion section and expand it
            let sectionToExpand = null;
            if (firstErrorKey.startsWith("structure")) sectionToExpand = "structure";
            else if (firstErrorKey.startsWith("panel")) sectionToExpand = "panel";
            else if (firstErrorKey.startsWith("inverter") && !firstErrorKey.startsWith("hybrid_inverter")) sectionToExpand = "inverter";
            else if (firstErrorKey.startsWith("battery")) sectionToExpand = "battery";
            else if (firstErrorKey.startsWith("hybrid_inverter")) sectionToExpand = "hybridInverter";
            else if (firstErrorKey.startsWith("acdb")) sectionToExpand = "acdb";
            else if (firstErrorKey.startsWith("dcdb")) sectionToExpand = "dcdb";
            else if (firstErrorKey.startsWith("cable")) sectionToExpand = "cable";
            else if (firstErrorKey.startsWith("accessories")) sectionToExpand = "accessories";
            else if (firstErrorKey.startsWith("earthing")) sectionToExpand = "earthing";
            else if (firstErrorKey.startsWith("la_")) sectionToExpand = "la";

            if (sectionToExpand) {
                setExpandedAccordions((prev) => {
                    if (!prev[sectionToExpand]) {
                        return { ...prev, [sectionToExpand]: true };
                    }
                    return prev;
                });
            }

            // Focus and scroll to element after a brief timeout to allow accordion animation
            setTimeout(() => {
                const errorElement = document.querySelector(`[name="${firstErrorKey}"]`);
                if (errorElement) {
                    errorElement.focus();
                    errorElement.scrollIntoView({ behavior: "smooth", block: "center" });
                }
            }, 150);

            return;
        }
        setErrors({});
        onSubmit(buildPayload());
    };

    const projectPriceDisabled = !!formData.project_price_id;
    const bomLines = projectPriceDisabled ? formData.bom_lines || [] : [];
    const projectOption = projectPriceDisabled ? formData.project_option_snapshot || null : null;
    const projectOptionChoices = (() => {
        if (!projectPriceDisabled) return [];
        const project = (options.projectPrices || []).find((p) => p.id === formData.project_price_id);
        const available = project?.price_options || [];
        // An option removed from the project after this quotation was saved stays selectable on it.
        const saved = projectOption && !available.some((o) => o.id === projectOption.id) ? [projectOption] : [];
        return [...available, ...saved];
    })();
    const partnerOptionNeeded = needsPartnerOption(formData, {
        required: optionRequired,
        isNew: !defaultValues?.id,
        initialValues: defaultValues,
    });
    const optionMustStay = optionRequired && !!formData.project_price_option_id;
    const projectOptionHelper = (() => {
        if (!partnerOptionNeeded) return optionMustStay ? "" : "Leave empty for the full project";
        return projectOptionChoices.length
            ? "Select the Channel Partner option"
            : "This project has no Channel Partner option. Select another project.";
    })();
    const hasSwappedItem = bomLines.some(isLineSwapped);
    const substituteEffect = getTotalPriceEffect(bomLines);
    // With base price enabled, project price stays editable (base is locked instead).
    const projectRateLocked = projectPriceDisabled && !basePriceEnabled;
    const baseTotalNum = Number(formData.base_total_value);
    const isBelowBasePrice =
        basePriceEnabled &&
        baseTotalNum > 0 &&
        formData.total_project_value !== "" &&
        Number(formData.total_project_value) - (Number(formData.discount) || 0) < baseTotalNum;
    const lockedSx = { "& .MuiOutlinedInput-root.Mui-disabled": { bgcolor: "grey.300" } };
    // Internal estimate only (never on the customer quotation PDF).
    const specialItemName = (id) => (options.products || []).find((p) => Number(p.id) === Number(id))?.product_name || `#${id}`;
    const estimatedProjectCommission = basePriceEnabled && !projectOption?.exclude_sales_commission
        ? computeProjectCommission({
            projectValue: formData.total_project_value,
            baseTotal: formData.base_total_value,
            ratePercent: projectCommissionRate,
        })
        : null;

    return (
        <FormContainer>
            <Box component="form" onSubmit={handleSubmit} onKeyDown={preventEnterSubmit} noValidate sx={{ mt: 0.5, pr: 1 }}>
                {serverError && (
                    <Box mb={1}>
                        <Alert severity="error">{serverError}</Alert>
                    </Box>
                )}

                <Box sx={COMPACT_SECTION_HEADER_STYLE}>
                    <Typography {...titleProps}>Basic Details</Typography>
                </Box>
                <Grid container spacing={COMPACT_FORM_SPACING}>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <DateField fullWidth label="Quotation Date" name="quotation_date" value={formData.quotation_date} onChange={handleChange} error={!!errors.quotation_date} helperText={errors.quotation_date} disabled />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Quotation Number" name="quotation_number" value={formData.quotation_number} onChange={handleChange} error={!!errors.quotation_number} helperText={errors.quotation_number} disabled sx={{ "& .MuiOutlinedInput-root.Mui-disabled": { bgcolor: "grey.300" } }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <AutocompleteField
                            name="user_id"
                            label="Quotation By"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("user.model", { q, limit: 20 })}
                            referenceModel="user.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.user_id ? (user?.id === formData.user_id ? { id: user.id, name: user.name } : { id: formData.user_id }) : null}
                            onChange={(e, newValue) => handleChange({ target: { name: "user_id", value: newValue?.id ?? "" } })}
                            placeholder="Type to search..."
                            required
                            error={!!errors.user_id}
                            helperText={errors.user_id}
                            disabled
                        />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <AutocompleteField
                            name="branch_id"
                            label="Branch"
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("company_branch.model", { q, limit: 20 })}
                            referenceModel="company_branch.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.branch_id ? { id: formData.branch_id } : null}
                            onChange={(e, newValue) => handleChange({ target: { name: "branch_id", value: newValue?.id ?? "" } })}
                            placeholder="Type to search..."
                            required
                            error={!!errors.branch_id}
                            helperText={errors.branch_id}
                        />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <DateField name="valid_till" label="Valid Till" value={formData.valid_till} onChange={handleChange} error={!!errors.valid_till} helperText={errors.valid_till} />
                    </Grid>
                </Grid>

                <Box sx={COMPACT_SECTION_HEADER_STYLE}>
                    <Typography {...titleProps}>Customer Details</Typography>
                </Box>
                <Grid container spacing={COMPACT_FORM_SPACING}>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input
                            fullWidth
                            label="Customer Name"
                            name="customer_name"
                            value={formData.customer_name}
                            onChange={handleChange}
                            required
                            disabled={isCustomerIdentityLocked}
                            error={!!errors.customer_name}
                            helperText={
                                errors.customer_name ||
                                (isCustomerIdentityLocked ? "From inquiry — not editable" : undefined)
                            }
                        />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <PhoneField
                            fullWidth
                            name="mobile_number"
                            label="Mobile Number"
                            value={formData.mobile_number ?? ""}
                            onChange={handleChange}
                            required
                            disabled={isCustomerIdentityLocked}
                            error={!!errors.mobile_number}
                            helperText={
                                errors.mobile_number ||
                                (isCustomerIdentityLocked ? "From inquiry — not editable" : null)
                            }
                        />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Email" name="email" type="email" value={formData.email} onChange={handleChange} error={!!errors.email} helperText={errors.email} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Company Name" name="company_name" value={formData.company_name} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 9 }}>
                        <Box
                            sx={{
                                display: "grid",
                                gridTemplateColumns: { xs: "1fr", md: "repeat(3, 1fr)" },
                                gap: COMPACT_FORM_SPACING,
                            }}
                        >
                            <LocationHierarchyFields
                                values={formData}
                                onChange={handleAddressFieldChange}
                                errors={errors}
                                requiredDistrict={!defaultValues?.id}
                                requiredTaluka={!defaultValues?.id}
                            />
                        </Box>
                    </Grid>
                    <Grid item size={{ xs: 12, md: 6 }}>
                        <Input fullWidth label="Address" name="address" value={formData.address} onChange={handleChange} multiline rows={1} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Landmark Area" name="landmark_area" value={formData.landmark_area} onChange={handleChange} />
                    </Grid>
                </Grid>

                <Box sx={COMPACT_SECTION_HEADER_STYLE}>
                    <Typography {...titleProps}>Project Details</Typography>
                </Box>
                <Grid container spacing={COMPACT_FORM_SPACING}>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <AutocompleteField
                            name="order_type_id"
                            label="Order Type"
                            required
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("order_type.model", { q, limit: 20 })}
                            referenceModel="order_type.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.order_type_id ? { id: formData.order_type_id } : null}
                            onChange={(e, newValue) => handleProjectFilterChange("order_type_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.order_type_id}
                            helperText={errors.order_type_id}
                        />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <AutocompleteField
                            name="project_scheme_id"
                            label="Project Scheme"
                            required
                            asyncLoadOptions={(q) => getReferenceOptionsSearch("project_scheme.model", { q, limit: 20 })}
                            referenceModel="project_scheme.model"
                            getOptionLabel={getOptionLabel}
                            value={formData.project_scheme_id ? { id: formData.project_scheme_id } : null}
                            onChange={(e, newValue) => handleProjectFilterChange("project_scheme_id", newValue?.id ?? "")}
                            placeholder="Type to search..."
                            error={!!errors.project_scheme_id}
                            helperText={errors.project_scheme_id}
                        />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <AutocompleteField
                            name="project_price_id"
                            label="Select Project"
                            options={options.projectPrices || []}
                            getOptionLabel={(p) => {
                                const name = p?.name ?? "";
                                const cap = p?.project_capacity != null ? String(p.project_capacity) : "";
                                return name && cap ? `${name} - ${cap}` : (name || cap || "");
                            }}
                            value={(options.projectPrices || []).find((p) => p.id === formData.project_price_id) || null}
                            onChange={(e, newValue) => {
                                const nextId = newValue?.id ?? "";
                                handleChange({ target: { name: "project_price_id", value: nextId } });
                                if (!nextId) {
                                    handleProjectPriceChange("", { clearOnly: true });
                                } else {
                                    handleProjectPriceChange(nextId);
                                }
                            }}
                            required={partnerOptionNeeded || optionMustStay}
                            error={!!errors.project_price_id}
                            helperText={errors.project_price_id}
                            placeholder="Type to search..."
                            disabled={!formData.project_scheme_id || !formData.state_id || !formData.order_type_id || loadingOptions}
                        />
                    </Grid>
                    {(projectOptionChoices.length > 0 || (projectPriceDisabled && partnerOptionNeeded)) && (
                        <Grid item size={{ xs: 12, md: 3 }}>
                            <AutocompleteField
                                name="project_price_option_id"
                                label="Project Option"
                                options={projectOptionChoices}
                                getOptionLabel={(o) => (o ? `${o.name} · ${formatInr(o.total_project_value)}` : "")}
                                value={projectOptionChoices.find((o) => o.id === Number(formData.project_price_option_id)) || null}
                                onChange={(e, option) =>
                                    handleProjectPriceChange(formData.project_price_id, {
                                        optionId: option?.id ?? "",
                                        optionChanged: true,
                                    })
                                }
                                required={partnerOptionNeeded || optionMustStay}
                                placeholder={partnerOptionNeeded ? "Select option" : "Full project"}
                                error={partnerOptionNeeded && (!!errors.project_price_option_id || !projectOptionChoices.length)}
                                helperText={projectOptionHelper}
                            />
                        </Grid>
                    )}
                    {projectOption && (
                        <Grid item size={{ xs: 12 }}>
                            <Typography variant="caption" component="p" color="text.secondary">
                                {[
                                    projectOption.special_items?.length > 0 &&
                                        `Special items included: ${projectOption.special_items.map((i) => `${i.product_name || specialItemName(i.product_id)} × ${Number(i.quantity)}`).join(", ")}`,
                                    projectOption.exclude_sales_commission && "No sales commission on this order",
                                    projectOption.exclude_installation_commission && "No fabrication / installation commission on this order",
                                ]
                                    .filter(Boolean)
                                    .join(" · ")}
                            </Typography>
                        </Grid>
                    )}
                </Grid>

                <Box sx={COMPACT_SECTION_HEADER_STYLE}>
                    <Typography {...titleProps}>Technical Details</Typography>
                </Box>
                {sortedTechnicalSections.map((section) => (
                    <Accordion key={section.key} expanded={expandedAccordions[section.key]} onChange={handleAccordionChange(section.key)} sx={accordionStyles}>
                        <AccordionSummary expandIcon={<ExpandMoreIcon />} sx={accordionSummaryStyles}>
                            <Typography variant="subtitle2" fontWeight={600} fontSize="0.8rem">{section.title}</Typography>
                        </AccordionSummary>
                        <AccordionDetails sx={accordionDetailsStyles}>
                            <SubstituteSelector
                                lines={bomLines.filter((line) => line.sectionKey === section.key)}
                                onSelect={handleSubstituteSelect}
                                disabled={loadingOptions}
                            />
                            <TechnicalSection
                                section={section}
                                formData={formData}
                                options={options}
                                productMakes={options.productMakes || []}
                                fallbackBySection={fallbackBySection}
                                disabled={projectPriceDisabled}
                                handleChange={handleChange}
                                handleAutocompleteChange={handleAutocompleteChange}
                                patchForm={patchForm}
                            />
                            <Grid container spacing={COMPACT_FORM_SPACING} sx={{ mt: 0.5 }}>
                                <Grid item size={{ xs: 12, md: 4 }}>
                                    <Input
                                        fullWidth
                                        label={`${section.title} Remarks`}
                                        name={`technical_remarks_${section.key}`}
                                        value={formData.technical_remarks?.[section.key] ?? ""}
                                        onChange={(e) => {
                                            patchForm({
                                                technical_remarks: {
                                                    ...(formData.technical_remarks || {}),
                                                    [section.key]: e.target.value ?? "",
                                                },
                                            });
                                        }}
                                        multiline
                                        rows={1}
                                    />
                                </Grid>
                            </Grid>
                        </AccordionDetails>
                    </Accordion>
                ))}

                <Box sx={COMPACT_SECTION_HEADER_STYLE}>
                    <Typography {...titleProps}>Extra Materials</Typography>
                </Box>
                <ExtraMaterialsSection
                    formData={formData}
                    products={options.products || []}
                    patchForm={patchForm}
                    errors={errors}
                />

                <Box sx={COMPACT_SECTION_HEADER_STYLE}>
                    <Typography {...titleProps}>Project Price Details</Typography>
                </Box>
                <Grid container spacing={COMPACT_FORM_SPACING}>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" inputProps={{ step: "0.001" }} label="Project Capacity" name="project_capacity" value={formData.project_capacity} onChange={handleChange} required disabled error={!!errors.project_capacity} helperText={errors.project_capacity} sx={{ "& .MuiOutlinedInput-root.Mui-disabled": { bgcolor: "grey.300" } }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" inputProps={{ step: "0.01" }} label="Price Per KW" name="price_per_kw" value={formData.price_per_kw} onChange={handlePricePerKwChange} disabled={projectRateLocked} required error={!!errors.price_per_kw} helperText={errors.price_per_kw} sx={projectRateLocked ? lockedSx : undefined} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" inputProps={{ step: "1" }} label="Total Project Value" name="total_project_value" value={formData.total_project_value} onChange={handleTotalProjectValueChange} disabled={projectRateLocked} required error={!!errors.total_project_value} helperText={errors.total_project_value} sx={projectRateLocked ? lockedSx : undefined} />
                    </Grid>
                    {hasSwappedItem && (
                        <Grid item size={{ xs: 12 }}>
                            <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                {substituteEffect === 0
                                    ? "Substitute items selected — no price change"
                                    : `Price with standard items ${formatInr(Number(formData.total_project_value) - substituteEffect)} · Substitute items ${formatPriceEffect(substituteEffect)} · Total Project Value ${formatInr(formData.total_project_value)}`}
                            </Typography>
                        </Grid>
                    )}
                    {basePriceEnabled && (
                        <>
                            <Grid item size={{ xs: 12, md: 3 }}>
                                <Input fullWidth type="number" inputProps={{ step: "0.01" }} label="Base Price Per KW" name="base_price_per_kw" value={formData.base_price_per_kw ?? ""} onChange={handleBasePricePerKwChange} disabled={projectPriceDisabled} error={!!errors.base_price_per_kw} helperText={errors.base_price_per_kw} sx={projectPriceDisabled ? lockedSx : undefined} />
                            </Grid>
                            <Grid item size={{ xs: 12, md: 3 }}>
                                <Input fullWidth type="number" inputProps={{ step: "1" }} label="Base Total Value" name="base_total_value" value={formData.base_total_value ?? ""} onChange={handleBaseTotalValueChange} disabled={projectPriceDisabled} error={!!errors.base_total_value} helperText={errors.base_total_value} sx={projectPriceDisabled ? lockedSx : undefined} />
                            </Grid>
                            {estimatedProjectCommission != null && (
                                <Grid item size={{ xs: 12 }}>
                                    <Typography variant="caption" sx={{ color: "success.dark", fontWeight: 600 }}>
                                        Est. project commission (internal): {formatInr(estimatedProjectCommission)}
                                        {` · (Project − Base) ÷ (1 + ${projectCommissionRate}%)`}
                                    </Typography>
                                </Grid>
                            )}
                            {(projectPriceDisabled || isBelowBasePrice) && (
                                <Grid item size={{ xs: 12 }}>
                                    <Typography variant="caption" sx={{ color: isBelowBasePrice && projectPriceDisabled ? "warning.main" : "text.secondary" }}>
                                        {projectPriceDisabled
                                            ? isBelowBasePrice
                                                ? "Price after discount is below base price — manager approval will be required."
                                                : "Base price is set by the project master and selected substitutes. If the price after discount is at or above base price, no approval is needed."
                                            : "Price after discount is below base price."}
                                    </Typography>
                                </Grid>
                            )}
                        </>
                    )}
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="Structure Amount" name="structure_amount" value={formData.structure_amount} onChange={handleChange} disabled={projectPriceDisabled} sx={projectPriceDisabled ? { "& .MuiOutlinedInput-root.Mui-disabled": { bgcolor: "grey.300" } } : undefined} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" inputProps={{ step: "1" }} label="Subsidy Amount" name="subsidy_amount" value={formData.subsidy_amount} onChange={handleChange} disabled={projectPriceDisabled} sx={projectPriceDisabled ? { "& .MuiOutlinedInput-root.Mui-disabled": { bgcolor: "grey.300" } } : undefined} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" inputProps={{ step: "1" }} label="State Subsidy Amount" name="state_subsidy_amount" value={formData.state_subsidy_amount} onChange={handleChange} disabled={projectPriceDisabled} sx={projectPriceDisabled ? { "& .MuiOutlinedInput-root.Mui-disabled": { bgcolor: "grey.300" } } : undefined} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="Netmeter Amount" name="netmeter_amount" value={formData.netmeter_amount} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="Stamp Charges" name="stamp_charges" value={formData.stamp_charges} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="GEDA Application Amount" name="state_government_amount" value={formData.state_government_amount} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <AutocompleteField
                            fullWidth
                            name="discount_type"
                            label="Discount Type"
                            options={[{ value: "Before Tax", label: "Before Tax" }, { value: "After Tax", label: "After Tax" }]}
                            getOptionLabel={(o) => o?.label ?? o?.value ?? ""}
                            value={formData.discount_type ? { value: formData.discount_type, label: formData.discount_type } : null}
                            onChange={(e, newValue) => handleChange({ target: { name: "discount_type", value: newValue?.value ?? "" } })}
                            placeholder="Type to search..."
                        />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="Discount" name="discount" value={formData.discount} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="GST Rate (%)" name="gst_rate" value={formData.gst_rate} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Additional Cost Details 1" name="additional_cost_details_1" value={formData.additional_cost_details_1} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="Amount 1" name="additional_cost_amount_1" value={formData.additional_cost_amount_1} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input
                            fullWidth
                            label="Additional Cost Details 2"
                            name="additional_cost_details_2"
                            value={formData.additional_cost_details_2}
                            onChange={handleChange}
                            disabled={!!formData.add_extra_materials}
                            InputProps={formData.add_extra_materials ? { readOnly: true } : undefined}
                            sx={
                                formData.add_extra_materials
                                    ? { "& .MuiOutlinedInput-root.Mui-disabled": { bgcolor: "grey.300" } }
                                    : undefined
                            }
                        />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input
                            fullWidth
                            type="number"
                            label="Amount 2"
                            name="additional_cost_amount_2"
                            value={formData.additional_cost_amount_2}
                            onChange={handleChange}
                            disabled={!!formData.add_extra_materials}
                            InputProps={formData.add_extra_materials ? { readOnly: true } : undefined}
                            sx={
                                formData.add_extra_materials
                                    ? { "& .MuiOutlinedInput-root.Mui-disabled": { bgcolor: "grey.300" } }
                                    : undefined
                            }
                        />
                    </Grid>
                </Grid>

                <Box sx={COMPACT_SECTION_HEADER_STYLE}>
                    <Typography {...titleProps}>Terms and Conditions</Typography>
                </Box>
                <Grid container spacing={COMPACT_FORM_SPACING}>
                    <Grid item size={{ xs: 12, md: 4 }}>
                        <Input fullWidth type="number" label="System Warranty (Years)" name="system_warranty_years" value={formData.system_warranty_years} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 4 }}>
                        <Input fullWidth label="Payment Terms" name="payment_terms" value={formData.payment_terms} onChange={handleChange} multiline rows={2} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 4 }}>
                        <Input fullWidth label="Remarks" name="remarks" value={formData.remarks} onChange={handleChange} multiline rows={2} />
                    </Grid>
                </Grid>

                <Box sx={COMPACT_SECTION_HEADER_STYLE}>
                    <Typography {...titleProps}>Graph Generation Details</Typography>
                </Box>
                <Grid container spacing={COMPACT_FORM_SPACING}>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="Price Per Unit (₹/kWh)" name="graph_price_per_unit" value={formData.graph_price_per_unit} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="Per Day Generation (kWh)" name="graph_per_day_generation" value={formData.graph_per_day_generation} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="Yearly Increment in Price (%)" name="graph_yearly_increment_price" value={formData.graph_yearly_increment_price} onChange={handleChange} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth type="number" label="Yearly Decrement in Generation (%)" name="graph_yearly_decrement_generation" value={formData.graph_yearly_decrement_generation} onChange={handleChange} />
                    </Grid>
                </Grid>

                <Box sx={COMPACT_SECTION_HEADER_STYLE}>
                    <Typography {...titleProps}>Final Payable Details</Typography>
                </Box>
                <Grid container spacing={COMPACT_FORM_SPACING}>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Project Cost" value={formData.total_project_value || 0} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Netmeter (+)" value={formData.netmeter_amount || 0} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Stamp Charges (+)" value={formData.stamp_charges || 0} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="GEDA Application Amount (+)" value={formData.state_government_amount || 0} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Structure (+)" value={formData.structure_amount || 0} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Additional Amt 1 (+)" value={formData.additional_cost_amount_1 || 0} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Additional Amt 2 (+)" value={formData.additional_cost_amount_2 || 0} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Discount (-)" value={formData.discount || 0} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="GST (+)" value={totals.gstAmount.toFixed(2)} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Total Payable (=)" value={totals.totalPayable.toFixed(2)} InputProps={{ readOnly: true }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Subsidy Amount (-)" value={formData.subsidy_amount || 0} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="State Subsidy (-)" value={formData.state_subsidy_amount || 0} InputProps={{ readOnly: true }} sx={{ bgcolor: "action.hover" }} />
                    </Grid>
                    <Grid item size={{ xs: 12, md: 3 }}>
                        <Input fullWidth label="Effective Cost (=)" value={totals.effectiveCost.toFixed(2)} InputProps={{ readOnly: true }} />
                    </Grid>
                </Grid>

                <FormActions>
                    {onCancel && (
                        <Button type="button" variant="outline" onClick={onCancel} disabled={loading || loadingOptions}>Cancel</Button>
                    )}
                    <LoadingButton type="submit" loading={loading || loadingOptions}>Submit</LoadingButton>
                </FormActions>
            </Box>
        </FormContainer>
    );
}
