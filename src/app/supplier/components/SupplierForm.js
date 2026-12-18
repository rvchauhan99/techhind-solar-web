"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import Input from "@/components/common/Input";
import Checkbox from "@/components/common/Checkbox";
import Select, { MenuItem } from "@/components/common/Select";
import { SUPPLIER_VENDOR_CATEGORIES } from "@/constants/supplierVendorCategories";
import mastersService, { getDefaultState } from "@/services/mastersService";
import { getNextSupplierCode } from "@/services/supplierService";
import {
  validateGSTIN,
  validatePAN,
  validateEmail,
  validatePhone,
  validatePostalCode,
  formatPhone,
  formatToUpperCase,
  derivePanFromGstin,
} from "@/utils/validators";
import { cn } from "@/lib/utils";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";
import AddressFields, { DEFAULT_COUNTRY, isIndiaCountry } from "@/components/common/AddressFields";
import CurrencySelect, { DEFAULT_CURRENCY } from "@/components/common/CurrencySelect";

const COMPACT_FORM_SPACING = 2;
const FORM_PADDING = 3;

export default function SupplierForm({
  defaultValues = {},
  onSubmit,
  loading,
  serverError = null,
  onClearServerError = () => {},
  onCancel = null,
}) {
  const [formData, setFormData] = useState({
    supplier_code: "",
    supplier_name: "",
    contact_person: "",
    phone: "",
    email: "",
    address: "",
    city: "",
    state_id: "",
    pincode: "",
    country: DEFAULT_COUNTRY,
    state_text: "",
    currency_code: DEFAULT_CURRENCY,
    gstin: "",
    pan_number: "",
    contact_designation: "",
    credit_period_days: "",
    vendor_category: "",
    is_active: true,
  });
  const [errors, setErrors] = useState({});
  const [loadingNextCode, setLoadingNextCode] = useState(false);

  useEffect(() => {
    if (defaultValues && Object.keys(defaultValues).length > 0) {
      setFormData({
        supplier_code: defaultValues.supplier_code || "",
        supplier_name: defaultValues.supplier_name || "",
        contact_person: defaultValues.contact_person || "",
        phone: defaultValues.phone || "",
        email: defaultValues.email || "",
        address: defaultValues.address || "",
        city: defaultValues.city || "",
        state_id: defaultValues.state_id || "",
        pincode: defaultValues.pincode || "",
        country: defaultValues.country || DEFAULT_COUNTRY,
        state_text: defaultValues.state_text || defaultValues.state_name || defaultValues.state || "",
        currency_code: defaultValues.currency_code || DEFAULT_CURRENCY,
        gstin: defaultValues.gstin || "",
        pan_number: defaultValues.pan_number || "",
        contact_designation: defaultValues.contact_designation || "",
        credit_period_days:
          defaultValues.credit_period_days === null || defaultValues.credit_period_days === undefined
            ? ""
            : String(defaultValues.credit_period_days),
        vendor_category: defaultValues.vendor_category || "",
        is_active: defaultValues.is_active !== undefined ? defaultValues.is_active : true,
      });
    }
  }, [defaultValues]);

  useEffect(() => {
    const isAdd = !defaultValues?.id;
    const noCode = !defaultValues?.supplier_code || String(defaultValues?.supplier_code || "").trim() === "";
    if (isAdd && noCode) {
      getNextSupplierCode()
        .then((code) => {
          if (code) setFormData((prev) => ({ ...prev, supplier_code: code }));
        })
        .catch(() => {});
    }
  }, [defaultValues?.id, defaultValues?.supplier_code]);

  const handleGenerateCode = () => {
    setLoadingNextCode(true);
    getNextSupplierCode()
      .then((code) => {
        if (code) setFormData((prev) => ({ ...prev, supplier_code: code }));
      })
      .catch(() => {})
      .finally(() => setLoadingNextCode(false));
  };

  useEffect(() => {
    const loadDefaultState = async () => {
      if (!defaultValues || Object.keys(defaultValues).length === 0) {
        if (!formData.state_id) {
          try {
            const defaultStateRes = await getDefaultState();
            const defaultState =
              defaultStateRes?.result || defaultStateRes?.data || defaultStateRes;
            if (defaultState?.id) {
              setFormData((prev) => {
                if (!prev.state_id) {
                  return { ...prev, state_id: defaultState.id };
                }
                return prev;
              });
            }
          } catch (err) {
            console.error("Failed to load default state:", err);
          }
        }
      }
    };
    loadDefaultState();
  }, [defaultValues, formData.state_id]);

  const validateField = (name, value) => {
    let error = "";
    switch (name) {
      case "supplier_code":
        if (!value || value.trim() === "") error = "Supplier Code is required";
        break;
      case "supplier_name":
        if (!value || value.trim() === "") error = "Supplier Name is required";
        break;
      case "state_id":
        if (!value || String(value).trim() === "") error = "State is required";
        break;
      case "email":
        if (value && value.trim() !== "") {
          const emailValidation = validateEmail(value);
          if (!emailValidation.isValid) error = emailValidation.message;
        }
        break;
      case "phone":
        if (value && value.trim() !== "") {
          const phoneValidation = validatePhone(value);
          if (!phoneValidation.isValid) error = phoneValidation.message;
        }
        break;
      case "gstin":
        if (value && value.trim() !== "") {
          const gstinValidation = validateGSTIN(value);
          if (!gstinValidation.isValid) error = gstinValidation.message;
        }
        break;
      case "pan_number":
        if (value && value.trim() !== "") {
          const panValidation = validatePAN(value);
          if (!panValidation.isValid) error = panValidation.message;
        }
        break;
      case "credit_period_days":
        if (value !== "" && value != null && !/^\d+$/.test(String(value).trim())) {
          error = "Enter whole days (0 or more)";
        }
        break;
      case "pincode":
        if (value && value.trim() !== "") {
          const pincodeValidation = validatePincode(value);
          if (!pincodeValidation.isValid) error = pincodeValidation.message;
        }
        break;
      default:
        break;
    }
    return error;
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    let processedValue = type === "checkbox" ? checked : value;
    if (type !== "checkbox") {
      if (name === "gstin" || name === "pan_number") {
        processedValue = formatToUpperCase(value);
      } else if (name === "phone") {
        processedValue = value;
      }
    }
    if (name === "gstin") {
      const newGstin = processedValue;
      const isGstinEmpty = !newGstin || newGstin.trim() === "";
      const derivedPan = isGstinEmpty ? null : derivePanFromGstin(newGstin);
      setFormData((prev) => ({
        ...prev,
        gstin: newGstin,
        pan_number: isGstinEmpty ? "" : (derivedPan != null ? derivedPan : prev.pan_number),
      }));
    } else {
      setFormData((prev) => ({ ...prev, [name]: processedValue }));
    }
    if (errors[name]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }
    if (serverError) onClearServerError();
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    if (name === "phone" && value && value.trim() !== "") {
      const formatted = formatPhone(value);
      setFormData((prev) => ({ ...prev, [name]: formatted }));
    }
    const error = validateField(name, value);
    if (error) {
      setErrors((prev) => ({ ...prev, [name]: error }));
    } else {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const validationErrors = {};
    if (!formData.supplier_code || formData.supplier_code.trim() === "") {
      validationErrors.supplier_code = "Supplier Code is required";
    }
    if (!formData.supplier_name || formData.supplier_name.trim() === "") {
      validationErrors.supplier_name = "Supplier Name is required";
    }
    if (!formData.state_id || String(formData.state_id).trim() === "") {
      validationErrors.state_id = "State is required";
    }
    if (formData.email && formData.email.trim() !== "") {
      const emailValidation = validateEmail(formData.email);
      if (!emailValidation.isValid) validationErrors.email = emailValidation.message;
    }
    if (formData.phone && formData.phone.trim() !== "") {
      const phoneValidation = validatePhone(formData.phone);
      if (!phoneValidation.isValid) validationErrors.phone = phoneValidation.message;
    }
    if (isIndiaCountry(formData.country) && formData.gstin && formData.gstin.trim() !== "") {
      const gstinValidation = validateGSTIN(formData.gstin);
      if (!gstinValidation.isValid) validationErrors.gstin = gstinValidation.message;
    }
    if (isIndiaCountry(formData.country) && formData.pan_number && formData.pan_number.trim() !== "") {
      const panValidation = validatePAN(formData.pan_number);
      if (!panValidation.isValid) validationErrors.pan_number = panValidation.message;
    }
    if (formData.pincode && formData.pincode.trim() !== "") {
      const pincodeValidation = validatePostalCode(formData.pincode, formData.country);
      if (!pincodeValidation.isValid) validationErrors.pincode = pincodeValidation.message;
    }
    const creditRaw = String(formData.credit_period_days ?? "").trim();
    if (creditRaw !== "" && !/^\d+$/.test(creditRaw)) {
      validationErrors.credit_period_days = "Enter whole days (0 or more)";
    }
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    const india = isIndiaCountry(formData.country);
    const submitData = {
      ...formData,
      supplier_code: formData.supplier_code.trim(),
      supplier_name: formData.supplier_name.trim(),
      contact_person: formData.contact_person?.trim() || "",
      phone: formData.phone?.trim() || "",
      email: formData.email?.trim() || "",
      address: formData.address?.trim() || "",
      city: formData.city?.trim() || "",
      pincode: formData.pincode?.trim() || "",
      country: formData.country || DEFAULT_COUNTRY,
      state_id: formData.state_id || null,
      state_text: formData.state_text || "",
      currency_code: formData.currency_code || DEFAULT_CURRENCY,
      gstin: india ? formData.gstin?.trim().toUpperCase() || "" : formData.gstin?.trim() || "",
      pan_number: india ? formData.pan_number?.trim().toUpperCase() || "" : formData.pan_number?.trim() || "",
      contact_designation: formData.contact_designation?.trim() || null,
      credit_period_days: creditRaw === "" ? null : parseInt(creditRaw, 10),
      vendor_category: formData.vendor_category || null,
    };
    setErrors({});
    onSubmit(submitData);
  };

  return (
    <form onSubmit={handleSubmit} onKeyDown={preventEnterSubmit} className="flex flex-col h-full">
      <FormContainer>
        <div className={cn("p-4 space-y-4")}>
          {serverError && (
            <div
              role="alert"
              className="mb-2 rounded-md bg-destructive/10 text-destructive text-sm p-3 flex items-center justify-between"
            >
              <span>{serverError}</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-destructive hover:opacity-80"
                aria-label="Dismiss"
                onClick={onClearServerError}
              >
                ×
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <Input
                  fullWidth
                  name="supplier_code"
                  label="Supplier Code"
                  value={formData.supplier_code}
                  onChange={handleChange}
                  required
                  error={!!errors.supplier_code}
                  helperText={errors.supplier_code}
                />
                {!defaultValues?.id && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleGenerateCode}
                    disabled={loadingNextCode}
                    className="shrink-0 self-end"
                  >
                    {loadingNextCode ? (
                      <span className="size-4 animate-spin rounded-full border-2 border-primary border-t-transparent block" />
                    ) : (
                      "Generate"
                    )}
                  </Button>
                )}
              </div>
            </div>
            <Input
              fullWidth
              name="supplier_name"
              label="Supplier Name"
              value={formData.supplier_name}
              onChange={handleChange}
              required
              error={!!errors.supplier_name}
              helperText={errors.supplier_name}
            />
            <Input
              fullWidth
              name="contact_person"
              label="Contact Person"
              value={formData.contact_person}
              onChange={handleChange}
            />
            <Input
              fullWidth
              name="contact_designation"
              label="Designation"
              value={formData.contact_designation}
              onChange={handleChange}
              inputProps={{ maxLength: 100 }}
              placeholder="Owner, Sales Person, BD..."
            />
            <Input
              fullWidth
              name="phone"
              label="Phone"
              value={formData.phone}
              onChange={handleChange}
              onBlur={handleBlur}
              error={!!errors.phone}
              helperText={errors.phone}
              placeholder="9876543210 or +91 9876543210"
            />
            <Input
              fullWidth
              name="email"
              label="Email"
              type="email"
              value={formData.email}
              onChange={handleChange}
              onBlur={handleBlur}
              error={!!errors.email}
              helperText={errors.email}
            />
            <Input
              fullWidth
              name="city"
              label="City"
              value={formData.city}
              onChange={handleChange}
            />
            <AddressFields
              values={formData}
              onChange={handleChange}
              errors={errors}
              fieldNames={{
                country: "country",
                state_id: "state_id",
                state: "state_text",
                pincode: "pincode",
              }}
              requiredState
            />
            <CurrencySelect
              fullWidth
              name="currency_code"
              label="Currency"
              value={formData.currency_code}
              onChange={handleChange}
            />
            <Select
              fullWidth
              name="vendor_category"
              label="Vendor Category"
              value={formData.vendor_category}
              onChange={handleChange}
              placeholder="Select category"
            >
              {SUPPLIER_VENDOR_CATEGORIES.map((c) => (
                <MenuItem key={c} value={c}>
                  {c}
                </MenuItem>
              ))}
            </Select>
            <Input
              fullWidth
              name="credit_period_days"
              label="Credit Period (Days)"
              type="number"
              value={formData.credit_period_days}
              onChange={handleChange}
              onBlur={handleBlur}
              error={!!errors.credit_period_days}
              helperText={errors.credit_period_days}
              inputProps={{ min: 0, step: 1 }}
              placeholder="e.g. 30 (0 = Advance)"
            />
            <Input
              fullWidth
              name="address"
              label="Address"
              value={formData.address}
              onChange={handleChange}
              multiline
              rows={2}
              className="md:col-span-2"
            />
            {isIndiaCountry(formData.country) && (
              <>
            <Input
              fullWidth
              name="gstin"
              label="GSTIN"
              value={formData.gstin}
              onChange={handleChange}
              onBlur={handleBlur}
              error={!!errors.gstin}
              helperText={errors.gstin}
              inputProps={{ maxLength: 15 }}
              placeholder="27AAAAA0000A1Z5"
            />
            <Input
              fullWidth
              name="pan_number"
              label="PAN Number"
              value={formData.pan_number}
              onChange={handleChange}
              onBlur={handleBlur}
              error={!!errors.pan_number}
              helperText={errors.pan_number}
              inputProps={{ maxLength: 10 }}
              placeholder="ABCDE1234F"
            />
              </>
            )}
            <Checkbox
              name="is_active"
              label="Is Active"
              checked={!!formData.is_active}
              onChange={handleChange}
            />
          </div>
        </div>

        <FormActions>
          {onCancel && (
            <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={loading}>
              Cancel
            </Button>
          )}
          <Button type="submit" size="sm" loading={loading} className="min-w-[120px]">
            {defaultValues?.id ? "Update" : "Add"}
          </Button>
        </FormActions>
      </FormContainer>
    </form>
  );
}
