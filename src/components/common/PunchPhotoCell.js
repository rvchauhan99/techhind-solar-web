"use client";

import { useState } from "react";
import { IconPhotoOff } from "@tabler/icons-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * PunchPhotoCell – compact Punch In / Punch Out photo thumbnails for tables.
 * Clicking a thumbnail opens the geo-stamped photo full size.
 *
 * Props:
 *  photos – [{ key, label, url, caption }]  (entries without url render a muted dash)
 */
export default function PunchPhotoCell({ photos = [] }) {
  const [active, setActive] = useState(null);

  if (!photos.some((p) => p?.url)) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }

  return (
    <>
      <div className="flex items-center gap-1.5">
        {photos.map((p) => (
          <div key={p.key} className="flex flex-col items-center gap-0.5">
            {p.url ? (
              <button
                type="button"
                onClick={() => setActive(p)}
                title={`${p.label} photo`}
                aria-label={`View ${p.label} photo`}
                className="h-8 w-8 overflow-hidden rounded-md border border-border bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`${p.label} photo`} className="h-full w-full object-cover" loading="lazy" />
              </button>
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground">
                <IconPhotoOff size={14} />
              </span>
            )}
            <span className="text-[9px] leading-none text-muted-foreground">{p.label}</span>
          </div>
        ))}
      </div>

      <Dialog open={!!active} onOpenChange={(open) => !open && setActive(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{active?.label} photo</DialogTitle>
          </DialogHeader>
          {active?.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={active.url} alt={`${active.label} photo`} className="max-h-[70vh] w-full rounded-md object-contain" />
          ) : null}
          {active?.caption ? <p className="text-xs text-muted-foreground">{active.caption}</p> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
