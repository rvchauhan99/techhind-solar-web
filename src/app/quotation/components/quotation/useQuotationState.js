/**
 * Quotation form state: formData, updates, normalization, validation.
 */
import { useState, useEffect, useCallback } from "react";
import { getInitialFormData, getInitialTechnicalRemarks } from "./quotationConfig";
import { validateQuotation } from "./quotationValidation";
import { validateE164Phone, validateEmail } from "@/utils/validators";
import { toWholeRupeeOrEmpty, roundToPaise } from "./quotationCalculations";
import { buildBomLinesFromSnapshot, toSubstituteSelections } from "./bomSubstituteSelection";
import { buildBomSubstitutesByProductId } from "./bomSubstituteUtils";

const WHOLE_RUPEE_KEYS = new Set([
    "total_project_value",
    "base_total_value",
    "subsidy_amount",
    "state_subsidy_amount",
]);

const toNumber = (v) =>
    v === "" || v === null || v === undefined ? null : Number(v);

const extractTechnicalRemarks = (defaultValues = {}) => {
    const explicitRemarks = defaultValues?.technical_remarks;
    if (explicitRemarks && typeof explicitRemarks === "object" && !Array.isArray(explicitRemarks)) {
        return getInitialTechnicalRemarks(explicitRemarks);
    }
    const bomSnapshot = Array.isArray(defaultValues?.bom_snapshot) ? defaultValues.bom_snapshot : [];
    const metaRemarks = bomSnapshot.find((line) => line?.entry_type === "meta" && line?.section_remarks)?.section_remarks;
    if (metaRemarks && typeof metaRemarks === "object" && !Array.isArray(metaRemarks)) {
        return getInitialTechnicalRemarks(metaRemarks);
    }
    const sectionRemarks = {};
    bomSnapshot.forEach((line) => {
        if (!line?.section_key || line?.section_remark == null) return;
        if (sectionRemarks[line.section_key]) return;
        sectionRemarks[line.section_key] = String(line.section_remark);
    });
    return getInitialTechnicalRemarks(sectionRemarks);
};

const isExtraMaterialLine = (line) =>
    line && (line.entry_type === "extra_material" || line.is_extra_material === true);

const extractExtraMaterials = (defaultValues = {}) => {
    if (Array.isArray(defaultValues?.extra_materials) && defaultValues.extra_materials.length > 0) {
        return defaultValues.extra_materials;
    }
    const bomSnapshot = Array.isArray(defaultValues?.bom_snapshot) ? defaultValues.bom_snapshot : [];
    return bomSnapshot
        .filter(isExtraMaterialLine)
        .map((line) => ({
            product_id: line.product_id ?? "",
            quantity: line.quantity ?? "",
            last_purchase_price: line.last_purchase_price ?? "",
            last_purchase_source: line.last_purchase_source ?? null,
            missing_price: line.last_purchase_source === "manual",
            unit_excl: line.unit_excl ?? "",
            unit_incl: line.unit_incl ?? "",
            line_amount: line.line_amount ?? "",
            profit_margin_percent: line.profit_margin_percent_applied ?? 0,
            gst_percent: line.gst_percent ?? 0,
            warehouse_id: line.warehouse_id ?? null,
            product_name: line.product_name ?? null,
        }));
};

/**
 * @param {{ user: { id?: string } | null; defaultValues?: Record<string, unknown> }}
 * @returns {{
 *   formData: Record<string, unknown>;
 *   setFormData: React.Dispatch<React.SetStateAction<Record<string, unknown>>>;
 *   errors: Record<string, string>;
 *   setErrors: React.Dispatch<React.SetStateAction<Record<string, string>>>;
 *   handleChange: (e: { target: { name: string; value: unknown; type?: string; checked?: boolean } }) => void;
 *   handleAutocompleteChange: (name: string, value: unknown[]) => void;
 *   patchForm: (patch: Record<string, unknown>) => void;
 *   validate: () => Record<string, string>;
 *   buildPayload: () => Record<string, unknown>;
 * }}
 */
export function useQuotationState({ user, defaultValues = {} }) {
    const [formData, setFormData] = useState(() =>
        getInitialFormData(user, {})
    );
    const [errors, setErrors] = useState({});

    useEffect(() => {
        if (!defaultValues || Object.keys(defaultValues).length === 0) return;
        const cleanedValues = Object.fromEntries(
            Object.entries(defaultValues).map(([key, value]) => {
                if (value === null || value === undefined) return [key, ""];
                if (WHOLE_RUPEE_KEYS.has(key)) return [key, toWholeRupeeOrEmpty(value)];
                if ((key === "price_per_kw" || key === "base_price_per_kw") && value !== "") {
                    return [key, roundToPaise(value)];
                }
                return [key, value];
            })
        );
        cleanedValues.technical_remarks = extractTechnicalRemarks(defaultValues);
        const extraRows = extractExtraMaterials(defaultValues);
        cleanedValues.extra_materials = extraRows;
        cleanedValues.add_extra_materials =
            defaultValues.add_extra_materials === true || extraRows.length > 0;
        cleanedValues.bom_substitutes_by_product_id = buildBomSubstitutesByProductId(
            defaultValues.bom_snapshot
        );
        cleanedValues.bom_lines = buildBomLinesFromSnapshot(defaultValues.bom_snapshot);
        if (cleanedValues.add_extra_materials && extraRows.length > 0) {
            const sum = extraRows.reduce((s, r) => s + (Number(r.line_amount) || 0), 0);
            if (sum > 0) {
                cleanedValues.additional_cost_details_2 =
                    cleanedValues.additional_cost_details_2 || "Additional Material";
                if (
                    cleanedValues.additional_cost_amount_2 === "" ||
                    cleanedValues.additional_cost_amount_2 == null
                ) {
                    cleanedValues.additional_cost_amount_2 = sum;
                }
            }
        }
        setFormData((prev) => ({ ...prev, ...cleanedValues }));
    }, [defaultValues]);

    const handleChange = useCallback(
        (e) => {
            const { name, value, type, checked } = e.target;
            const normalizedValue =
                type === "checkbox" ? checked : value === undefined ? "" : value;

            if (
                (name === "customer_name" || name === "mobile_number") &&
                formData.inquiry_id != null &&
                formData.inquiry_id !== ""
            ) {
                return;
            }

            if (name === "state_id") {
                setFormData((prev) => ({ ...prev, state_id: normalizedValue, city_id: "" }));
                if (errors.state_id || errors.city_id) {
                    setErrors((prev) => {
                        const next = { ...prev };
                        delete next.state_id;
                        delete next.city_id;
                        return next;
                    });
                }
                return;
            }

            let nextValue = normalizedValue;
            if (WHOLE_RUPEE_KEYS.has(name) && normalizedValue !== "" && !Number.isNaN(Number(normalizedValue))) {
                nextValue = toWholeRupeeOrEmpty(normalizedValue);
            }

            if (name === "mobile_number" && normalizedValue && String(normalizedValue).trim() !== "") {
                const phoneValidation = validateE164Phone(String(normalizedValue), { required: true });
                if (!phoneValidation.isValid) {
                    setErrors((prev) => ({ ...prev, [name]: phoneValidation.message }));
                } else {
                    setErrors((prev) => {
                        const next = { ...prev };
                        delete next[name];
                        return next;
                    });
                }
            } else if (name === "email" && normalizedValue && String(normalizedValue).trim() !== "") {
                const emailValidation = validateEmail(String(normalizedValue));
                if (!emailValidation.isValid) {
                    setErrors((prev) => ({ ...prev, [name]: emailValidation.message }));
                } else {
                    setErrors((prev) => {
                        const next = { ...prev };
                        delete next[name];
                        return next;
                    });
                }
            } else if (errors[name]) {
                setErrors((prev) => {
                    const next = { ...prev };
                    delete next[name];
                    return next;
                });
            }

            setFormData((prev) => ({ ...prev, [name]: nextValue }));
        },
        [errors, formData.inquiry_id]
    );

    const handleAutocompleteChange = useCallback((name, value) => {
        setFormData((prev) => ({ ...prev, [name]: value }));
        setErrors((prev) => {
            const next = { ...prev };
            delete next[name];
            return next;
        });
    }, []);

    const patchForm = useCallback((patch) => {
        setFormData((prev) => ({ ...prev, ...patch }));
    }, []);

    const validate = useCallback(({ optionRequired = false } = {}) => {
        const validationErrors = validateQuotation(formData, {
            isNew: !defaultValues?.id,
            initialValues: defaultValues,
            optionRequired,
        });
        setErrors(validationErrors);
        return validationErrors;
    }, [formData, defaultValues]);

    const buildPayload = useCallback(() => {
        const technicalRemarks = getInitialTechnicalRemarks(formData.technical_remarks);
        const { bom_lines: bomLines, project_option_snapshot: _option, ...values } = formData;
        return {
            ...values,
            bom_substitute_selections: toSubstituteSelections(bomLines),
            technical_remarks: technicalRemarks,
            user_id: toNumber(formData.user_id),
            branch_id: toNumber(formData.branch_id),
            inquiry_id: toNumber(formData.inquiry_id),
            customer_id: toNumber(formData.customer_id),
            state_id: toNumber(formData.state_id),
            state_text: formData.state_text || "",
            city_id: toNumber(formData.city_id),
            country: formData.country || "India",
            order_type_id: toNumber(formData.order_type_id),
            project_scheme_id: toNumber(formData.project_scheme_id),
            project_price_id: toNumber(formData.project_price_id),
            project_price_option_id: formData.project_price_id ? toNumber(formData.project_price_option_id) : null,
            project_capacity: toNumber(formData.project_capacity),
            price_per_kw: toNumber(formData.price_per_kw),
            total_project_value: toNumber(formData.total_project_value),
            // Server strips these when base price feature is off and re-locks them to master when a project is selected.
            base_price_per_kw: toNumber(formData.base_price_per_kw),
            base_total_value: toNumber(formData.base_total_value),
            structure_amount: toNumber(formData.structure_amount),
            subsidy_amount: toNumber(formData.subsidy_amount),
            state_subsidy_amount: toNumber(formData.state_subsidy_amount),
            netmeter_amount: toNumber(formData.netmeter_amount),
            stamp_charges: toNumber(formData.stamp_charges),
            state_government_amount: toNumber(formData.state_government_amount),
            discount: toNumber(formData.discount),
            gst_rate: toNumber(formData.gst_rate),
            additional_cost_amount_1: toNumber(formData.additional_cost_amount_1),
            additional_cost_amount_2: toNumber(formData.additional_cost_amount_2),
            add_extra_materials: !!formData.add_extra_materials,
            extra_materials: formData.add_extra_materials
                ? (Array.isArray(formData.extra_materials) ? formData.extra_materials : [])
                    .filter((row) => row?.product_id)
                    .map((row) => ({
                        product_id: toNumber(row.product_id),
                        quantity: toNumber(row.quantity),
                        // Only send last_purchase_price when manual / missing warehouse price
                        ...(row.missing_price || row.last_purchase_source === "manual"
                            ? { last_purchase_price: toNumber(row.last_purchase_price) }
                            : {}),
                    }))
                : [],
            panel_quantity: toNumber(formData.panel_quantity),
            inverter_quantity: toNumber(formData.inverter_quantity),
            hybrid_inverter_quantity: toNumber(formData.hybrid_inverter_quantity),
            battery_quantity: toNumber(formData.battery_quantity),
            acdb_quantity: toNumber(formData.acdb_quantity),
            dcdb_quantity: toNumber(formData.dcdb_quantity),
            system_warranty_years: toNumber(formData.system_warranty_years),
            graph_price_per_unit: toNumber(formData.graph_price_per_unit),
            graph_per_day_generation: toNumber(formData.graph_per_day_generation),
            graph_yearly_increment_price: toNumber(formData.graph_yearly_increment_price),
            graph_yearly_decrement_generation: toNumber(formData.graph_yearly_decrement_generation),
            project_cost: toNumber(formData.project_cost),
            total_payable: toNumber(formData.total_payable),
            effective_cost: toNumber(formData.effective_cost),
            structure_product: toNumber(formData.structure_product),
            panel_product: toNumber(formData.panel_product),
            inverter_product: toNumber(formData.inverter_product),
            battery_product: toNumber(formData.battery_product),
            hybrid_inverter_product: toNumber(formData.hybrid_inverter_product),
            acdb_product: toNumber(formData.acdb_product),
            dcdb_product: toNumber(formData.dcdb_product),
            cable_ac_product: toNumber(formData.cable_ac_product),
            cable_dc_product: toNumber(formData.cable_dc_product),
            earthing_product: toNumber(formData.earthing_product),
            la_product: toNumber(formData.la_product),
        };
    }, [formData]);

    return {
        formData,
        setFormData,
        errors,
        setErrors,
        handleChange,
        handleAutocompleteChange,
        patchForm,
        validate,
        buildPayload,
    };
}
