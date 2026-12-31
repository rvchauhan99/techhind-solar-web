"use client";

import { useEffect } from "react";
import { getLast6Months, isLast6Months, LAST_6_MONTHS_RANGE } from "@/utils/lastSixMonths";

/** First-visit query for `ListingMemory`: the last 6 months on the given date filter. */
export function getLast6MonthsQuery(fromKey, toKey) {
  const { from, to } = getLast6Months();
  return new URLSearchParams({ [fromKey]: from, [toKey]: to, range: LAST_6_MONTHS_RANGE }).toString();
}

/**
 * Keeps the automatic window current: when the listing opens with a window remembered from an
 * earlier day it is moved up to today. Dates picked by the user are left alone.
 * The page must have `range` in its filterKeys and must not send it to the API.
 */
export function useLast6MonthsRange({ filters, setFilters, fromKey, toKey }) {
  useEffect(() => {
    if (!filters.range) return;
    // Dates changed since (e.g. in a column filter): they belong to the user now.
    if (filters.range === LAST_6_MONTHS_RANGE && !isLast6Months(filters[fromKey], filters[toKey])) {
      setFilters({ range: "" }, false);
      return;
    }
    const { from, to } = getLast6Months();
    if (filters[fromKey] === from && filters[toKey] === to) return;
    setFilters({ [fromKey]: from, [toKey]: to, range: LAST_6_MONTHS_RANGE }, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
