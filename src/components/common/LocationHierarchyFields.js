"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import AddressFields, { isIndiaCountry } from "@/components/common/AddressFields";
import AutocompleteField from "@/components/common/AutocompleteField";
import Input from "@/components/common/Input";
import { getReferenceOptionsSearch, getLocationPincodes } from "@/services/mastersService";

/**
 * Address chain picked from masters: Country → State → District → Taluka → Village → Pincode.
 *
 * - "Village" is the existing City master (field city_id), so saved records keep working.
 * - Dropdowns offer only active masters (official government data where it is loaded). An old record's
 *   own values still show, even when they are inactive old values.
 * - Strict order: each level stays disabled until the level above it is picked
 *   (State → District → Taluka → Village; Pincode after Taluka). Changing a level clears every level
 *   below it, the pincode included.
 * - Pincode: pick from the village's / taluka's pincodes, or type any 6-digit pincode.
 * - Outside India: District / Taluka are plain text, as before.
 * Emits onChange({ target: { name, value } }) for every field it sets (ids and the matching text).
 */

const DEFAULT_NAMES = {
  country: "country",
  state_id: "state_id",
  state: "state_text",
  district_id: "district_id",
  district: "district",
  taluka_id: "taluka_id",
  taluka: "taluka",
  village_id: "city_id",
  pincode: "pin_code",
};

const PIN_RE = /^[1-9][0-9]{5}$/;
const blank = (v) => v == null || String(v).trim() === "";

export const LOCATION_ADDRESS_FIELDS = ["state_id", "district_id", "district", "taluka_id", "taluka", "city_id", "pin_code"];

/** True when any address field differs from the loaded record (old records are only checked when changed). */
export function locationChanged(values = {}, initial = {}) {
  return LOCATION_ADDRESS_FIELDS.some((k) => String(values[k] ?? "") !== String(initial[k] ?? ""));
}

/**
 * Validation for the chain. New records: District, Taluka and Pincode are required (Village optional).
 * Existing records: only when the address was changed, so an old record can be saved untouched.
 * required: false (Marketing Leads) = every level is optional; only a typed pincode is checked.
 * @returns {object} errors keyed by field name
 */
export function validateLocationHierarchy(values = {}, { isNew = true, initialValues = {}, names: namesProp, required = true } = {}) {
  const names = { ...DEFAULT_NAMES, ...(namesProp || {}) };
  const errors = {};
  if (!isIndiaCountry(values[names.country])) return errors;
  if (!isNew && !locationChanged(values, initialValues)) return errors;
  if (required && blank(values[names.district_id])) errors[names.district_id] = "District is required";
  if (required && blank(values[names.taluka_id])) errors[names.taluka_id] = "Taluka is required";
  const pin = String(values[names.pincode] ?? "").trim();
  if (!pin) {
    if (required) errors[names.pincode] = "Pincode is required";
  } else if (!PIN_RE.test(pin)) errors[names.pincode] = "Enter a 6-digit pincode";
  return errors;
}

export default function LocationHierarchyFields({
  values = {},
  onChange,
  errors = {},
  fieldNames,
  requiredState = true,
  requiredDistrict = true,
  requiredTaluka = true,
  requiredPincode = true,
  disabled = false,
}) {
  const names = { ...DEFAULT_NAMES, ...(fieldNames || {}) };
  const india = isIndiaCountry(values[names.country]);
  const stateId = values[names.state_id] || "";
  const districtId = values[names.district_id] || "";
  const talukaId = values[names.taluka_id] || "";
  const villageId = values[names.village_id] || "";
  const pincode = values[names.pincode] ?? "";

  const emit = (name, value) => onChange && onChange({ target: { name, value } });
  const emitMany = (obj) => Object.entries(obj).forEach(([k, v]) => emit(k, v));

  // ── parent → child clearing ──
  const prevState = useRef(stateId);
  useEffect(() => {
    if (String(prevState.current || "") !== String(stateId || "") && prevState.current !== undefined) {
      if (prevState.current) {
        emitMany({
          [names.district_id]: "",
          [names.district]: "",
          [names.taluka_id]: "",
          [names.taluka]: "",
          [names.village_id]: "",
          [names.pincode]: "",
        });
      }
    }
    prevState.current = stateId;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stateId]);

  const onDistrict = (opt) => {
    if (String(opt?.id ?? "") === String(districtId)) return;
    emitMany({
      [names.district_id]: opt?.id ?? "",
      [names.district]: opt?.name ?? "",
      [names.taluka_id]: "",
      [names.taluka]: "",
      [names.village_id]: "",
      [names.pincode]: "",
    });
  };
  const onTaluka = (opt) => {
    if (String(opt?.id ?? "") === String(talukaId)) return;
    emitMany({
      [names.taluka_id]: opt?.id ?? "",
      [names.taluka]: opt?.name ?? "",
      [names.village_id]: "",
      [names.pincode]: "",
    });
  };
  const onVillage = (opt) => {
    const patch = { [names.village_id]: opt?.id ?? "" };
    const pins = Array.isArray(opt?.pincodes) ? opt.pincodes : [];
    if (pins.length === 1) patch[names.pincode] = pins[0];
    emitMany(patch);
  };

  // ── loaders: each level lists only the rows of the level picked above it ──
  const loadDistricts = useMemo(
    () => (q) => (stateId ? getReferenceOptionsSearch("district.model", { q, limit: 50, state_id: stateId }) : Promise.resolve([])),
    [stateId]
  );
  const loadTalukas = useMemo(
    () => (q) => (districtId ? getReferenceOptionsSearch("taluka.model", { q, limit: 100, district_id: districtId }) : Promise.resolve([])),
    [districtId]
  );
  const loadVillages = useMemo(
    () => (q) => (talukaId ? getReferenceOptionsSearch("city.model", { q, limit: 100, taluka_id: talukaId }) : Promise.resolve([])),
    [talukaId]
  );

  // ── pincode suggestions for the picked village / taluka ──
  const [pinOptions, setPinOptions] = useState([]);
  useEffect(() => {
    let alive = true;
    if (!india || (!villageId && !talukaId)) {
      setPinOptions([]);
      return undefined;
    }
    getLocationPincodes(villageId ? { city_id: villageId } : { taluka_id: talukaId, limit: 30 })
      .then((rows) => alive && setPinOptions([...new Set(rows.map((r) => r.pincode))]))
      .catch(() => alive && setPinOptions([]));
    return () => {
      alive = false;
    };
  }, [india, villageId, talukaId]);

  // Village has exactly one pincode and none is entered yet → fill it.
  useEffect(() => {
    if (villageId && pinOptions.length === 1 && blank(pincode)) emit(names.pincode, pinOptions[0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [villageId, pinOptions]);

  const pinLocked = india && !talukaId;

  const optLabel = (o) => o?.label ?? o?.name ?? "";

  return (
    <>
      <AddressFields
        values={values}
        onChange={onChange}
        errors={errors}
        fieldNames={{ country: names.country, state_id: names.state_id, state: names.state, pincode: names.pincode }}
        requiredState={requiredState}
        showPostal={false}
        disabled={disabled}
      />

      {india ? (
        <>
          <AutocompleteField
            key={`district-${stateId}`}
            name={names.district_id}
            label="District"
            asyncLoadOptions={loadDistricts}
            referenceModel="district.model"
            getOptionLabel={optLabel}
            value={districtId ? { id: districtId } : null}
            onChange={(_e, opt) => onDistrict(opt)}
            placeholder={stateId ? "Type to search..." : "Select state first"}
            disabled={disabled || !stateId}
            required={requiredDistrict}
            error={!!errors[names.district_id]}
            helperText={errors[names.district_id] || (!districtId && values[names.district] ? `Saved as: ${values[names.district]}` : undefined)}
          />
          <AutocompleteField
            key={`taluka-${stateId}-${districtId}`}
            name={names.taluka_id}
            label="Taluka"
            asyncLoadOptions={loadTalukas}
            referenceModel="taluka.model"
            getOptionLabel={optLabel}
            value={talukaId ? { id: talukaId } : null}
            onChange={(_e, opt) => onTaluka(opt)}
            placeholder={districtId ? "Type to search..." : "Select district first"}
            disabled={disabled || !districtId}
            required={requiredTaluka}
            error={!!errors[names.taluka_id]}
            helperText={errors[names.taluka_id] || (!talukaId && values[names.taluka] ? `Saved as: ${values[names.taluka]}` : undefined)}
          />
          <AutocompleteField
            key={`village-${stateId}-${districtId}-${talukaId}`}
            name={names.village_id}
            label="Village"
            asyncLoadOptions={loadVillages}
            referenceModel="city.model"
            getOptionLabel={optLabel}
            value={villageId ? { id: villageId } : null}
            onChange={(_e, opt) => onVillage(opt)}
            placeholder={talukaId ? "Type to search..." : "Select taluka first"}
            disabled={disabled || !talukaId}
            error={!!errors[names.village_id]}
            helperText={errors[names.village_id]}
          />
        </>
      ) : (
        <>
          <Input name={names.district} label="District" value={values[names.district] || ""} onChange={onChange} disabled={disabled} />
          <Input name={names.taluka} label="Taluka" value={values[names.taluka] || ""} onChange={onChange} disabled={disabled} />
        </>
      )}

      <div>
        <Input
          name={names.pincode}
          label={india ? "Pincode" : "Postal Code"}
          value={pincode || ""}
          onChange={(e) => emit(names.pincode, india ? String(e.target.value || "").replace(/\D/g, "").slice(0, 6) : e.target.value)}
          required={requiredPincode}
          disabled={disabled || pinLocked}
          error={!!errors[names.pincode]}
          helperText={errors[names.pincode] || undefined}
          placeholder={pinLocked ? "Select taluka first" : india ? "6-digit pincode" : ""}
          inputProps={india ? { inputMode: "numeric", maxLength: 6 } : undefined}
        />
        {india && pinOptions.length > 0 && !disabled && !pinLocked && (
          <div className="mt-1 flex flex-wrap gap-1">
            {pinOptions.slice(0, 12).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => emit(names.pincode, p)}
                className={`rounded border px-1.5 py-0.5 text-xs ${
                  String(p) === String(pincode) ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
