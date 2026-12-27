"use client";

/**
 * Pick a site's point: paste a Google Maps link / coordinates, or click the map.
 * Opens near the customer's address and warns when the point is far from their pincode.
 *
 * Props:
 *   inquiryId  whose address the map opens at
 *   value      { lat, lng, source } | null
 *   onChange   ({ lat, lng, source }) => void   source: "map_pin" | "maps_link" | "coordinates"
 *   showInput  show the paste box (default true)
 */

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Alert, Box, Stack, Typography } from "@mui/material";
import Input from "@/components/common/Input";
import { Button } from "@/components/ui/button";
import siteVisitService from "@/services/siteVisitService";
import { distanceKm } from "@/utils/geolocation";

const MAP_HEIGHT = 300;
const mapPlaceholder = <Box sx={{ height: MAP_HEIGHT, bgcolor: "action.hover", borderRadius: 2 }} />;
const PinPickerMap = dynamic(() => import("@/components/delivery/PinPickerMap"), {
  ssr: false,
  loading: () => mapPlaceholder,
});

const addressText = (a) =>
  a ? [a.address, a.landmark_area, a.city_name, a.taluka, a.state_name, a.pin_code].filter(Boolean).join(", ") : "";

export default function SiteLocationPicker({ inquiryId, value, onChange, showInput = true }) {
  const [hint, setHint] = useState({ inquiryId: null, data: null });
  const [text, setText] = useState("");
  const [reading, setReading] = useState(false);
  const [inputError, setInputError] = useState("");

  useEffect(() => {
    if (!inquiryId) return undefined;
    let cancelled = false;
    siteVisitService
      .getLocationHint(inquiryId)
      .catch(() => null) // the map still works, it just opens on the whole region
      .then((data) => {
        if (!cancelled) setHint({ inquiryId, data });
      });
    return () => {
      cancelled = true;
    };
  }, [inquiryId]);

  const ready = !inquiryId || hint.inquiryId === inquiryId;
  const data = inquiryId && ready ? hint.data : null;
  const approx = data?.approximate_location;
  const area = data?.pincode_area;
  const farKm = value && area ? distanceKm(value, area) : 0;
  const address = addressText(data?.address);

  const readInput = async () => {
    if (!text.trim() || reading) return;
    setReading(true);
    setInputError("");
    try {
      const p = await siteVisitService.parseLocation(text.trim());
      onChange({ lat: p.lat, lng: p.lng, source: p.location_source });
      setText("");
    } catch (err) {
      setInputError(err?.response?.data?.message || "Could not read this link. Try again or pick on the map.");
    } finally {
      setReading(false);
    }
  };

  return (
    <Stack spacing={1}>
      {address ? (
        <Typography variant="body2" color="text.secondary">
          Customer address: {address}
        </Typography>
      ) : null}
      {showInput ? (
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.75 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Input
              fullWidth
              name="site_location_input"
              label="Paste a Google Maps link or coordinates"
              placeholder="https://maps.app.goo.gl/…  or  23.0225, 72.5714"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setInputError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  readInput();
                }
              }}
              error={!!inputError}
              helperText={inputError}
            />
          </Box>
          <Box sx={{ pt: "28px", flexShrink: 0 }}>
            <Button type="button" variant="outline" size="sm" loading={reading} disabled={reading || !text.trim()} onClick={readInput}>
              Apply
            </Button>
          </Box>
        </Box>
      ) : null}
      <Typography variant="caption" color="text.secondary">
        Click the map to place the pin, or drag it onto the roof.
        {approx ? " The dashed circle is the area of the customer's address." : ""}
      </Typography>
      {/* Own stacking context: map controls must not cover dropdowns and calendars */}
      <Box sx={{ position: "relative", zIndex: 0 }}>
        {ready ? (
          <PinPickerMap
            key={hint.inquiryId ?? "none"}
            value={value}
            onChange={(p) => onChange({ lat: p.lat, lng: p.lng, source: "map_pin" })}
            approximate={
              approx
                ? { lat: approx.lat, lng: approx.lng, radiusKm: approx.accuracy === "village" ? 1.5 : approx.spread_km || 5 }
                : null
            }
            height={MAP_HEIGHT}
          />
        ) : (
          mapPlaceholder
        )}
      </Box>
      {farKm > (area?.max_km ?? Infinity) ? (
        <Alert severity="warning" sx={{ py: 0.25 }}>
          This point is {Math.round(farKm)} km from the customer&apos;s pincode {area.pin_code}. Please check that it is the site.
        </Alert>
      ) : null}
    </Stack>
  );
}
