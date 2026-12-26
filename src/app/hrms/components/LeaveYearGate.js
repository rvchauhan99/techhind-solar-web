"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import Loader from "@/components/common/Loader";
import { unwrap } from "@/lib/apiUnwrap";
import { getApiErrorMessage } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";

/**
 * Loads the company's leave years first, because a page's year filter starts on the running one.
 * children({ current, options, labelFor }) — years are strings, as the filters keep them.
 */
export default function LeaveYearGate({ children }) {
  const [years, setYears] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = unwrap(await hrmsService.getLeaveYears());
      const options = res.years.map((y) => ({ value: String(y.fyYear), label: y.label }));
      setYears({
        current: String(res.current),
        options,
        labelFor: (year) => options.find((o) => o.value === String(year))?.label || String(year ?? "—"),
      });
    } catch (err) {
      setError(getApiErrorMessage(err, "Leave years could not be loaded"));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (years) return children(years);
  return (
    <div className="flex min-h-[240px] flex-col items-center justify-center gap-3">
      {error ? (
        <>
          <p className="text-sm text-destructive">{error}</p>
          <Button size="sm" variant="outline" onClick={load}>Try again</Button>
        </>
      ) : (
        <Loader />
      )}
    </div>
  );
}
