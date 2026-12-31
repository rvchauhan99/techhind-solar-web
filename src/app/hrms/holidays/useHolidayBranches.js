"use client";

import { useEffect, useState } from "react";
import { unwrap } from "@/lib/apiUnwrap";
import { toastErrorFromApi } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";

/** Branches with their state, for the holiday form, import and filter. */
export default function useHolidayBranches() {
  const [branches, setBranches] = useState([]);
  useEffect(() => {
    let cancelled = false;
    hrmsService
      .getHolidayMeta()
      .then((res) => !cancelled && setBranches(unwrap(res)?.branches || []))
      .catch((err) => !cancelled && toastErrorFromApi(err, "Could not load branches"));
    return () => {
      cancelled = true;
    };
  }, []);
  return branches;
}
