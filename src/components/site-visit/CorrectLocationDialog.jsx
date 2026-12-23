"use client";

/** Fix or remove the saved location of a completed site visit. */

import { useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import siteVisitService from "@/services/siteVisitService";
import { toastErrorFromApi, toastSuccess } from "@/utils/toast";
import SiteLocationPicker from "./SiteLocationPicker";

/** visit: { id, inquiry_id, site_latitude, site_longitude }. Mount it only while open. */
export default function CorrectLocationDialog({ visit, onClose, onSaved }) {
  const lat = Number(visit.site_latitude);
  const lng = Number(visit.site_longitude);
  const saved = lat && lng ? { lat, lng, source: null } : null;
  const [point, setPoint] = useState(saved);
  const [saving, setSaving] = useState(false);

  const save = async (body, message) => {
    setSaving(true);
    try {
      const updated = await siteVisitService.correctLocation(visit.id, body);
      toastSuccess(message);
      onSaved(updated);
    } catch (err) {
      toastErrorFromApi(err, "Could not save the location");
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="sm:max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Correct site location</DialogTitle>
        </DialogHeader>
        <SiteLocationPicker inquiryId={visit.inquiry_id} value={point} onChange={setPoint} />
        <p className="text-xs text-muted-foreground">
          Orders that took their delivery location from this visit are updated too. Locations set by hand on an order stay.
        </p>
        <DialogFooter>
          {saved ? (
            <Button
              type="button"
              variant="outline"
              className="sm:mr-auto text-destructive"
              disabled={saving}
              onClick={() => save({ clear: true }, "Site location removed")}
            >
              Remove location
            </Button>
          ) : null}
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            loading={saving}
            disabled={saving || !point?.source}
            onClick={() =>
              save({ latitude: point.lat, longitude: point.lng, location_source: point.source }, "Site location updated")
            }
          >
            Save location
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
