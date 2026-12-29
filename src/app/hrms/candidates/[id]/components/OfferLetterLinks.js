"use client";

import { useState } from "react";
import { IconDownload } from "@tabler/icons-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { downloadBlob } from "@/utils/challanPrintUtils";
import { toastErrorFromApi } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";
import { fullName } from "../../candidateView";

/** Saves the PDF that `getPdf` returns. */
export function DownloadLetterButton({ candidate, getPdf, size = "sm", disabled }) {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      downloadBlob(await getPdf(), `Offer letter - ${fullName(candidate)}.pdf`);
    } catch (err) {
      toastErrorFromApi(err, "Offer letter was not downloaded");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button type="button" variant="outline" size={size} startIcon={<IconDownload />} loading={busy} disabled={disabled || busy} onClick={download}>
      Download offer letter
    </Button>
  );
}

/** Open and download the letter that was sent. A pasted link can only be opened. */
export default function OfferLetterLinks({ candidate }) {
  if (!candidate.offer_letter_url) return null;
  return (
    <>
      <a className={buttonVariants({ variant: "outline", size: "sm" })} href={candidate.offer_letter_url} target="_blank" rel="noopener noreferrer">
        Open offer letter
      </a>
      {candidate.offer_letter_is_link ? null : (
        <DownloadLetterButton candidate={candidate} getPdf={() => hrmsService.downloadCandidateOfferLetter(candidate.id)} />
      )}
    </>
  );
}
