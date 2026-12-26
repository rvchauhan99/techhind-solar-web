"use client";

import { useEffect, useState } from "react";
import { unwrap } from "@/lib/apiUnwrap";
import { getApiErrorMessage } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";

const NOTHING = { key: "", preview: null, error: "" };

/**
 * Live salary calculation. The rules live on the server only: this sends what was typed and
 * returns the worked-out salary. Pass null to switch it off.
 */
export default function useSalaryPreview(body) {
  const key = body ? JSON.stringify(body) : "";
  const [state, setState] = useState(NOTHING);

  useEffect(() => {
    if (!key) {
      setState(NOTHING);
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const preview = unwrap(await hrmsService.previewEmployeeAnnexure(JSON.parse(key)));
        if (!cancelled) setState({ key, preview, error: preview?.error || "" });
      } catch (err) {
        const error = getApiErrorMessage(err, "The salary could not be calculated");
        if (!cancelled) setState({ key, preview: null, error });
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key]);

  const pending = key !== state.key;
  return { preview: key ? state.preview : null, error: pending ? "" : state.error, pending };
}
