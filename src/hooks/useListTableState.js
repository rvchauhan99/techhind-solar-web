"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { readListingState, saveListingState } from "@/utils/listingMemory";

const positiveOr = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

/** Saved state on top of the defaults; filters the page no longer has are dropped. */
function restore(defaults, saved) {
  if (!saved || typeof saved !== "object") return defaults;
  const filters = { ...defaults.filters };
  Object.keys(filters).forEach((k) => {
    if (saved.filters?.[k] != null) filters[k] = saved.filters[k];
  });
  return {
    page: positiveOr(saved.page, defaults.page),
    limit: positiveOr(saved.limit, defaults.limit),
    q: typeof saved.q === "string" ? saved.q : defaults.q,
    sortBy: saved.sortBy ?? defaults.sortBy,
    sortOrder: saved.sortOrder ?? defaults.sortOrder,
    filters,
  };
}

/** Only what differs from the defaults, so "this month" still moves on with the calendar. */
function changesFrom(defaults, state) {
  const changes = {};
  Object.keys(defaults).forEach((k) => {
    if (JSON.stringify(state[k]) !== JSON.stringify(defaults[k])) changes[k] = state[k];
  });
  return Object.keys(changes).length ? changes : null;
}

/**
 * Listing state kept outside the URL, with the same shape as `useListingQueryState`.
 *
 * Why this exists: HRMS list pages render in a layout with no <Suspense> boundary,
 * so `useSearchParams()` is not safe there. The state is remembered per listing for this
 * browser tab: opening a form, a record or another screen and coming back shows the same
 * page, filters, search and sorting. Filter changes go to page 1 so a narrowing filter
 * never strands the user on an out-of-range page.
 *
 * Use it only below HrmsLayout (or another gate that renders on the client), because the
 * first render reads sessionStorage.
 *
 * @param {Object} [options]
 * @param {string} [options.name=""]      Needed when one page has more than one listing
 * @param {number} [options.defaultLimit=20]
 * @param {Object} [options.filters={}]   Initial column-filter values keyed by filter key
 * @param {string|null} [options.sortBy=null]
 * @param {string} [options.sortOrder="desc"]
 * @returns {Object} state, setters and `tableProps` to spread on <PaginatedTable>
 */
export function useListTableState({
  name = "",
  defaultLimit = 20,
  filters: initialFilters = {},
  sortBy: initialSortBy = null,
  sortOrder: initialSortOrder = "desc",
} = {}) {
  const pathname = usePathname();
  const [key] = useState(() => (name ? `${pathname}#${name}` : pathname));
  const [defaults] = useState(() => ({
    page: 1, // 1-based
    limit: defaultLimit,
    q: "",
    sortBy: initialSortBy,
    sortOrder: initialSortOrder,
    filters: { ...initialFilters },
  }));
  const [state, setState] = useState(() => restore(defaults, readListingState(key)));

  useEffect(() => {
    saveListingState(key, changesFrom(defaults, state));
  }, [key, defaults, state]);

  const setPage = useCallback((p) => {
    setState((prev) => ({ ...prev, page: positiveOr(p, 1) }));
  }, []);

  const setLimit = useCallback(
    (l) => setState((prev) => ({ ...prev, limit: positiveOr(l, defaults.limit), page: 1 })),
    [defaults]
  );

  const setQ = useCallback((value) => {
    const q = value == null ? "" : String(value);
    setState((prev) => (prev.q === q ? prev : { ...prev, q, page: 1 }));
  }, []);

  const setSort = useCallback((by, order) => {
    setState((prev) => ({ ...prev, sortBy: by || null, sortOrder: order || "desc", page: 1 }));
  }, []);

  /** Merge the given filters; like a state setter it also takes `(prev) => next`. */
  const setFilters = useCallback((next) => {
    setState((prev) => {
      const patch = typeof next === "function" ? next(prev.filters) : next;
      return { ...prev, filters: { ...prev.filters, ...(patch || {}) }, page: 1 };
    });
  }, []);

  const setFilter = useCallback(
    (k, value) => setFilters({ [k]: value == null ? "" : value }),
    [setFilters]
  );

  /** Clear all filters (or only the given keys) and return to page 1. */
  const clearFilters = useCallback(
    (keys) =>
      setFilters((prev) =>
        Object.fromEntries((Array.isArray(keys) ? keys : Object.keys(prev)).map((k) => [k, ""]))
      ),
    [setFilters]
  );

  /** Step back when the remembered page no longer exists, e.g. its last row was deleted. */
  const fitPage = useCallback((total) => {
    if (!total) return;
    setState((prev) => {
      const last = Math.ceil(total / prev.limit);
      return prev.page > last ? { ...prev, page: last } : prev;
    });
  }, []);

  const { page, limit, q, sortBy, sortOrder, filters } = state;

  const activeFilterCount = useMemo(
    () =>
      Object.entries(filters).filter(
        ([k, v]) => !k.endsWith("_op") && v != null && String(v).trim() !== ""
      ).length,
    [filters]
  );

  const tableProps = {
    page,
    limit,
    sortBy,
    sortOrder,
    onPageChange: (zeroBased) => setPage(zeroBased + 1),
    onRowsPerPageChange: setLimit,
    onSortChange: setSort,
    onTotalChange: fitPage,
  };

  return {
    page,
    limit,
    q,
    sortBy,
    sortOrder,
    filters,
    activeFilterCount,
    setPage,
    setLimit,
    setQ,
    setSort,
    setFilter,
    setFilters,
    clearFilters,
    fitPage,
    tableProps,
  };
}

/** A single remembered choice of a listing page, e.g. the open tab. */
export function useRememberedChoice(name, defaultValue) {
  const pathname = usePathname();
  const [key] = useState(() => `${pathname}#${name}`);
  const [value, setValue] = useState(() => readListingState(key) ?? defaultValue);

  useEffect(() => {
    saveListingState(key, value === defaultValue ? null : value);
  }, [key, value, defaultValue]);

  return [value, setValue];
}

export default useListTableState;
