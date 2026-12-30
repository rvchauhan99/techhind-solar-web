"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { toast } from "sonner";
import Input from "@/components/common/Input";
import AutocompleteField from "@/components/common/AutocompleteField";
import { getReferenceOptionsForFilter, getReferenceOptionsSearch } from "@/services/mastersService";
import productService from "@/services/productService";
import billOfMaterialService from "@/services/billOfMaterialService";
import { formatProductAutocompleteLabel } from "@/utils/productAutocompleteLabel";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
import Loader from "@/components/common/Loader";
import { Button } from "@/components/ui/button";
import { IconCheck, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";
import { cn } from "@/lib/utils";
import { groupBomByCategory } from "./bomCategories";
import ItemKitPicker from "./ItemKitPicker";
import { findRowLink, toLinks, toLinksPayload } from "./itemKitLinks";

const EMPTY_DETAIL = {
  product_type_id: "",
  product_id: "",
  quantity: "",
  description: "",
  substitute_product_ids: [],
  substitute_products: [],
  substitute_price_effects: {},
};

/** Substitutes of a BOM line as [{ id, label }]. */
function getLineSubstitutes(detail, allProducts) {
  const known = detail?.substitute_products || [];
  return (detail?.substitute_product_ids || []).map((id) => {
    const product =
      known.find((p) => Number(p.id) === Number(id)) ||
      (allProducts || []).find((p) => Number(p.id) === Number(id));
    return { id: Number(id), label: product ? product.product_name || formatProductAutocompleteLabel(product) : `#${id}` };
  });
}

/** Whole-rupee amounts of the line's own substitutes; blank or 0 is left out. */
function toPriceEffectPayload(detail) {
  const effects = {};
  (detail.substitute_product_ids || []).forEach((id) => {
    const amount = Math.round(Number(detail.substitute_price_effects?.[id]));
    if (Number.isFinite(amount) && amount !== 0) effects[id] = amount;
  });
  return effects;
}

function SubstitutePriceEffects({ idPrefix, substitutes, effects, onChange, disabled = false }) {
  return (
    <div className="space-y-1">
      {substitutes.map((sub) => (
        <label key={sub.id} className="flex items-center justify-between gap-2 text-xs">
          <span className="min-w-0 break-words">{sub.label}</span>
          <input
            type="number"
            step="1"
            name={`${idPrefix}_price_effect_${sub.id}`}
            aria-label={`Price effect of ${sub.label}`}
            className="h-8 w-28 shrink-0 rounded-md border border-input bg-background px-2 text-right text-sm"
            placeholder="0"
            value={effects?.[sub.id] ?? ""}
            onChange={(e) => onChange(sub.id, e.target.value)}
            onWheel={(e) => e.currentTarget.blur()}
            disabled={disabled}
          />
        </label>
      ))}
    </div>
  );
}

/**
 * @param {boolean} [isItemKit] - The form of an Item Kit: same fields, its rows keep their `line_key`
 * @param {boolean} [itemKitsEnabled] - Show "Add Item Kit"; false while the company has no Item Kit
 */
export default function BillOfMaterialForm({
  isItemKit = false,
  itemKitsEnabled = false,
  defaultValues = {},
  onSubmit,
  loading,
  serverError = null,
  onClearServerError = () => {},
  onCancel = null,
}) {
  const [formData, setFormData] = useState({
    bom_code: "",
    bom_name: "",
    bom_description: "",
    bom_detail: [],
  });
  const [itemKitLinks, setItemKitLinks] = useState([]);
  const [errors, setErrors] = useState({});
  const [bomDetailErrors, setBomDetailErrors] = useState({});

  const [currentDetail, setCurrentDetail] = useState(EMPTY_DETAIL);
  const [currentDetailErrors, setCurrentDetailErrors] = useState({});
  /** Index of the added product that is open in the fields above the table; null when adding a new one. */
  const [editingIndex, setEditingIndex] = useState(null);
  const detailFieldsRef = useRef(null);

  const [options, setOptions] = useState({
    /** Active products by type, for the pickers. */
    products: {},
    /** Also the inactive ones: a BOM can still hold them. */
    allProducts: [],
    productTypes: [],
  });
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionsReady, setOptionsReady] = useState(false);
  const [copySourceBOM, setCopySourceBOM] = useState(null);
  const [copyingFromBOM, setCopyingFromBOM] = useState(false);

  useEffect(() => {
    const loadOptions = async () => {
      setLoadingOptions(true);
      setOptionsReady(false);
      try {
        const [productsRes, productTypes] = await Promise.all([
          productService.getProducts({ limit: 10000, visibility: "all" }),
          getReferenceOptionsForFilter("product_type.model", { limit: null }).catch(() => []),
        ]);
        const productsPayload = productsRes?.result || productsRes;
        const allProducts = productsPayload?.data || [];

        const productsByType = {};
        (allProducts || []).forEach((product) => {
          const typeId = product.product_type_id;
          if (typeId != null && product.is_active !== false) {
            if (!productsByType[typeId]) productsByType[typeId] = [];
            productsByType[typeId].push(product);
          }
        });

        setOptions({
          products: productsByType,
          allProducts: allProducts || [],
          productTypes: productTypes || [],
        });
      } catch (err) {
        console.error("Failed to load form options", err);
        setOptions((prev) => ({ ...prev, allProducts: [] }));
      } finally {
        setLoadingOptions(false);
        setOptionsReady(true);
      }
    };

    loadOptions();
  }, []);

  useEffect(() => {
    if (!defaultValues || Object.keys(defaultValues).length === 0 || !optionsReady) return;

    const bomDetail = Array.isArray(defaultValues.bom_detail) ? defaultValues.bom_detail : [];
    setItemKitLinks(toLinks(defaultValues));

    if (bomDetail.length > 0 && options.allProducts && options.allProducts.length >= 0) {
      const productsMap = {};
      options.allProducts.forEach((product) => {
        productsMap[product.id] = product;
      });
      const enrichedBomDetail = bomDetail.map((detail) => {
        const product = productsMap[detail.product_id];
        const substituteIds = Array.isArray(detail.substitute_product_ids)
          ? detail.substitute_product_ids.map(Number).filter((n) => Number.isFinite(n))
          : [];
        const substituteProducts =
          Array.isArray(detail.substitute_products) && detail.substitute_products.length > 0
            ? detail.substitute_products
            : substituteIds.map((id) => productsMap[id]).filter(Boolean);
        if (product) {
          return {
            ...detail,
            product_type_id: product.product_type_id,
            product_name: product.product_name,
            substitute_product_ids: substituteIds,
            substitute_products: substituteProducts,
          };
        }
        return {
          ...detail,
          substitute_product_ids: substituteIds,
          substitute_products: substituteProducts,
        };
      });
      setFormData({
        bom_code: defaultValues.bom_code || "",
        bom_name: defaultValues.bom_name || "",
        bom_description: defaultValues.bom_description || "",
        bom_detail: enrichedBomDetail,
      });
    } else {
      setFormData({
        bom_code: defaultValues.bom_code || "",
        bom_name: defaultValues.bom_name || "",
        bom_description: defaultValues.bom_description || "",
        bom_detail: bomDetail,
      });
    }
  }, [defaultValues, optionsReady, options.allProducts]);

  const categories = useMemo(
    () => groupBomByCategory(formData.bom_detail, options),
    [formData.bom_detail, options]
  );

  const kind = isItemKit ? "Item Kit" : "BOM";
  // The product of a linked row is changed in its Item Kit; quantity, description and substitutes can differ here.
  const isLinkedRowOpen =
    editingIndex != null && !!findRowLink(itemKitLinks, formData.bom_detail[editingIndex]?.product_id);

  const productTypeOf = (productId) => {
    const product = options.allProducts.find((p) => Number(p.id) === Number(productId));
    return product?.product_type_id != null ? Number(product.product_type_id) : null;
  };

  const getProductName = (productTypeId, productId) => {
    const products = options.products[productTypeId] || [];
    const product = products.find((p) => String(p.id) === String(productId));
    return product ? formatProductAutocompleteLabel(product) : "Loading...";
  };

  const loadProductsForType = (productTypeId) => {
    if (!productTypeId || options.products[productTypeId]) return;
    const allProducts = options.allProducts || [];
    const filtered = allProducts.filter(
      (product) =>
        product.is_active !== false &&
        product.product_type_id != null &&
        String(product.product_type_id) === String(productTypeId)
    );
    setOptions((prev) => ({
      ...prev,
      products: { ...prev.products, [productTypeId]: filtered },
    }));
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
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

  const handleCurrentDetailChange = (field, value) => {
    setCurrentDetail((prev) => {
      const next = { ...prev, [field]: value };
      if (field === "product_type_id") {
        next.product_id = "";
        next.substitute_product_ids = [];
        next.substitute_products = [];
        next.substitute_price_effects = {};
      }
      if (field === "product_id") {
        const primaryId = Number(value);
        const filtered = (prev.substitute_products || []).filter(
          (p) => Number(p.id) !== primaryId
        );
        next.substitute_products = filtered;
        next.substitute_product_ids = filtered.map((p) => Number(p.id));
      }
      return next;
    });

    if (field === "product_type_id") {
      loadProductsForType(value);
    }

    if (currentDetailErrors[field]) {
      setCurrentDetailErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const closeCurrentDetail = () => {
    setCurrentDetail(EMPTY_DETAIL);
    setCurrentDetailErrors({});
    setEditingIndex(null);
    setErrors((prev) => {
      const next = { ...prev };
      delete next.bom_detail;
      return next;
    });
  };

  const handleEditBomDetail = (index) => {
    const detail = formData.bom_detail[index];
    setCurrentDetail({
      product_type_id: detail.product_type_id ?? "",
      product_id: Number(detail.product_id),
      quantity: detail.quantity,
      description: detail.description || "",
      substitute_product_ids: detail.substitute_product_ids || [],
      substitute_products: detail.substitute_products || [],
      substitute_price_effects: { ...(detail.substitute_price_effects || {}) },
    });
    setCurrentDetailErrors({});
    setEditingIndex(index);
    detailFieldsRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  /** Add the product in the fields, or put it back on its own row when it is being edited. */
  const handleSaveBomDetail = (e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    const editedDetail = editingIndex != null ? formData.bom_detail[editingIndex] : null;
    const otherDetails = formData.bom_detail.filter((_, i) => i !== editingIndex);
    // An inactive product is not in the product list, so its type is unknown; its qty can still be changed.
    const isSameProduct = editedDetail != null && Number(editedDetail.product_id) === Number(currentDetail.product_id);
    const validationErrors = {};
    if (!currentDetail.product_type_id && !isSameProduct) {
      validationErrors.product_type_id = "Product Type is required";
    }
    if (!currentDetail.product_id) {
      validationErrors.product_id = "Product is required";
    }
    if (!currentDetail.quantity || currentDetail.quantity === "") {
      validationErrors.quantity = "Quantity is required";
    } else if (Number(currentDetail.quantity) <= 0) {
      validationErrors.quantity = "Quantity must be greater than 0";
    }

    if (Object.keys(validationErrors).length > 0) {
      setCurrentDetailErrors(validationErrors);
      return;
    }

    const productId = Number(currentDetail.product_id);
    const isProductAlreadyAdded = otherDetails.some(
      (detail) => Number(detail.product_id) === productId
    );

    if (isProductAlreadyAdded) {
      setCurrentDetailErrors({
        product_id: "Product already added",
      });
      return;
    }

    if (otherDetails.some((d) => (d.substitute_product_ids || []).some((id) => Number(id) === productId))) {
      setCurrentDetailErrors({
        product_id: "Product is already a substitute of another product on this BOM",
      });
      return;
    }

    const primaryIds = new Set(otherDetails.map((d) => Number(d.product_id)).filter(Number.isFinite));
    primaryIds.add(productId);

    const substituteProducts = Array.isArray(currentDetail.substitute_products)
      ? currentDetail.substitute_products
      : [];
    const substituteIds = [];
    const seenSubs = new Set();
    for (const product of substituteProducts) {
      const subId = Number(product?.id);
      if (!Number.isFinite(subId) || subId <= 0) continue;
      if (subId === productId) {
        setCurrentDetailErrors({
          substitute_product_ids: "Substitute cannot be the same as the primary product",
        });
        return;
      }
      if (primaryIds.has(subId) && subId !== productId) {
        setCurrentDetailErrors({
          substitute_product_ids: "Substitute cannot be another primary product on this BOM",
        });
        return;
      }
      if (seenSubs.has(subId)) continue;
      seenSubs.add(subId);
      substituteIds.push(subId);
    }

    const selectedProduct = (options.products[currentDetail.product_type_id] || []).find(
      (p) => String(p.id) === String(currentDetail.product_id)
    );
    const savedDetail = {
      ...(isItemKit && editedDetail?.line_key ? { line_key: editedDetail.line_key } : {}),
      product_id: productId,
      quantity: Number(currentDetail.quantity),
      description: currentDetail.description || null,
      product_name: selectedProduct?.product_name ?? (isSameProduct ? editedDetail.product_name : ""),
      product_type_id: currentDetail.product_type_id ? Number(currentDetail.product_type_id) : null,
      substitute_product_ids: substituteIds,
      substitute_products: substituteProducts.filter((p) => substituteIds.includes(Number(p.id))),
      substitute_price_effects: currentDetail.substitute_price_effects || {},
    };

    // The row keeps its place: saved quotations remember a chosen substitute by the position of its row.
    setFormData((prev) => ({
      ...prev,
      bom_detail:
        editingIndex != null
          ? prev.bom_detail.map((detail, i) => (i === editingIndex ? savedDetail : detail))
          : [...prev.bom_detail, savedDetail],
    }));
    closeCurrentDetail();
  };

  const handleLinePriceEffectChange = (index, productId, value) => {
    setFormData((prev) => ({
      ...prev,
      bom_detail: prev.bom_detail.map((detail, i) =>
        i === index
          ? {
              ...detail,
              substitute_price_effects: { ...(detail.substitute_price_effects || {}), [productId]: value },
            }
          : detail
      ),
    }));
  };

  const handleRemoveBomDetail = (index) => {
    setFormData((prev) => {
      const newBomDetail = prev.bom_detail.filter((_, i) => i !== index);
      return {
        ...prev,
        bom_detail: newBomDetail,
      };
    });

    setBomDetailErrors((prev) => {
      const newErrors = { ...prev };
      Object.keys(newErrors).forEach((key) => {
        if (key.startsWith(`${index}_`)) {
          delete newErrors[key];
        }
      });
      const reindexed = {};
      Object.keys(newErrors).forEach((key) => {
        const [oldIndex, field] = key.split("_", 2);
        const newIndex = parseInt(oldIndex);
        if (newIndex > index) {
          reindexed[`${newIndex - 1}_${field}`] = newErrors[key];
        } else {
          reindexed[key] = newErrors[key];
        }
      });
      return reindexed;
    });
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    if (editingIndex != null) {
      setErrors({ bom_detail: "A product is still being edited. Press Update or Cancel on it, then save." });
      return;
    }

    const validationErrors = {};
    if (!formData.bom_name || formData.bom_name.trim() === "") {
      validationErrors.bom_name = `${kind} Name is required`;
    }

    const detailErrors = {};
    if (!formData.bom_detail || formData.bom_detail.length === 0) {
      validationErrors.bom_detail = `At least one ${kind} detail is required`;
    } else {
      formData.bom_detail.forEach((detail, index) => {
        if (!detail.product_id) {
          detailErrors[`${index}_product_id`] = "Product is required";
        }
        if (!detail.quantity || detail.quantity === "") {
          detailErrors[`${index}_quantity`] = "Quantity is required";
        } else if (Number(detail.quantity) <= 0) {
          detailErrors[`${index}_quantity`] = "Quantity must be greater than 0";
        }
      });
    }

    if (Object.keys(validationErrors).length > 0 || Object.keys(detailErrors).length > 0) {
      setErrors(validationErrors);
      setBomDetailErrors(detailErrors);
      return;
    }

    setErrors({});
    setBomDetailErrors({});

    const payload = {
      bom_code: formData.bom_code || null,
      bom_name: formData.bom_name.trim(),
      bom_description: formData.bom_description || null,
      bom_detail: formData.bom_detail.map((detail) => ({
        ...(isItemKit && detail.line_key ? { line_key: detail.line_key } : {}),
        product_id: Number(detail.product_id),
        quantity: Number(detail.quantity),
        description: detail.description || null,
        substitute_product_ids: Array.isArray(detail.substitute_product_ids)
          ? detail.substitute_product_ids.map(Number).filter((n) => Number.isFinite(n) && n > 0)
          : [],
        substitute_price_effects: toPriceEffectPayload(detail),
      })),
      ...(itemKitLinks.length || defaultValues?.item_kit_links?.length
        ? { item_kit_links: toLinksPayload(itemKitLinks) }
        : {}),
    };

    onSubmit(payload);
  };

  const loadBillOfMaterialOptions = async (q) => {
    const rows = await billOfMaterialService.searchBillOfMaterials({ q, limit: 20, visibility: "active" });
    return (rows || [])
      .filter((row) => isItemKit || !defaultValues?.id || Number(row.id) !== Number(defaultValues.id))
      .map((row) => ({
        id: row.id,
        name: row.name || "",
        code: row.code || "",
        label: row.code ? `${row.code} - ${row.name || ""}` : row.name || "",
      }));
  };

  const handleCopyFromOldBOM = async (selectedBOM) => {
    setCopySourceBOM(selectedBOM);
    if (!selectedBOM?.id) return;

    setCopyingFromBOM(true);
    try {
      const response = await billOfMaterialService.getBillOfMaterialById(selectedBOM.id);
      const source = response?.result || response;
      const sourceRows = Array.isArray(source?.bom_detail) ? source.bom_detail : [];

      if (!sourceRows.length) {
        toast.info("Selected BOM has no detail rows to copy");
        setCopySourceBOM(null);
        return;
      }

      const productMap = {};
      (options.allProducts || []).forEach((product) => {
        productMap[Number(product.id)] = product;
      });

      const existingProductIds = new Set(
        (formData.bom_detail || []).map((detail) => Number(detail.product_id)).filter(Number.isFinite)
      );

      const rowsToAppend = [];
      let skippedCount = 0;
      sourceRows.forEach((detail) => {
        const productId = Number(detail?.product_id);
        const quantity = Number(detail?.quantity);
        if (!Number.isFinite(productId) || !Number.isFinite(quantity) || quantity <= 0) {
          skippedCount += 1;
          return;
        }
        if (existingProductIds.has(productId)) {
          skippedCount += 1;
          return;
        }

        const product = productMap[productId];
        const substituteIds = Array.isArray(detail?.substitute_product_ids)
          ? detail.substitute_product_ids.map(Number).filter((n) => Number.isFinite(n) && n > 0)
          : [];
        rowsToAppend.push({
          product_id: productId,
          quantity,
          description: detail?.description || null,
          product_name: product?.product_name || "",
          product_type_id: product?.product_type_id != null ? Number(product.product_type_id) : null,
          substitute_product_ids: substituteIds.filter((id) => id !== productId),
          substitute_products: substituteIds
            .filter((id) => id !== productId)
            .map((id) => productMap[id])
            .filter(Boolean),
          substitute_price_effects: { ...(detail?.substitute_price_effects || {}) },
        });
        existingProductIds.add(productId);
      });

      if (!rowsToAppend.length) {
        toast.info("No new BOM detail rows were copied (all were duplicates or invalid)");
        setCopySourceBOM(null);
        return;
      }

      setFormData((prev) => ({
        ...prev,
        bom_detail: [...(prev.bom_detail || []), ...rowsToAppend],
      }));
      // The copied rows stay linked to the same Item Kits, unless this BOM already takes one of their products from another.
      if (!isItemKit) {
        const newLinks = toLinks(source).filter((link) => !link.lines.some((l) => findRowLink(itemKitLinks, l.product_id)));
        setItemKitLinks([...itemKitLinks, ...newLinks]);
      }

      setErrors((prev) => {
        if (!prev?.bom_detail) return prev;
        const next = { ...prev };
        delete next.bom_detail;
        return next;
      });

      toast.success(`Copied ${rowsToAppend.length} BOM detail row${rowsToAppend.length > 1 ? "s" : ""}`);
      if (skippedCount > 0) {
        toast.info(`Skipped ${skippedCount} duplicate/invalid row${skippedCount > 1 ? "s" : ""}`);
      }
      setCopySourceBOM(null);
    } catch (error) {
      const errorMessage =
        error?.response?.data?.message || error?.message || "Failed to copy BOM details";
      toast.error(errorMessage);
    } finally {
      setCopyingFromBOM(false);
    }
  };

  if (loadingOptions) {
    return (
      <div className="flex justify-center items-center min-h-[200px]">
        <Loader />
      </div>
    );
  }

  return (
    <FormContainer>
      <form id="bom-form" onSubmit={handleSubmit} onKeyDown={preventEnterSubmit} noValidate className="p-3 space-y-4">
        {serverError && (
          <div
            role="alert"
            className="rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive flex items-center justify-between gap-2"
          >
            <span>{serverError}</span>
            <button
              type="button"
              onClick={onClearServerError}
              className="shrink-0 rounded p-1 hover:bg-destructive/20"
              aria-label="Dismiss"
            >
              ×
            </button>
          </div>
        )}

        <FormGrid cols={3}>
          <AutocompleteField
            name="copy_bom_source"
            label="Copy BOM Details From"
            asyncLoadOptions={loadBillOfMaterialOptions}
            getOptionLabel={(o) => o?.label || o?.name || ""}
            value={copySourceBOM}
            onChange={(e, newValue) => handleCopyFromOldBOM(newValue)}
            placeholder="Search existing BOM..."
            disabled={loading || loadingOptions || copyingFromBOM}
            loading={copyingFromBOM}
            usePortal
            helperText="Header fields stay manual; selected BOM detail rows are appended."
          />
          <Input
            name="bom_code"
            label={`${kind} Code`}
            value={formData.bom_code}
            onChange={handleChange}
            error={!!errors.bom_code}
            helperText={errors.bom_code}
          />
          <Input
            name="bom_name"
            label={`${kind} Name`}
            value={formData.bom_name}
            onChange={handleChange}
            required
            error={!!errors.bom_name}
            helperText={errors.bom_name}
          />
          <Input
            name="bom_description"
            label={`${kind} Description`}
            value={formData.bom_description}
            onChange={handleChange}
            multiline
            rows={2}
            error={!!errors.bom_description}
            helperText={errors.bom_description}
          />
        </FormGrid>

        <FormSection title={`${kind} Details`}>
          {!isItemKit && (itemKitsEnabled || itemKitLinks.length > 0) && (
            <ItemKitPicker
              rows={formData.bom_detail}
              links={itemKitLinks}
              onChange={({ rows, links }) => {
                setFormData((prev) => ({ ...prev, bom_detail: rows }));
                setItemKitLinks(links);
                setBomDetailErrors({});
                setErrors(({ bom_detail: _, ...rest }) => rest);
              }}
              productTypeOf={productTypeOf}
              disabled={loading || editingIndex != null}
            />
          )}
          <div ref={detailFieldsRef} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2 mb-2">
            <AutocompleteField
              name="product_type_id"
              label="Product Type"
              required
              asyncLoadOptions={(q) => getReferenceOptionsSearch("product_type.model", { q, limit: 20 })}
              referenceModel="product_type.model"
              getOptionLabel={(o) => o?.name ?? o?.label ?? ""}
              value={currentDetail.product_type_id ? { id: currentDetail.product_type_id } : null}
              onChange={(e, newValue) => handleCurrentDetailChange("product_type_id", newValue?.id ?? "")}
              placeholder="Type to search..."
              disabled={isLinkedRowOpen}
              usePortal
              error={!!currentDetailErrors.product_type_id}
              helperText={currentDetailErrors.product_type_id}
            />
            <AutocompleteField
              name="product_id"
              label="Product"
              required
              options={options.products[currentDetail.product_type_id] || []}
              getOptionLabel={(p) => formatProductAutocompleteLabel(p)}
              value={
                options.allProducts.find((p) => Number(p.id) === Number(currentDetail.product_id)) ||
                (currentDetail.product_id ? { id: currentDetail.product_id } : null)
              }
              onChange={(e, newValue) => handleCurrentDetailChange("product_id", newValue?.id ?? "")}
              placeholder="Type to search..."
              disabled={!currentDetail.product_type_id || isLinkedRowOpen}
              usePortal
              error={!!currentDetailErrors.product_id}
              helperText={currentDetailErrors.product_id || (isLinkedRowOpen ? "Change this item in its Item Kit" : undefined)}
            />
            <Input
              type="number"
              label="Qty"
              value={currentDetail.quantity}
              onChange={(e) => handleCurrentDetailChange("quantity", e.target.value)}
              required
              error={!!currentDetailErrors.quantity}
              helperText={currentDetailErrors.quantity}
              inputProps={{ min: 0.01, step: 0.01 }}
            />
            <Input
              label="Description"
              value={currentDetail.description || ""}
              onChange={(e) => handleCurrentDetailChange("description", e.target.value)}
            />
            <AutocompleteField
              name="substitute_product_ids"
              label="Substitutes"
              multiple
              options={(options.products[currentDetail.product_type_id] || []).filter(
                (p) => String(p.id) !== String(currentDetail.product_id)
              )}
              getOptionLabel={(p) => formatProductAutocompleteLabel(p)}
              value={currentDetail.substitute_products || []}
              onChange={(e, newValue) => {
                const selected = Array.isArray(newValue) ? newValue : [];
                setCurrentDetail((prev) => ({
                  ...prev,
                  substitute_products: selected,
                  substitute_product_ids: selected.map((p) => Number(p.id)).filter(Number.isFinite),
                }));
                if (currentDetailErrors.substitute_product_ids) {
                  setCurrentDetailErrors((prev) => {
                    const next = { ...prev };
                    delete next.substitute_product_ids;
                    return next;
                  });
                }
              }}
              placeholder="Select substitutes..."
              disabled={!currentDetail.product_type_id}
              usePortal
              error={!!currentDetailErrors.substitute_product_ids}
              helperText={currentDetailErrors.substitute_product_ids || "Optional; pick one or more"}
            />
            <div className="flex items-end gap-2">
              <Button type="button" variant="default" size="sm" onClick={handleSaveBomDetail} className="flex-1 h-10">
                {editingIndex != null ? <IconCheck className="size-4 mr-1.5" /> : <IconPlus className="size-4 mr-1.5" />}
                {editingIndex != null ? "Update" : "Add"}
              </Button>
              {editingIndex != null && (
                <Button type="button" variant="outline" size="sm" onClick={closeCurrentDetail} className="flex-1 h-10">
                  Cancel
                </Button>
              )}
            </div>
          </div>

          {(currentDetail.substitute_products || []).length > 0 && (
            <div className="rounded-lg border border-border bg-muted/20 p-2 mb-2">
              <p className="text-xs font-medium mb-1">
                Price effect of each substitute (₹, for the whole line, before GST). Use − to reduce the price.
              </p>
              <SubstitutePriceEffects
                idPrefix="new"
                substitutes={getLineSubstitutes(currentDetail, options.allProducts)}
                effects={currentDetail.substitute_price_effects}
                onChange={(productId, value) =>
                  setCurrentDetail((prev) => ({
                    ...prev,
                    substitute_price_effects: { ...(prev.substitute_price_effects || {}), [productId]: value },
                  }))
                }
              />
            </div>
          )}

          {errors.bom_detail && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive mb-2">
              {errors.bom_detail}
            </div>
          )}

          {formData.bom_detail.length === 0 ? (
            <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
              No {kind} details added. Please add at least one detail.
            </div>
          ) : (
            <div className="rounded-lg border border-border overflow-hidden">
              <div className="shrink-0 px-2 py-1.5 text-xs font-medium text-muted-foreground border-b border-border bg-muted/20">
                Added products ({formData.bom_detail.length})
              </div>
              <div className="overflow-x-auto [scrollbar-width:thin]">
                <table className="w-full text-sm border-collapse">
                  <thead className="bg-muted/30 border-b border-border">
                    <tr>
                      <th className="text-left font-medium p-2">Name</th>
                      <th className="text-left font-medium p-2 w-20">Qty</th>
                      <th className="text-left font-medium p-2">Substitutes &amp; price effect (₹)</th>
                      <th className="text-left font-medium p-2">Description</th>
                      <th className="text-right font-medium p-2 w-20">Actions</th>
                    </tr>
                  </thead>
                  {categories.map((category) => (
                    <tbody key={category.key} className="last:[&>tr:last-child]:border-0">
                      <tr className="border-b border-border bg-muted/60">
                        <th scope="rowgroup" colSpan={5} className="border-l-4 border-primary px-2 py-1.5 text-left font-semibold">
                          {category.title}{" "}
                          <span className="text-xs font-normal text-muted-foreground">({category.rows.length})</span>
                        </th>
                      </tr>
                      {category.rows.map(({ detail, index, typeName }) => {
                        const substitutes = getLineSubstitutes(detail, options.allProducts);
                        const linked = findRowLink(itemKitLinks, detail.product_id);
                        return (
                          <tr
                            key={index}
                            className={cn(
                              "border-b border-border hover:bg-muted/20",
                              index === editingIndex && "bg-primary/10 hover:bg-primary/10"
                            )}
                          >
                            <td className="p-2 align-middle">
                              {detail.product_name ||
                                getProductName(detail.product_type_id, detail.product_id)}
                              {typeName && <span className="block text-xs text-muted-foreground">{typeName}</span>}
                              {linked && <span className="block text-xs text-primary">Item Kit: {linked.link.name}</span>}
                            </td>
                            <td className="p-2 align-middle">
                              {detail.quantity}
                              {linked && Number(linked.line.quantity) !== Number(detail.quantity) && (
                                <span className="block text-xs text-muted-foreground">Item Kit: {linked.line.quantity}</span>
                              )}
                            </td>
                            <td className="p-2 align-middle text-xs">
                              {substitutes.length === 0 ? (
                                <span className="text-muted-foreground">-</span>
                              ) : (
                                <SubstitutePriceEffects
                                  idPrefix={`line-${index}`}
                                  substitutes={substitutes}
                                  effects={detail.substitute_price_effects}
                                  onChange={(productId, value) => handleLinePriceEffectChange(index, productId, value)}
                                  disabled={index === editingIndex}
                                />
                              )}
                            </td>
                            <td className="p-2 align-middle">{detail.description || "-"}</td>
                            <td className="p-2 text-right align-middle whitespace-nowrap">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                onClick={() => handleEditBomDetail(index)}
                                disabled={editingIndex != null}
                                aria-label="Edit row"
                                title="Edit"
                              >
                                <IconPencil className="size-4" />
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="size-8 text-destructive hover:text-destructive"
                                onClick={() => handleRemoveBomDetail(index)}
                                disabled={editingIndex != null}
                                aria-label="Remove row"
                                title="Remove"
                              >
                                <IconTrash className="size-4" />
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  ))}
                </table>
              </div>
            </div>
          )}
        </FormSection>
      </form>

      <FormActions>
        {onCancel && (
          <Button variant="outline" size="sm" onClick={onCancel} disabled={loading}>
            Cancel
          </Button>
        )}
        <Button type="submit" form="bom-form" size="sm" disabled={loading} loading={loading} className="min-w-[120px]">
          Save
        </Button>
      </FormActions>
    </FormContainer>
  );
}
