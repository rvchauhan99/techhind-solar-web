"use client";

import { useState, useEffect, useRef } from "react";
import {
  Box,
  Grid,
  Button,
  Typography,
  FormControlLabel,
  Checkbox,
  Divider,
  Alert,
} from "@mui/material";
import mastersService, { getDefaultState } from "@/services/mastersService";
import { getReferenceOptionsSearch } from "@/services/mastersService";
import projectPriceService from "@/services/projectPriceService";
import Input from "@/components/common/Input";
import AutocompleteField from "@/components/common/AutocompleteField";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import { COMPACT_FORM_SPACING, COMPACT_SECTION_HEADER_STYLE } from "@/utils/formConstants";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";
import { useBasePriceEnabled } from "@/hooks/useBasePriceEnabled";
import {
  syncTotalFromCapacityAndRate,
  syncRateFromCapacityAndTotal,
  roundToRupee,
  roundToPaise,
  roundToMilliKw,
  toWholeRupeeOrEmpty,
} from "@/app/quotation/components/quotation/quotationCalculations";
import ProjectPriceOptions, {
  toOptionRows,
  toOptionsPayload,
  validateOptionRows,
  withCapacity,
} from "./ProjectPriceOptions";

export default function ProjectPriceForm({
  defaultValues = {},
  projectOptions = [],
  onSubmit,
  loading,
  serverError = null,
  onClearServerError = () => { },
  onCancel = null,
}) {
  const { enabled: basePriceEnabled } = useBasePriceEnabled();
  // Base price defaults to (mirrors) the project price until the user edits the base fields.
  const baseTouchedRef = useRef(false);
  const mirrorBase = (patch) =>
    basePriceEnabled && !baseTouchedRef.current
      ? {
        ...patch,
        ...(patch.price_per_kwa !== undefined ? { base_price_per_kw: patch.price_per_kwa } : {}),
        ...(patch.total_project_value !== undefined ? { base_total_value: patch.total_project_value } : {}),
      }
      : patch;
  const [formData, setFormData] = useState({
    state_id: "",
    project_for_id: "",
    order_type_id: "",
    bill_of_material_id: "",
    project_capacity: "",
    price_per_kwa: "",
    total_project_value: "",
    base_price_per_kw: "",
    base_total_value: "",
    state_subsidy: "",
    structure_amount: "",
    netmeter_amount: "",
    subsidy_amount: "",
    system_warranty: "",
    is_locked: false,
  });

  const [priceOptions, setPriceOptions] = useState([]);
  const [optionErrors, setOptionErrors] = useState({});
  const [errors, setErrors] = useState({});
  const [options, setOptions] = useState({
    billOfMaterials: [],
  });
  const [loadingOptions, setLoadingOptions] = useState(false);

  useEffect(() => {
    const fetchbillOfMaterials = async () => {
      setLoadingOptions(true)
      try {
        const billOfMaterialsOpt = await projectPriceService.getAllBom();
        console.log(billOfMaterialsOpt.result)
        setOptions((prev) => ({
          ...prev,
          billOfMaterials: billOfMaterialsOpt.result || [],
        }));
      } catch (error) {
        console.error("Error fetching rating options:", error);
        setOptions((prev) => ({ ...prev, billOfMaterials: [] }));
      } finally {
        setLoadingOptions(false)
      }
    };
    fetchbillOfMaterials();
  }, []);

  useEffect(() => {
    if (defaultValues && Object.keys(defaultValues).length > 0) {
      setFormData({
        state_id: defaultValues.state_id ?? "",
        project_for_id: defaultValues.project_for_id ?? "",
        order_type_id: defaultValues.order_type_id ?? "",
        bill_of_material_id: defaultValues.bill_of_material_id ?? "",
        project_capacity: defaultValues.project_capacity ?? "",
        price_per_kwa:
          defaultValues.price_per_kwa != null && defaultValues.price_per_kwa !== ""
            ? roundToPaise(defaultValues.price_per_kwa)
            : "",
        total_project_value: toWholeRupeeOrEmpty(defaultValues.total_project_value),
        ...(() => {
          const hasBase = defaultValues.base_total_value != null && defaultValues.base_total_value !== "";
          const projRate =
            defaultValues.price_per_kwa != null && defaultValues.price_per_kwa !== ""
              ? roundToPaise(defaultValues.price_per_kwa)
              : "";
          const projTotal = toWholeRupeeOrEmpty(defaultValues.total_project_value);
          if (!hasBase) {
            baseTouchedRef.current = false;
            return { base_price_per_kw: projRate, base_total_value: projTotal };
          }
          const baseTotal = toWholeRupeeOrEmpty(defaultValues.base_total_value);
          baseTouchedRef.current = Number(baseTotal) !== Number(projTotal);
          return {
            base_price_per_kw:
              defaultValues.base_price_per_kw != null && defaultValues.base_price_per_kw !== ""
                ? roundToPaise(defaultValues.base_price_per_kw)
                : "",
            base_total_value: baseTotal,
          };
        })(),
        state_subsidy: toWholeRupeeOrEmpty(defaultValues.state_subsidy),
        structure_amount: defaultValues.structure_amount ?? "",
        netmeter_amount: defaultValues.netmeter_amount ?? "",
        subsidy_amount: toWholeRupeeOrEmpty(defaultValues.subsidy_amount),
        system_warranty: defaultValues.system_warranty ?? "",
        is_locked:
          defaultValues.is_locked !== undefined ? defaultValues.is_locked : false,
      });
      setPriceOptions(toOptionRows(defaultValues.price_options));
    }
  }, [defaultValues]);

  // Auto-populate default state for new project prices
  useEffect(() => {
    const loadDefaultState = async () => {
      // Only auto-populate if no defaultValues (new project price) and state_id is not set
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

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
    if (name === "project_capacity") setPriceOptions((rows) => withCapacity(rows, value));
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
    if (serverError) {
      onClearServerError();
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const validationErrors = {};
    if (!formData.state_id) validationErrors.state_id = "State is required";
    if (!formData.project_for_id)
      validationErrors.project_for_id = "Project For is required";
    if (!formData.order_type_id)
      validationErrors.order_type_id = "Order Type is required";
    if (!formData.bill_of_material_id)
      validationErrors.bill_of_material_id = "Bill Of Material is required";
    if (!formData.project_capacity)
      validationErrors.project_capacity = "Project Capacity is required";
    if (!formData.total_project_value)
      validationErrors.total_project_value = "Total Project Value is required";
    if (!formData.price_per_kwa)
      validationErrors.price_per_kwa = "Price per KWA is required";

    if (
      formData.project_capacity &&
      Number(formData.project_capacity) <= 0
    ) {
      validationErrors.project_capacity =
        "Project Capacity must be greater than 0";
    }
    if (
      formData.total_project_value &&
      Number(formData.total_project_value) <= 0
    ) {
      validationErrors.total_project_value =
        "Total Project Value must be greater than 0";
    }
    if (
      formData.price_per_kwa &&
      Number(formData.price_per_kwa) <= 0
    ) {
      validationErrors.price_per_kwa =
        "Price per KWA must be greater than 0";
    }
    if (basePriceEnabled) {
      ["base_price_per_kw", "base_total_value"].forEach((field) => {
        if (formData[field] !== "" && formData[field] !== null && Number(formData[field]) <= 0) {
          validationErrors[field] = "Base price must be greater than 0";
        }
      });
    }
    [
      "state_subsidy",
      "structure_amount",
      "netmeter_amount",
      "subsidy_amount",
    ].forEach((field) => {
      if (
        formData[field] !== "" &&
        formData[field] !== null &&
        Number(formData[field]) < 0
      ) {
        validationErrors[field] = "Value cannot be negative";
      }
    });

    const nextOptionErrors = validateOptionRows(priceOptions);
    setOptionErrors(nextOptionErrors);
    if (Object.keys(validationErrors).length > 0 || Object.keys(nextOptionErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});

    const toNumber = (v) =>
      v === "" || v === null || v === undefined ? null : Number(v);

    const payload = {
      state_id: Number(formData.state_id),
      project_for_id: Number(formData.project_for_id),
      order_type_id: Number(formData.order_type_id),
      bill_of_material_id: formData.bill_of_material_id
        ? Number(formData.bill_of_material_id)
        : null,
      project_capacity: Number(formData.project_capacity),
      total_project_value: Number(formData.total_project_value),
      price_per_kwa: Number(formData.price_per_kwa),
      state_subsidy: toNumber(formData.state_subsidy),
      structure_amount: toNumber(formData.structure_amount),
      netmeter_amount: toNumber(formData.netmeter_amount),
      subsidy_amount: toNumber(formData.subsidy_amount),
      system_warranty: formData.system_warranty || null,
      is_locked: !!formData.is_locked,
      ...(basePriceEnabled
        ? {
          base_price_per_kw: toNumber(formData.base_price_per_kw),
          base_total_value: toNumber(formData.base_total_value),
        }
        : {}),
      ...(priceOptions.length || defaultValues.price_options?.length
        ? { price_options: toOptionsPayload(priceOptions, basePriceEnabled) }
        : {}),
    };

    onSubmit(payload);
  };

  const handleBomChange = function (dataValue) {
    let singleBom = options.billOfMaterials.find((d) => d.id == dataValue);
    if (singleBom.bom_detail.length > 0) {
      singleBom.bom_detail.forEach(function (dd) {
        if (dd?.product?.product_type?.name?.toLowerCase() == 'panel') {
          let bomQty = (isNaN(dd.quantity) || !dd.quantity) ? 1 : parseFloat(dd.quantity)
          setPriceOptions((rows) =>
            withCapacity(rows, roundToMilliKw((parseFloat(dd?.product?.capacity ?? 0) * bomQty) / 1000))
          );
          setFormData((prev) => {
            const project_capacity = roundToMilliKw(
              (parseFloat(dd?.product?.capacity ?? 0) * bomQty) / 1000
            );
            const patch = { ...prev, project_capacity };
            const syncedTotal = syncTotalFromCapacityAndRate({
              project_capacity,
              price_per_kw: prev.price_per_kwa,
            });
            if (syncedTotal != null) patch.total_project_value = syncedTotal;
            if (basePriceEnabled && !baseTouchedRef.current) {
              if (syncedTotal != null) patch.base_total_value = syncedTotal;
              return patch;
            }
            const syncedBaseTotal = syncTotalFromCapacityAndRate({
              project_capacity,
              price_per_kw: prev.base_price_per_kw,
            });
            if (syncedBaseTotal != null) patch.base_total_value = syncedBaseTotal;
            return patch;
          });
        }
      })
    }
  }

  return (
    <FormContainer>
      <Box component="form" id="project-price-form" onSubmit={handleSubmit} onKeyDown={preventEnterSubmit} noValidate sx={{ mt: 1 }}>
        {serverError && (
          <Box mb={1}>
            <Alert severity="error">{serverError}</Alert>
          </Box>
        )}

        <Box sx={COMPACT_SECTION_HEADER_STYLE}>
          <Typography variant="subtitle1" fontWeight={600}>Basic Details</Typography>
        </Box>
        <Grid container spacing={COMPACT_FORM_SPACING}>
          <Grid item size={{ xs: 12, sm: 6, md: 2.4 }}>
            <AutocompleteField
              name="state_id"
              label="State"
              required
              asyncLoadOptions={(q) => getReferenceOptionsSearch("state.model", { q, limit: 20 })}
              referenceModel="state.model"
              getOptionLabel={(o) => o?.name ?? o?.label ?? ""}
              value={formData.state_id ? { id: formData.state_id } : null}
              onChange={(e, newValue) => handleChange({ target: { name: "state_id", value: newValue?.id ?? "" } })}
              placeholder="Type to search..."
              error={!!errors.state_id}
              helperText={errors.state_id}
            />
          </Grid>
          <Grid item size={{ xs: 12, sm: 6, md: 2.4 }}>
            <AutocompleteField
              name="project_for_id"
              label="Project For"
              required
              asyncLoadOptions={(q) => getReferenceOptionsSearch("project_scheme.model", { q, limit: 20 })}
              referenceModel="project_scheme.model"
              getOptionLabel={(o) => o?.name ?? o?.label ?? ""}
              value={formData.project_for_id ? { id: formData.project_for_id } : null}
              onChange={(e, newValue) => handleChange({ target: { name: "project_for_id", value: newValue?.id ?? "" } })}
              placeholder="Type to search..."
              error={!!errors.project_for_id}
              helperText={errors.project_for_id}
            />
          </Grid>
          <Grid item size={{ xs: 12, sm: 6, md: 2.4 }}>
            <AutocompleteField
              name="order_type_id"
              label="Order Type"
              required
              asyncLoadOptions={(q) => getReferenceOptionsSearch("order_type.model", { q, limit: 20 })}
              referenceModel="order_type.model"
              getOptionLabel={(o) => o?.name ?? o?.label ?? ""}
              value={formData.order_type_id ? { id: formData.order_type_id } : null}
              onChange={(e, newValue) => handleChange({ target: { name: "order_type_id", value: newValue?.id ?? "" } })}
              placeholder="Type to search..."
              error={!!errors.order_type_id}
              helperText={errors.order_type_id}
            />
          </Grid>
          <Grid item size={{ xs: 12, sm: 6, md: 2.4 }}>
            <AutocompleteField
              name="bill_of_material_id"
              label="Bill Of Material"
              required
              options={options.billOfMaterials}
              getOptionLabel={(b) => b?.bom_name ?? b?.name ?? ""}
              value={options.billOfMaterials.find((b) => b.id === formData.bill_of_material_id) || (formData.bill_of_material_id ? { id: formData.bill_of_material_id } : null)}
              onChange={(e, newValue) => {
                handleChange({ target: { name: "bill_of_material_id", value: newValue?.id ?? "" } });
                handleBomChange(newValue?.id ?? "");
              }}
              placeholder="None"
              error={!!errors.bill_of_material_id}
              helperText={errors.bill_of_material_id}
              disabled={loadingOptions}
            />
          </Grid>
          <Grid item size={{ xs: 12, sm: 6, md: 2.4 }}>
            <Input
              fullWidth
              size="small"
              type="number"
              label="Project Capacity (kW)"
              name="project_capacity"
              value={formData.project_capacity}
              onChange={handleChange}
              error={!!errors.project_capacity}
              helperText={errors.project_capacity}
              required
              inputProps={{ step: "0.001" }}
            />
          </Grid>
        </Grid>

        <Box sx={COMPACT_SECTION_HEADER_STYLE}>
          <Typography variant="subtitle1" fontWeight={600}>Financial Details</Typography>
        </Box>
        <Grid container spacing={COMPACT_FORM_SPACING}>
          <Grid item xs={12} sm={6} md={4}>
            <Input
              fullWidth
              size="small"
              type="number"
              label="Price per KWA"
              name="price_per_kwa"
              value={formData.price_per_kwa}
              error={!!errors.price_per_kwa}
              helperText={errors.price_per_kwa}
              disabled={Number(formData.project_capacity) <= 0}
              required
              inputProps={{ step: "0.01" }}
              className={Number(formData.project_capacity) <= 0 ? "bg-slate-200" : undefined}
              onChange={(e) => {
                const rate = e.target.value;
                const syncedTotal = syncTotalFromCapacityAndRate({
                  project_capacity: formData.project_capacity,
                  price_per_kw: rate,
                });
                setFormData({
                  ...formData,
                  ...mirrorBase({
                    price_per_kwa: rate === "" ? "" : Number(rate),
                    ...(syncedTotal != null ? { total_project_value: syncedTotal } : {}),
                  }),
                });
              }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <Input
              fullWidth
              size="small"
              type="number"
              label="Total Project Value"
              name="total_project_value"
              value={formData.total_project_value}
              error={!!errors.total_project_value}
              helperText={errors.total_project_value}
              disabled={Number(formData.project_capacity) <= 0}
              required
              inputProps={{ step: "1" }}
              className={Number(formData.project_capacity) <= 0 ? "bg-slate-200" : undefined}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "" || Number.isNaN(Number(raw))) {
                  setFormData({ ...formData, ...mirrorBase({ total_project_value: raw }) });
                  return;
                }
                const roundedTotal = roundToRupee(raw);
                const pricePerKwa = syncRateFromCapacityAndTotal({
                  project_capacity: formData.project_capacity,
                  total_project_value: roundedTotal,
                });
                setFormData({
                  ...formData,
                  ...mirrorBase({
                    total_project_value: roundedTotal,
                    ...(pricePerKwa != null ? { price_per_kwa: pricePerKwa } : {}),
                  }),
                });
              }}
            />
          </Grid>
          {basePriceEnabled && (
            <>
              <Grid item xs={12} sm={6} md={4}>
                <Input
                  fullWidth
                  size="small"
                  type="number"
                  label="Base Price per KW"
                  name="base_price_per_kw"
                  value={formData.base_price_per_kw}
                  error={!!errors.base_price_per_kw}
                  helperText={
                    errors.base_price_per_kw ||
                    (Number(formData.base_price_per_kw) > 0 &&
                    Number(formData.price_per_kwa) > 0 &&
                    Number(formData.base_price_per_kw) > Number(formData.price_per_kwa)
                      ? "Base price is above project price"
                      : "Defaults to project price; lower it to allow margin. Quotations below base need approval")
                  }
                  disabled={Number(formData.project_capacity) <= 0}
                  inputProps={{ step: "0.01" }}
                  className={Number(formData.project_capacity) <= 0 ? "bg-slate-200" : undefined}
                  onChange={(e) => {
                    baseTouchedRef.current = true;
                    const rate = e.target.value;
                    const syncedTotal = syncTotalFromCapacityAndRate({
                      project_capacity: formData.project_capacity,
                      price_per_kw: rate,
                    });
                    setFormData({
                      ...formData,
                      base_price_per_kw: rate === "" ? "" : Number(rate),
                      ...(rate === ""
                        ? { base_total_value: "" }
                        : syncedTotal != null
                          ? { base_total_value: syncedTotal }
                          : {}),
                    });
                  }}
                />
              </Grid>
              <Grid item xs={12} sm={6} md={4}>
                <Input
                  fullWidth
                  size="small"
                  type="number"
                  label="Base Total Value"
                  name="base_total_value"
                  value={formData.base_total_value}
                  error={!!errors.base_total_value}
                  helperText={errors.base_total_value}
                  disabled={Number(formData.project_capacity) <= 0}
                  inputProps={{ step: "1" }}
                  className={Number(formData.project_capacity) <= 0 ? "bg-slate-200" : undefined}
                  onChange={(e) => {
                    baseTouchedRef.current = true;
                    const raw = e.target.value;
                    if (raw === "" || Number.isNaN(Number(raw))) {
                      setFormData({
                        ...formData,
                        base_total_value: raw,
                        ...(raw === "" ? { base_price_per_kw: "" } : {}),
                      });
                      return;
                    }
                    const roundedTotal = roundToRupee(raw);
                    const baseRate = syncRateFromCapacityAndTotal({
                      project_capacity: formData.project_capacity,
                      total_project_value: roundedTotal,
                    });
                    setFormData({
                      ...formData,
                      base_total_value: roundedTotal,
                      ...(baseRate != null ? { base_price_per_kw: baseRate } : {}),
                    });
                  }}
                />
              </Grid>
            </>
          )}
          <Grid item xs={12} sm={6} md={4}>
            <Input
              fullWidth
              size="small"
              type="number"
              label="State Subsidy"
              name="state_subsidy"
              value={formData.state_subsidy}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "" || Number.isNaN(Number(raw))) {
                  setFormData((prev) => ({ ...prev, state_subsidy: raw }));
                  return;
                }
                setFormData((prev) => ({ ...prev, state_subsidy: roundToRupee(raw) }));
              }}
              error={!!errors.state_subsidy}
              helperText={errors.state_subsidy}
              inputProps={{ step: "1" }}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <Input
              fullWidth
              size="small"
              type="number"
              label="Structure Amount"
              name="structure_amount"
              value={formData.structure_amount}
              onChange={handleChange}
              error={!!errors.structure_amount}
              helperText={errors.structure_amount}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <Input
              fullWidth
              size="small"
              type="number"
              label="Netmeter Amount"
              name="netmeter_amount"
              value={formData.netmeter_amount}
              onChange={handleChange}
              error={!!errors.netmeter_amount}
              helperText={errors.netmeter_amount}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4}>
            <Input
              fullWidth
              size="small"
              type="number"
              label="Subsidy Amount"
              name="subsidy_amount"
              value={formData.subsidy_amount}
              onChange={(e) => {
                const raw = e.target.value;
                if (raw === "" || Number.isNaN(Number(raw))) {
                  setFormData((prev) => ({ ...prev, subsidy_amount: raw }));
                  return;
                }
                setFormData((prev) => ({ ...prev, subsidy_amount: roundToRupee(raw) }));
              }}
              error={!!errors.subsidy_amount}
              helperText={errors.subsidy_amount}
              inputProps={{ step: "1" }}
            />
          </Grid>
        </Grid>

        <ProjectPriceOptions
          masterOptions={projectOptions}
          rows={priceOptions}
          onChange={(rows) => {
            setPriceOptions(rows);
            setOptionErrors({});
            if (serverError) onClearServerError();
          }}
          capacity={formData.project_capacity}
          basePriceEnabled={basePriceEnabled}
          errors={optionErrors}
        />

        <Box sx={COMPACT_SECTION_HEADER_STYLE}>
          <Typography variant="subtitle1" fontWeight={600}>Additional Details</Typography>
        </Box>
        <Grid container spacing={COMPACT_FORM_SPACING}>
          <Grid item xs={12} sm={6} md={4}>
            <Input
              fullWidth
              size="small"
              label="System Warranty"
              name="system_warranty"
              value={formData.system_warranty}
              onChange={handleChange}
            />
          </Grid>
          <Grid item xs={12} sm={6} md={4} sx={{ display: "flex", alignItems: "center" }}>
            <FormControlLabel
              control={
                <Checkbox
                  name="is_locked"
                  checked={formData.is_locked}
                  onChange={handleChange}
                />
              }
              label="Is Locked"
            />
          </Grid>
        </Grid>

      </Box>

      <FormActions>
        {onCancel && (
          <Button
            variant="outlined"
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          form="project-price-form"
          variant="contained"
          disabled={loading || loadingOptions}
        >
          {loading ? "Saving..." : "Submit"}
        </Button>
      </FormActions>
    </FormContainer>
  );
}
