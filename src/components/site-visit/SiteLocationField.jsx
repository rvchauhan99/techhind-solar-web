"use client";

/**
 * "Are you at the site now?" for a completed site visit.
 * Yes → live GPS. No → pick on the map, paste a link, or say the location is not known.
 * GPS is never read on "No": the point becomes the delivery location used by route planning.
 */

import { useEffect, useRef, useState } from "react";
import { Alert, Box, CircularProgress, FormControl, FormControlLabel, FormHelperText, Radio, RadioGroup, Stack, Typography } from "@mui/material";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import Checkbox from "@/components/common/Checkbox";
import { Button } from "@/components/ui/button";
import { getCurrentPosition } from "@/utils/geolocation";
import SiteLocationPicker from "./SiteLocationPicker";

// A computer without GPS is often located by its internet connection, kilometres away.
const POOR_ACCURACY_M = 200;

export const EMPTY_SITE_LOCATION = Object.freeze({ isOnSite: null, point: null, unknown: false, locating: false });

/** Error text, or null when the answer is complete. */
export function validateSiteLocation(value) {
  if (value.isOnSite === null) return "Please answer: are you at the site now?";
  if (value.locating) return "Please wait, your location is being detected";
  if (value.point || value.unknown) return null;
  return value.isOnSite
    ? "Detect your location, pick the site on the map, or choose to save without it"
    : "Pick the site on the map, paste a Google Maps link, or tick that you don't know it";
}

export const siteLocationPayload = (value) => ({
  is_on_site: value.isOnSite,
  site_latitude: value.point ? value.point.lat : null,
  site_longitude: value.point ? value.point.lng : null,
  location_source: value.point ? value.point.source : null,
});

/** onChange receives an updater function, like a state setter. */
export default function SiteLocationField({ inquiryId, value, onChange, error }) {
  const [gpsError, setGpsError] = useState("");
  const request = useRef(0);
  useEffect(
    () => () => {
      request.current += 1;
    },
    []
  );

  const detect = async () => {
    const mine = ++request.current;
    setGpsError("");
    onChange((prev) => ({ ...prev, point: null, unknown: false, locating: true }));
    try {
      const p = await getCurrentPosition();
      if (mine !== request.current) return;
      onChange((prev) => ({
        ...prev,
        locating: false,
        point: {
          lat: Number(p.latitude.toFixed(6)),
          lng: Number(p.longitude.toFixed(6)),
          source: "browser_gps",
          accuracy: p.accuracy,
        },
      }));
    } catch {
      if (mine !== request.current) return;
      setGpsError("Could not detect your location. Allow location access and try again, or pick the site on the map.");
      onChange((prev) => ({ ...prev, locating: false }));
    }
  };

  const answer = (isOnSite) => {
    request.current += 1; // a GPS reply still on its way belongs to the old answer
    setGpsError("");
    onChange(() => ({ ...EMPTY_SITE_LOCATION, isOnSite }));
    if (isOnSite) detect();
  };

  const { isOnSite, point, unknown, locating } = value;
  const fromGps = point?.source === "browser_gps";
  const showPicker = !unknown && !locating && (isOnSite === false || (isOnSite && (point || gpsError)));

  return (
    <FormControl fullWidth error={!!error} component="fieldset" data-testid="site-location">
      <Typography variant="body2" sx={{ fontWeight: 500 }}>
        Are you at the site now? <span className="text-destructive">*</span>
      </Typography>
      <RadioGroup
        row
        name="is_on_site"
        value={isOnSite === null ? "" : isOnSite ? "yes" : "no"}
        onChange={(e) => answer(e.target.value === "yes")}
      >
        <FormControlLabel value="yes" control={<Radio size="small" />} label="Yes, I am at the site" />
        <FormControlLabel value="no" control={<Radio size="small" />} label="No, I am somewhere else" />
      </RadioGroup>
      {error ? <FormHelperText sx={{ mx: 0 }}>{error}</FormHelperText> : null}

      {isOnSite !== null ? (
        <Stack spacing={1} sx={{ mt: 0.5 }}>
          {isOnSite ? (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              {locating ? <CircularProgress size={16} /> : null}
              <Typography variant="body2" color="text.secondary">
                {locating
                  ? "Detecting your location…"
                  : point
                    ? `${point.lat.toFixed(6)}, ${point.lng.toFixed(6)}${
                        fromGps && point.accuracy ? ` · accurate to about ${Math.round(point.accuracy)} m` : " · set on map"
                      }`
                    : "No location yet"}
              </Typography>
              {!locating ? (
                <Button type="button" variant="outline" size="sm" startIcon={<MyLocationIcon fontSize="small" />} onClick={detect}>
                  {point ? "Refresh" : "Detect my location"}
                </Button>
              ) : null}
            </Box>
          ) : null}
          {gpsError && !point ? (
            <Alert severity="error" sx={{ py: 0.25 }}>
              {gpsError}
            </Alert>
          ) : null}
          {fromGps && point.accuracy > POOR_ACCURACY_M ? (
            <Alert severity="warning" sx={{ py: 0.25 }}>
              This location is not exact. Please move the pin to the site on the map.
            </Alert>
          ) : null}
          {showPicker ? (
            <SiteLocationPicker
              key={isOnSite ? "at-site" : "elsewhere"} // the map starts again at the customer's address
              inquiryId={inquiryId}
              value={point}
              showInput={!fromGps}
              onChange={(p) => onChange((prev) => ({ ...prev, point: p, unknown: false }))}
            />
          ) : null}
          {!point && !locating && (isOnSite === false || gpsError || unknown) ? (
            <Checkbox
              name="site_location_unknown"
              label={isOnSite ? "Save without the site location" : "I don't know the exact location"}
              checked={unknown}
              onChange={(e) => {
                const checked = e.target.checked;
                onChange((prev) => ({ ...prev, unknown: checked }));
              }}
            />
          ) : null}
          {unknown ? (
            <Typography variant="caption" color="text.secondary">
              No location will be saved. Route planning will use the customer&apos;s address and pincode.
            </Typography>
          ) : null}
        </Stack>
      ) : null}
    </FormControl>
  );
}
