"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  getReferenceOptionsSearch,
  getReferenceOptionById,
  getFileUrl,
  removeMasterFile,
} from "@/services/mastersService";
import Input from "@/components/common/Input";
import AutocompleteField from "@/components/common/AutocompleteField";
import DateField from "@/components/common/DateField";
import Checkbox from "@/components/common/Checkbox";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toastError, toastSuccess } from "@/utils/toast";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";
import { buildTermsTypeOptions, isMultiRowTermsType } from "@/constants/termsAndConditions";
import { getEntryStageConfig } from "@/utils/commissionEntryStage";
import CountrySelect, { DEFAULT_COUNTRY } from "@/components/common/CountrySelect";
import { PROJECT_OPTION_ITEM_RULES } from "@/constants/projectOptions";

const REASON_TYPE_OPTIONS = [
  { value: "payment_rejection", label: "Payment Rejection" },
];
const PLATFORM_CONFIG_VALUE_TYPE_OPTIONS = [
  { value: "string", label: "String" },
  { value: "number", label: "Number" },
  { value: "boolean", label: "Boolean" },
  { value: "json", label: "JSON" },
];
const YES_NO_OPTIONS = [
  { value: true, label: "Yes" },
  { value: false, label: "No" },
];

const IDENTITY_KEY_HINT = "Identity key — not editable";

const withIdentityLockHint = (fieldName, isUniqueKeyLocked, hasError, control) => {
  if (!isUniqueKeyLocked || hasError) return control;
  return (
    <div key={fieldName} className="space-y-0.5">
      {control}
      <p className="text-xs text-muted-foreground">{IDENTITY_KEY_HINT}</p>
    </div>
  );
};

const MASTER_FIELD_LABEL_OVERRIDES = {
  allow_b2b_sales: "Allow B2B sales",
  allow_in_extra_materials: "Allow in extra materials",
  sort_order: "Sort order",
};

const optionName = (o) => o?.label ?? o?.name ?? "";

/** Several values of another master. The record holds ids only, so the names are looked up. */
function MultiReferenceField({ model, ids, onChange, ...props }) {
  const [names, setNames] = useState({});
  const remember = (list) =>
    setNames((prev) => ({ ...prev, ...Object.fromEntries((list || []).map((o) => [o.id ?? o.value, optionName(o)])) }));
  const missing = ids.filter((id) => !(id in names)).join(",");

  useEffect(() => {
    if (!missing) return undefined;
    let cancelled = false;
    Promise.all(missing.split(",").map((id) => getReferenceOptionById(model, id).catch(() => null))).then((found) => {
      if (cancelled) return;
      remember(missing.split(",").map((id, i) => found[i] || { id, label: `#${id}` }));
    });
    return () => {
      cancelled = true;
    };
  }, [model, missing]);

  return (
    <AutocompleteField
      {...props}
      multiple
      asyncLoadOptions={(q) => getReferenceOptionsSearch(model, { q, limit: 20 })}
      getOptionLabel={(o) => optionName(o) || names[o?.id] || ""}
      value={ids.map((id) => ({ id, label: names[id] }))}
      onChange={(e, list) => {
        remember((list || []).filter(optionName));
        onChange((list || []).map((o) => o.id ?? o.value));
      }}
    />
  );
}

const USER_ID_ALLOWLIST_CONFIGS = {
  "po_inward.import.allowed_approver_user_ids": {
    label: "Allowed Approvers",
    helperText: "Search by name or email. Saved as user ID JSON for fast approval checks.",
    valueTypeHelper: "Locked to JSON for Import PO approver user IDs",
  },
  "order.cancel.allowed_user_ids": {
    label: "Allowed Users",
    helperText: "Search by name or email. Saved as user ID JSON for order cancel access checks.",
    valueTypeHelper: "Locked to JSON for order cancel allowed user IDs",
  },
  "pending_order.kyc.allowed_user_ids": {
    label: "KYC Allowed Users",
    helperText:
      "Search by name or email. Empty = all users with pending-order access can perform L/T KYC. Non-empty = only selected users can save/pass/fail KYC (view still open to module users).",
    valueTypeHelper: "Locked to JSON for pending-order KYC allowed user IDs",
  },
  "b2b_sales_order.pnl_allowed_user_ids": {
    label: "B2B Order PNL Allowed Users",
    helperText:
      "Search by name or email. Empty = nobody can view Actual / Avg P&L on B2B Sales Orders. Listed users also need B2B Sales Orders read access. Missing or inactive config denies everyone.",
    valueTypeHelper: "Locked to JSON for B2B Sales Order PNL allowed user IDs",
  },
};

const getUserIdAllowlistMeta = (configKey) =>
  USER_ID_ALLOWLIST_CONFIGS[String(configKey || "").trim()] || null;

const userOptionLabel = (opt) => {
  if (!opt) return "";
  if (opt.label) return opt.label;
  const name = opt.name || opt.username || (opt.id != null ? `User ${opt.id}` : "");
  if (opt.email) return `${name} (${opt.email})`;
  return name || (opt.id != null ? String(opt.id) : "");
};

const parseUserIdArray = (raw) => {
  if (raw == null || raw === "") return [];
  let parsed = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
};

export default function MasterForm({ 
  fields = [], 
  defaultValues = null, 
  onSubmit, 
  loading, 
  serverError = null, 
  onClearServerError = () => {},
  masterName = "Master",
  modelName = null,
  onCancel = null,
  viewMode = false, // If true, all inputs are disabled
  requiredFields = [], // Array of field names that are required
  termsTypeOptions = null, // Terms & Conditions master only: choices for "type"
}) {
  // Initialize form data based on fields
  const getInitialFormData = () => {
    const base = {};
    fields.forEach((field) => {
      if (field.name === 'id' || field.name === 'created_at' || field.name === 'updated_at' || field.name === 'deleted_at') {
        return; // Skip internal fields
      }
      
      if (field.isMultiSelect) {
        base[field.name] = [];
      } else if (field.type === 'BOOLEAN') {
        base[field.name] = field.defaultValue !== undefined ? field.defaultValue : false;
      } else if (field.type === 'INTEGER' || field.type === 'DECIMAL' || field.type === 'FLOAT') {
        base[field.name] = field.defaultValue !== undefined ? field.defaultValue : '';
      } else {
        base[field.name] = field.defaultValue !== undefined ? field.defaultValue : '';
      }
    });
    return base;
  };

  const [formData, setFormData] = useState({ ...getInitialFormData(), ...(defaultValues || {}) });
  const [errors, setErrors] = useState({}); // Track validation errors
  const [selectedFile, setSelectedFile] = useState(null); // Store selected file for upload
  const [removingFile, setRemovingFile] = useState(false);
  const [approverUserOptions, setApproverUserOptions] = useState([]);
  const [approverUsersLoading, setApproverUsersLoading] = useState(false);

  const getOptionLabel = (opt) => opt?.label ?? opt?.name ?? opt?.username ?? (opt?.id != null ? String(opt.id) : '');

  const allowlistMeta = modelName === "platform_config.model"
    ? getUserIdAllowlistMeta(formData.config_key)
    : null;
  const isUserIdAllowlistConfig = !!allowlistMeta;
  const entryStageConfig =
    modelName === "platform_config.model" ? getEntryStageConfig(formData.config_key) : null;

  const hydrateApproverUsers = useCallback(async (rawValue) => {
    const ids = parseUserIdArray(rawValue);
    if (ids.length === 0) {
      setApproverUserOptions([]);
      return;
    }
    setApproverUsersLoading(true);
    try {
      const opts = await Promise.all(ids.map((id) => getReferenceOptionById("user.model", id)));
      const byId = new Map();
      opts.filter(Boolean).forEach((o) => {
        const id = o?.id ?? o?.value;
        if (id != null) byId.set(Number(id), o);
      });
      setApproverUserOptions(
        ids.map((id) => byId.get(id) || { id, value: id, label: String(id), name: String(id) })
      );
    } catch (err) {
      console.error("Failed to resolve allowlist users:", err);
      setApproverUserOptions(ids.map((id) => ({ id, value: id, label: String(id), name: String(id) })));
    } finally {
      setApproverUsersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (defaultValues && (defaultValues.id || Object.keys(defaultValues).length)) {
      const next = { ...getInitialFormData(), ...defaultValues };
      const nextAllowlistMeta =
        modelName === "platform_config.model"
          ? getUserIdAllowlistMeta(next.config_key)
          : null;
      if (nextAllowlistMeta) {
        next.value_type = "json";
        if (next.config_value == null || next.config_value === "") {
          next.config_value = "[]";
        } else if (typeof next.config_value !== "string") {
          next.config_value = JSON.stringify(next.config_value);
        }
      }
      setFormData(next);
      setSelectedFile(null);
      if (nextAllowlistMeta) {
        hydrateApproverUsers(next.config_value);
      } else {
        setApproverUserOptions([]);
      }
    }
  }, [defaultValues?.id, modelName, hydrateApproverUsers]);

  useEffect(() => {
    if (!isUserIdAllowlistConfig) return;
    setFormData((prev) => {
      if (String(prev.value_type || "").toLowerCase() === "json") return prev;
      return { ...prev, value_type: "json" };
    });
  }, [isUserIdAllowlistConfig]);

  const handleApproverUsersChange = (_e, newValue) => {
    if (serverError) onClearServerError();
    if (errors.config_value) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.config_value;
        return next;
      });
    }
    const selected = Array.isArray(newValue) ? newValue : [];
    const ids = selected
      .map((o) => Number(o?.id ?? o?.value ?? o))
      .filter((n) => Number.isInteger(n) && n > 0);
    setApproverUserOptions(selected);
    setFormData((s) => ({
      ...s,
      config_value: JSON.stringify(ids),
      value_type: "json",
    }));
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (serverError) onClearServerError();
    
    // Clear error for this field when user starts typing
    if (errors[name]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      });
    }
    
    if (type === 'checkbox') {
      setFormData((s) => ({ ...s, [name]: checked }));
    } else {
      // Check if this is a reference field (foreign key) that should be a number
      const field = fields.find(f => f.name === name);
      if (field && field.isMultiSelect) {
        // Expect value as array of string IDs → convert to numbers
        const valuesArray = Array.isArray(value) ? value : [];
        const numValues = valuesArray.map(v => Number(v)).filter(v => !isNaN(v));
        setFormData((s) => ({ ...s, [name]: numValues }));
      } else if (field && field.reference && (field.type === 'INTEGER' || field.type === 'DECIMAL' || field.type === 'FLOAT')) {
        // Convert to number for foreign key fields
        const numValue = value === '' ? null : Number(value);
        // Changing a parent clears the cascading children that are filtered by it (e.g. State → District → Taluka).
        const clearDependents = (s, parent, out = {}) => {
          fields.forEach((f) => {
            if (f.reference?.filterBy?.includes(parent) && s[f.name] != null && s[f.name] !== '' && !(f.name in out)) {
              out[f.name] = null;
              clearDependents(s, f.name, out);
            }
          });
          return out;
        };
        setFormData((s) => {
          const next = isNaN(numValue) ? value : numValue;
          const cleared = String(s[name] ?? '') !== String(next ?? '') ? clearDependents(s, name) : {};
          return { ...s, ...cleared, [name]: next };
        });
      } else if (name === "config_key") {
        const nextKey = value;
        const becomesAllowlist =
          modelName === "platform_config.model" && !!getUserIdAllowlistMeta(nextKey);
        setFormData((s) => ({
          ...s,
          config_key: nextKey,
          ...(becomesAllowlist
            ? {
                value_type: "json",
                config_value:
                  parseUserIdArray(s.config_value).length > 0
                    ? typeof s.config_value === "string"
                      ? s.config_value
                      : JSON.stringify(parseUserIdArray(s.config_value))
                    : "[]",
              }
            : {}),
        }));
        if (becomesAllowlist) {
          hydrateApproverUsers(
            parseUserIdArray(formData.config_value).length > 0 ? formData.config_value : "[]"
          );
        } else {
          setApproverUserOptions([]);
        }
      } else {
        setFormData((s) => ({ ...s, [name]: value }));
      }
    }
  };

  const handleFileChange = (e, fieldName) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedFile(file);
      // Set field value in formData for validation
      setFormData((prev) => ({ ...prev, [fieldName]: file.name }));
      // Clear error for this field when file is selected
      if (errors[fieldName]) {
        setErrors((prev) => {
          const newErrors = { ...prev };
          delete newErrors[fieldName];
          return newErrors;
        });
      }
    }
  };

  const handleRemoveFile = async (fieldName) => {
    if (viewMode) return;
    const recordId = defaultValues?.id;
    if (!recordId || !modelName) {
      // New record: just clear local selection/value
      setSelectedFile(null);
      setFormData((prev) => ({ ...prev, [fieldName]: '' }));
      toastSuccess('File cleared');
      return;
    }
    try {
      setRemovingFile(true);
      const res = await removeMasterFile(modelName, recordId, fieldName);
      const updated = res?.result || res?.data || res;
      // Clear local state
      setSelectedFile(null);
      setFormData((prev) => ({ ...prev, [fieldName]: updated?.[fieldName] ?? '' }));
      toastSuccess('File removed');
    } catch (e) {
      toastError(e?.response?.data?.message || 'Failed to remove file');
    } finally {
      setRemovingFile(false);
    }
  };

  const handleViewFile = async (fieldName) => {
    const recordId = defaultValues?.id;
    if (!recordId || !modelName) return;
    try {
      const url = await getFileUrl(modelName, recordId);
      if (url) window.open(url, '_blank');
    } catch (e) {
      toastError(e?.response?.data?.message || 'Failed to get file URL');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (viewMode) return; // Don't submit in view mode
    
    // Validate required fields
    const validationErrors = {};
    requiredFields.forEach((fieldName) => {
      const field = fields.find(f => f.name === fieldName);
      // Locked identity keys are omitted from update payload; skip re-validation on edit
      if (defaultValues?.id && field?.immutableOnEdit === true) return;
      const value = formData[fieldName];
      // Special handling for file upload fields - check if file is selected
      if (field && field.isFileUpload) {
        if (!selectedFile && (!value || value === '')) {
          validationErrors[fieldName] = 'This field is required';
        }
      } else if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) {
        validationErrors[fieldName] = 'This field is required';
      }
    });
    
    // If there are validation errors, set them and return
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    // Type validation for platform config values
    if (
      Object.prototype.hasOwnProperty.call(formData, "value_type") &&
      Object.prototype.hasOwnProperty.call(formData, "config_value")
    ) {
      const selectedType = String(formData.value_type || "").trim().toLowerCase();
      const rawValue = formData.config_value;
      const valueStr = rawValue == null ? "" : String(rawValue).trim();

      if (selectedType === "number") {
        const num = Number(valueStr);
        if (!valueStr || !Number.isFinite(num)) {
          setErrors({ config_value: "Config Value must be a valid number" });
          return;
        }
      } else if (selectedType === "boolean") {
        const normalized = valueStr.toLowerCase();
        const allowed = ["true", "false", "1", "0", "yes", "no"];
        if (!allowed.includes(normalized)) {
          setErrors({ config_value: "Config Value must be true/false (or 1/0, yes/no)" });
          return;
        }
      } else if (selectedType === "json") {
        try {
          const parsed = JSON.parse(valueStr);
          if (isUserIdAllowlistConfig) {
            if (!Array.isArray(parsed)) {
              setErrors({ config_value: "Select one or more users (value must be a JSON array of user IDs)" });
              return;
            }
            const invalid = parsed.some((v) => !Number.isInteger(Number(v)) || Number(v) <= 0);
            if (invalid) {
              setErrors({ config_value: "User list must contain valid user IDs" });
              return;
            }
          }
        } catch (_) {
          setErrors({ config_value: "Config Value must be valid JSON" });
          return;
        }
      }
    }
    
    // Clear errors if validation passes
    setErrors({});
    
    // Clean up form data - convert empty strings to null for reference fields and remove empty strings for non-required fields
    const cleanedData = { ...formData };
    Object.keys(cleanedData).forEach((key) => {
      const field = fields.find(f => f.name === key);
      
      // For reference fields (foreign keys), convert empty string to null
      if (field && field.reference && (field.type === 'INTEGER' || field.type === 'DECIMAL' || field.type === 'FLOAT')) {
        if (cleanedData[key] === '' || cleanedData[key] === null || cleanedData[key] === undefined) {
          cleanedData[key] = null;
        }
      } else if (
        field &&
        !field.reference &&
        ['INTEGER', 'BIGINT', 'DECIMAL', 'FLOAT'].includes(String(field.type || '').toUpperCase()) &&
        (cleanedData[key] === '' || cleanedData[key] === null) &&
        field.allowNull === false
      ) {
        cleanedData[key] =
          field.defaultValue !== undefined && field.defaultValue !== null ? field.defaultValue : 0;
      } else if (cleanedData[key] === '' && !requiredFields.includes(key)) {
        // For non-required fields, remove empty strings if nullable
        if (field && field.allowNull) {
          delete cleanedData[key];
        }
      }
    });

    // ERP: omit immutable unique-key fields on update (create still sends them)
    if (defaultValues?.id) {
      fields.forEach((field) => {
        if (field.immutableOnEdit === true) {
          delete cleanedData[field.name];
        }
      });
    }
    
    // Pass file separately if it exists
    fields.forEach((f) => {
      if (f.readOnly) delete cleanedData[f.name]; // server-managed (government code, source)
    });
    onSubmit(cleanedData, selectedFile);
  };

  const renderField = (field) => {
    const fieldName = field.name;
    const fieldValue = formData[fieldName] ?? '';
    
    // Format label: remove _id suffix for reference fields and convert to Title Case
    let fieldLabel = fieldName;
    if (field.reference && fieldLabel.endsWith('_id')) {
      fieldLabel = fieldLabel.replace(/_id$/, ''); // Remove _id suffix
    }
    // Convert snake_case to Title Case
    fieldLabel = fieldLabel
      .split('_')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');
    
    // Check if field is required from requiredFields array
    const isRequired = requiredFields.includes(fieldName);
    const hasError = errors[fieldName];
    
    // Use fieldLabel without asterisk (Material-UI will add it automatically with required prop)
    const displayLabel = field.label ?? MASTER_FIELD_LABEL_OVERRIDES[fieldName] ?? fieldLabel;

    // Skip internal fields
    if (['id', 'created_at', 'updated_at', 'deleted_at'].includes(fieldName)) {
      return null;
    }

    // Unique-key identity fields are locked on edit (create remains editable)
    const isEditingRecord = Boolean(defaultValues?.id);
    const isUniqueKeyLocked = isEditingRecord && field.immutableOnEdit === true;
    // Server-managed fields (e.g. government code, source): hidden on create, shown read-only on edit.
    if (field.readOnly && !isEditingRecord && !viewMode) return null;
    const fieldDisabled = viewMode || isUniqueKeyLocked || field.readOnly === true;
    const autocompleteHelper = hasError
      ? errors[fieldName]
      : isUniqueKeyLocked
        ? IDENTITY_KEY_HINT
        : null;

    // Platform Config: user-ID allowlist — pick users by name/email, store ID JSON
    if (isUserIdAllowlistConfig && fieldName === "config_value") {
      return (
        <AutocompleteField
          key={fieldName}
          name={fieldName}
          label={allowlistMeta.label}
          multiple
          asyncLoadOptions={(q) =>
            getReferenceOptionsSearch("user.model", { q, limit: 20, status: "active" })
          }
          referenceModel="user.model"
          getOptionLabel={userOptionLabel}
          value={approverUserOptions}
          onChange={handleApproverUsersChange}
          disabled={viewMode || approverUsersLoading}
          required={isRequired && !viewMode}
          error={hasError}
          helperText={
            hasError
              ? errors[fieldName]
              : allowlistMeta.helperText
          }
          placeholder="Type name or email..."
          loading={approverUsersLoading}
        />
      );
    }

    // Platform Config: order stage at which a commission entry goes into Unsettled
    if (entryStageConfig && fieldName === "config_value") {
      return (
        <AutocompleteField
          key={fieldName}
          name={fieldName}
          label={`${entryStageConfig.label}: order stage`}
          options={entryStageConfig.options}
          getOptionLabel={(o) => o?.label ?? ""}
          value={entryStageConfig.options.find((o) => o.value === fieldValue) || null}
          onChange={(e, newValue) =>
            handleChange({ target: { name: fieldName, value: newValue?.value ?? "" } })
          }
          disabled={viewMode}
          required={isRequired && !viewMode}
          error={hasError}
          helperText={
            hasError
              ? errors[fieldName]
              : "The commission goes into Unsettled when an order completes this stage."
          }
          placeholder="Select stage..."
        />
      );
    }
    if (entryStageConfig && fieldName === "value_type") return null;

    if (modelName === "termsAndConditions.model" && fieldName === "type") {
      const typeOptions = termsTypeOptions || buildTermsTypeOptions([fieldValue]);
      return withIdentityLockHint(
        fieldName,
        isUniqueKeyLocked,
        hasError,
        <AutocompleteField
          key={fieldName}
          name={fieldName}
          label={displayLabel}
          options={typeOptions}
          getOptionLabel={(o) => o?.label ?? o?.value ?? ""}
          value={typeOptions.find((o) => o.value === fieldValue) || null}
          onChange={(e, newValue) => {
            const nextType = newValue?.value ?? "";
            handleChange({ target: { name: fieldName, value: nextType } });
            if (isMultiRowTermsType(nextType)) {
              handleChange({ target: { name: "is_default", type: "checkbox", checked: false } });
            }
          }}
          disabled={fieldDisabled}
          required={isRequired && !viewMode && !isUniqueKeyLocked}
          error={hasError}
          helperText={autocompleteHelper}
          placeholder="Select type..."
        />
      );
    }

    if (
      modelName === "termsAndConditions.model" &&
      fieldName === "is_default" &&
      isMultiRowTermsType(formData.type)
    ) {
      return null;
    }

    if (isUserIdAllowlistConfig && fieldName === "value_type") {
      const jsonOpt = PLATFORM_CONFIG_VALUE_TYPE_OPTIONS.find((o) => o.value === "json");
      return (
        <AutocompleteField
          key={fieldName}
          name={fieldName}
          label={displayLabel}
          options={PLATFORM_CONFIG_VALUE_TYPE_OPTIONS}
          getOptionLabel={(o) => o?.label ?? o?.value ?? ""}
          value={jsonOpt}
          onChange={() => {}}
          disabled
          required={isRequired && !viewMode}
          error={hasError}
          helperText={allowlistMeta.valueTypeHelper}
          placeholder="JSON"
        />
      );
    }

    // Render based on field type
    // Multiselect (custom) – async search
    if (field.isMultiSelect && field.reference) {
      const model = field.reference.model;
      // "All items" needs no item types.
      if (modelName === "project_option.model" && formData.item_rule === "all") return null;
      const arr = Array.isArray(fieldValue) ? fieldValue : [];
      return (
        <MultiReferenceField
          key={fieldName}
          name={fieldName}
          label={displayLabel}
          model={model}
          ids={arr.map((v) => v?.id ?? v?.value ?? v)}
          onChange={(ids) => handleChange({ target: { name: fieldName, value: ids } })}
          disabled={fieldDisabled}
          required={isRequired && !viewMode && !isUniqueKeyLocked}
          error={hasError}
          helperText={autocompleteHelper}
          placeholder="Type to search..."
        />
      );
    }

    switch (field.type) {
      case 'BOOLEAN':
        if (fieldName === "require_pdc_validation") {
          return (
            <AutocompleteField
              key={fieldName}
              name={fieldName}
              label={displayLabel}
              options={YES_NO_OPTIONS}
              getOptionLabel={(o) => o?.label ?? ""}
              value={YES_NO_OPTIONS.find((o) => o.value === Boolean(fieldValue)) || YES_NO_OPTIONS[1]}
              onChange={(e, newValue) => handleChange({ target: { name: fieldName, value: Boolean(newValue?.value) } })}
              disabled={fieldDisabled}
              required={isRequired && !viewMode && !isUniqueKeyLocked}
              error={hasError}
              helperText={autocompleteHelper}
              placeholder="Select..."
            />
          );
        }
        return withIdentityLockHint(
          fieldName,
          isUniqueKeyLocked,
          hasError,
          <Checkbox
            key={fieldName}
            name={fieldName}
            label={displayLabel}
            checked={fieldValue === true || fieldValue === 'true' || fieldValue === 1}
            onChange={handleChange}
            disabled={fieldDisabled}
          />
        );

      case 'INTEGER':
      case 'DECIMAL':
      case 'FLOAT':
        // Check if this is a reference field (foreign key) – async search
        if (field.reference) {
          const model = field.reference.model;
          // Cascading reference (e.g. Taluka filtered by the District picked above).
          const parentFilters = {};
          (field.reference.filterBy || []).forEach((p) => {
            if (formData[p] !== null && formData[p] !== undefined && formData[p] !== '') parentFilters[p] = formData[p];
          });
          const parentKey = Object.values(parentFilters).join('-');
          // Strict hierarchy: stays disabled until every parent above it is picked.
          const missingParent = (field.reference.filterBy || []).find((p) => parentFilters[p] === undefined);
          const missingLabel = missingParent
            ? (fields.find((f) => f.name === missingParent)?.label ?? missingParent.replace(/_id$/, '').replace(/^./, (c) => c.toUpperCase()))
            : null;
          return (
            <AutocompleteField
              key={`${fieldName}-${parentKey}`}
              name={fieldName}
              label={displayLabel}
              asyncLoadOptions={(q) => getReferenceOptionsSearch(model, { q, limit: 20, ...parentFilters })}
              referenceModel={model}
              getOptionLabel={getOptionLabel}
              value={fieldValue !== null && fieldValue !== undefined && fieldValue !== '' ? { id: fieldValue } : null}
              onChange={(e, newValue) => handleChange({ target: { name: fieldName, value: newValue?.id ?? newValue?.value ?? '' } })}
              disabled={fieldDisabled || Boolean(missingParent)}
              required={isRequired && !viewMode && !isUniqueKeyLocked}
              error={hasError}
              helperText={autocompleteHelper}
              placeholder={missingParent ? `Select ${missingLabel} first` : "Type to search..."}
            />
          );
        }

        return withIdentityLockHint(
          fieldName,
          isUniqueKeyLocked,
          hasError,
          <Input
            key={fieldName}
            name={fieldName}
            label={displayLabel}
            type="number"
            value={fieldValue}
            onChange={handleChange}
            required={isRequired && !viewMode && !isUniqueKeyLocked}
            disabled={fieldDisabled}
            error={hasError}
            helperText={hasError ? errors[fieldName] : ''}
          />
        );

      case 'DATE':
      case 'DATEONLY':
        return withIdentityLockHint(
          fieldName,
          isUniqueKeyLocked,
          hasError,
          <DateField
            key={fieldName}
            name={fieldName}
            label={displayLabel}
            value={fieldValue ? (fieldValue instanceof Date ? fieldValue.toISOString().split('T')[0] : fieldValue.split('T')[0]) : ''}
            onChange={handleChange}
            required={isRequired && !viewMode && !isUniqueKeyLocked}
            disabled={fieldDisabled}
            error={hasError}
            helperText={hasError ? errors[fieldName] : ''}
          />
        );

      case 'TEXT':
        return withIdentityLockHint(
          fieldName,
          isUniqueKeyLocked,
          hasError,
          <Input
            key={fieldName}
            name={fieldName}
            label={displayLabel}
            multiline
            rows={4}
            value={fieldValue}
            onChange={handleChange}
            required={isRequired && !viewMode && !isUniqueKeyLocked}
            disabled={fieldDisabled}
            error={hasError}
            helperText={hasError ? errors[fieldName] : ''}
          />
        );

      case 'STRING':
      default:
        // Check if it's a file upload field (configured in masters.json)
        if (field.isFileUpload) {
          const canActOnExisting = Boolean(defaultValues?.id && modelName);
          const hasExistingFile = Boolean(fieldValue);
          return withIdentityLockHint(
            fieldName,
            isUniqueKeyLocked,
            hasError,
            <div key={fieldName} className="space-y-1.5">
              <label className="block text-sm font-medium">
                {displayLabel}
                {isRequired && !isUniqueKeyLocked && <span className="text-destructive ml-0.5">*</span>}
              </label>
              {!viewMode && !isUniqueKeyLocked ? (
                <>
                  <input
                    accept="*/*"
                    className="hidden"
                    id={`file-upload-${fieldName}`}
                    type="file"
                    onChange={(e) => handleFileChange(e, fieldName)}
                  />
                  <div className="flex gap-2 items-center flex-wrap">
                    <label htmlFor={`file-upload-${fieldName}`} className="flex-1 min-w-0">
                      <Button type="button" variant="outline" className="w-full" asChild>
                        <span>{selectedFile ? selectedFile.name : (fieldValue || 'Choose File')}</span>
                      </Button>
                    </label>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleViewFile(fieldName)}
                      disabled={!canActOnExisting || !hasExistingFile}
                    >
                      View
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="text-destructive border-destructive/50 hover:bg-destructive/10"
                      onClick={() => handleRemoveFile(fieldName)}
                      disabled={removingFile || (!selectedFile && !hasExistingFile)}
                    >
                      {removingFile ? 'Removing...' : 'Remove'}
                    </Button>
                  </div>
                  {selectedFile && (
                    <p className="text-xs text-muted-foreground">Selected: {selectedFile.name}</p>
                  )}
                  {hasError && (
                    <p className="text-xs text-destructive">{errors[fieldName]}</p>
                  )}
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {fieldValue ? `File: ${fieldValue}` : 'No file uploaded'}
                </p>
              )}
            </div>
          );
        }
        
        // Check if it's a status field or enum-like field
        if (fieldName.toLowerCase().includes('status')) {
          const statusOptions = [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }];
          const val = fieldValue || 'active';
          return (
            <AutocompleteField
              key={fieldName}
              name={fieldName}
              label={displayLabel}
              options={statusOptions}
              getOptionLabel={(o) => o?.label ?? o?.value ?? ''}
              value={statusOptions.find((o) => o.value === val) || { value: val, label: val === 'active' ? 'Active' : 'Inactive' }}
              onChange={(e, newValue) => handleChange({ target: { name: fieldName, value: newValue?.value ?? 'active' } })}
              disabled={fieldDisabled}
              required={isRequired && !viewMode && !isUniqueKeyLocked}
              error={hasError}
              helperText={autocompleteHelper}
              placeholder="Status"
            />
          );
        }

        if (fieldName === "item_rule") {
          return (
            <AutocompleteField
              key={fieldName}
              name={fieldName}
              label={displayLabel}
              options={PROJECT_OPTION_ITEM_RULES}
              getOptionLabel={(o) => o?.label ?? ""}
              value={PROJECT_OPTION_ITEM_RULES.find((o) => o.value === fieldValue) || null}
              onChange={(e, newValue) => handleChange({ target: { name: fieldName, value: newValue?.value ?? "" } })}
              disabled={fieldDisabled}
              required={!viewMode}
              error={hasError}
              helperText={autocompleteHelper}
              placeholder="Select..."
            />
          );
        }

        if (fieldName === "reason_type") {
          const val = String(fieldValue || "").trim();
          return (
            <AutocompleteField
              key={fieldName}
              name={fieldName}
              label={displayLabel}
              options={REASON_TYPE_OPTIONS}
              getOptionLabel={(o) => o?.label ?? o?.value ?? ""}
              value={REASON_TYPE_OPTIONS.find((o) => o.value === val) || (val ? { value: val, label: val } : null)}
              onChange={(e, newValue) =>
                handleChange({ target: { name: fieldName, value: newValue?.value ?? "" } })
              }
              disabled={fieldDisabled}
              required={isRequired && !viewMode && !isUniqueKeyLocked}
              error={hasError}
              helperText={autocompleteHelper}
              placeholder="Select type..."
            />
          );
        }

        if (fieldName === "value_type") {
          const val = String(fieldValue || "").trim().toLowerCase();
          return (
            <AutocompleteField
              key={fieldName}
              name={fieldName}
              label={displayLabel}
              options={PLATFORM_CONFIG_VALUE_TYPE_OPTIONS}
              getOptionLabel={(o) => o?.label ?? o?.value ?? ""}
              value={
                PLATFORM_CONFIG_VALUE_TYPE_OPTIONS.find((o) => o.value === val) ||
                (val ? { value: val, label: val } : null)
              }
              onChange={(e, newValue) =>
                handleChange({ target: { name: fieldName, value: newValue?.value ?? "" } })
              }
              disabled={fieldDisabled}
              required={isRequired && !viewMode && !isUniqueKeyLocked}
              error={hasError}
              helperText={autocompleteHelper}
              placeholder="Select type..."
            />
          );
        }

        if (fieldName === "country") {
          return withIdentityLockHint(
            fieldName,
            isUniqueKeyLocked,
            hasError,
            <CountrySelect
              key={fieldName}
              name={fieldName}
              label={displayLabel}
              value={fieldValue || DEFAULT_COUNTRY}
              onChange={handleChange}
              disabled={fieldDisabled}
              required={isRequired && !viewMode && !isUniqueKeyLocked}
              error={hasError}
              helperText={hasError ? errors[fieldName] : ""}
            />
          );
        }
        
        return withIdentityLockHint(
          fieldName,
          isUniqueKeyLocked,
          hasError,
          <Input
            key={fieldName}
            name={fieldName}
            label={displayLabel}
            value={fieldValue}
            onChange={handleChange}
            required={isRequired && !viewMode && !isUniqueKeyLocked}
            disabled={fieldDisabled}
            error={hasError}
            helperText={hasError ? errors[fieldName] : ''}
          />
        );
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-[200px] text-sm text-muted-foreground">
        Loading...
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} onKeyDown={preventEnterSubmit} className="flex flex-col gap-2 pt-1">
      {serverError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <span>{serverError}</span>
          <button type="button" onClick={onClearServerError} className="shrink-0 hover:opacity-80" aria-label="Dismiss">
            ×
          </button>
        </div>
      ) : null}

      <div className="grid gap-2">
        {fields.map((field, index) => {
          const renderedField = renderField(field);
          if (!renderedField) return null;

          const isFirstVisible = fields
            .slice(0, index)
            .every(f => ['id', 'created_at', 'updated_at', 'deleted_at'].includes(f.name));

          return (
            <div
              key={field.name || `field-${index}`}
              className={cn(isFirstVisible && "mt-0.5")}
            >
              {renderedField}
            </div>
          );
        })}
      </div>

      <div className="flex gap-2 mt-2 flex-wrap">
        {onCancel ? (
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            {viewMode ? 'Close' : 'Cancel'}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/masters">Back</Link>
          </Button>
        )}
        {!viewMode && (
          <Button type="submit" size="sm" disabled={loading}>
            {loading ? 'Saving...' : (defaultValues?.id ? 'Update' : 'Create')}
          </Button>
        )}
      </div>
    </form>
  );
}

