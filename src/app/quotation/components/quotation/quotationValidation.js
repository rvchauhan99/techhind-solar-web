/**
 * Centralized quotation validation. Returns structured error object.
 */
import { validateE164Phone, validateEmail, validatePostalCode } from "@/utils/validators";
import { isIndiaCountry } from "@/components/common/AddressFields";
import { validateLocationHierarchy } from "@/components/common/LocationHierarchyFields";

const sameId = (a, b) => Number(a || 0) === Number(b || 0);

/**
 * Whether a Channel Partner option must still be chosen. A saved quotation keeps its own choice, as on the server.
 * @param {boolean} required the company asks for it and the inquiry has a channel partner
 */
export function needsPartnerOption(formData, { required, isNew, initialValues }) {
    if (!required || (formData.project_price_id && formData.project_price_option_id)) return false;
    return (
        isNew ||
        !!Number(initialValues?.project_price_option_id) ||
        !sameId(formData.project_price_id, initialValues?.project_price_id)
    );
}

/**
 * @param {Record<string, unknown>} formData
 * @param {boolean} [context.optionRequired] see needsPartnerOption
 * @returns {Record<string, string>} field name -> error message
 */
export function validateQuotation(formData, { isNew = true, initialValues = {}, optionRequired = false } = {}) {
    const errors = {};
    const india = isIndiaCountry(formData.country);

    if (!formData.quotation_date) errors.quotation_date = "Quotation Date is required";
    if (!formData.valid_till) errors.valid_till = "Valid Till is required";
    if (!formData.user_id) errors.user_id = "Quotation By (User) is required";
    if (!formData.branch_id) errors.branch_id = "Branch is required";
    if (!formData.customer_name) errors.customer_name = "Customer Name is required";

    if (!formData.mobile_number) {
        errors.mobile_number = "Mobile Number is required";
    } else {
        const phoneValidation = validateE164Phone(String(formData.mobile_number), { required: true });
        if (!phoneValidation.isValid) errors.mobile_number = phoneValidation.message;
    }

    if (formData.email && String(formData.email).trim() !== "") {
        const emailValidation = validateEmail(String(formData.email));
        if (!emailValidation.isValid) errors.email = emailValidation.message;
    }

    if (!formData.state_id) errors.state_id = "State is required";
    if (india) {
        // District, Taluka, Pincode required on new quotations; existing ones only when the address is changed.
        Object.assign(errors, validateLocationHierarchy(formData, { isNew, initialValues }));
        if (!formData.pin_code || String(formData.pin_code).trim() === "") errors.pin_code = "Pincode is required";
    } else if (!formData.pin_code || String(formData.pin_code).trim() === "") {
        errors.pin_code = "Postal code is required";
    } else {
        const postal = validatePostalCode(formData.pin_code, formData.country);
        if (!postal.isValid) errors.pin_code = postal.message;
    }
    if (!formData.order_type_id) errors.order_type_id = "Order Type is required";
    if (!formData.project_scheme_id) errors.project_scheme_id = "Project Scheme is required";
    if (needsPartnerOption(formData, { required: optionRequired, isNew, initialValues })) {
        const key = formData.project_price_id ? "project_price_option_id" : "project_price_id";
        errors[key] = formData.project_price_id
            ? "Select the Channel Partner option"
            : "Select a project with a Channel Partner option";
    }
    if (!formData.project_capacity) errors.project_capacity = "Project Capacity is required";
    if (!formData.price_per_kw) errors.price_per_kw = "Price Per KW is required";
    if (!formData.total_project_value) errors.total_project_value = "Total Project Value is required";
    ["base_price_per_kw", "base_total_value"].forEach((key) => {
        const v = formData[key];
        if (v !== "" && v !== null && v !== undefined && !(Number(v) > 0)) {
            errors[key] = "Base price must be greater than 0";
        }
    });

    if (formData.add_extra_materials) {
        const rows = Array.isArray(formData.extra_materials) ? formData.extra_materials : [];
        if (rows.length === 0) {
            errors.add_extra_materials = "Add at least one Extra Materials item or uncheck the option";
        }
        rows.forEach((row, idx) => {
            if (!row?.product_id) {
                errors[`extra_materials_${idx}_product`] = "Product is required";
            }
            const qty = Number(row?.quantity);
            if (!Number.isFinite(qty) || qty <= 0) {
                errors[`extra_materials_${idx}_quantity`] = "Quantity must be greater than 0";
            }
            const last = Number(row?.last_purchase_price);
            if (!Number.isFinite(last) || last <= 0) {
                errors[`extra_materials_${idx}_last_purchase`] = "Last purchase price is required";
            }
        });
    }

    return errors;
}
