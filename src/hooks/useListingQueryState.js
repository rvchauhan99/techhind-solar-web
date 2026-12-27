"use client";

import { useCallback, useMemo, useRef } from "react";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { buildListReturnTo } from "@/utils/listNavigation";
import { saveListingQuery } from "@/utils/listingMemory";

/**
 * Parse a string as integer; return defaultVal if invalid or missing.
 */
function parseIntSafe(str, defaultVal) {
  if (str == null || str === "") return defaultVal;
  const n = parseInt(str, 10);
  return Number.isNaN(n) ? defaultVal : n;
}

/**
 * URL-driven listing state: page, limit, q, sortBy, sortOrder, and configurable filters.
 * Use with Next.js useSearchParams + useRouter.replace so filters are shareable and back/forward work.
 *
 * @param {Object} options
 * @param {number} [options.defaultLimit=10]
 * @param {string[]} [options.filterKeys=[]] - e.g. ['status', 'date_from', 'date_to', 'supplier_id']
 * @param {boolean} [options.remember=false] - keep the query for this tab; use inside <ListingMemory>.
 *   Setters called one after another then build on each other instead of on the old URL.
 * @param {string[]} [options.keepOnClear=[]] - params that clearFilters leaves alone, e.g. ['view']
 * Default sort order is "desc" (newest / highest id first) so listing pages show last records first.
 * @returns {Object} { page, limit, q, sortBy, sortOrder, filters, setPage, setLimit, setQ, setFilters, setSort, listReturnTo }
 */
export function useListingQueryState({
  defaultLimit = 10,
  filterKeys = [],
  remember = false,
  keepOnClear = [],
} = {}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  /** Newest query, including a router.replace that has not reached searchParams yet. */
  const latestRef = useRef({ source: null, query: "" });
  if (latestRef.current.source !== searchParams) {
    latestRef.current = { source: searchParams, query: searchParams?.toString() ?? "" };
  }
  const currentParams = useCallback(
    () => new URLSearchParams(remember ? latestRef.current.query : searchParams?.toString() ?? ""),
    [remember, searchParams]
  );

  /** Put the query in the URL. Returns false when nothing changed. */
  const commit = useCallback(
    (next) => {
      const query = next.toString();
      const changed = query !== currentParams().toString();
      if (remember) {
        latestRef.current.query = query;
        saveListingQuery(pathname, query);
      }
      router.replace(`${pathname}${query ? `?${query}` : ""}`);
      return changed;
    },
    [currentParams, pathname, remember, router]
  );

  const page = parseIntSafe(searchParams.get("page"), 1);
  const limit = parseIntSafe(searchParams.get("limit"), defaultLimit);
  const q = searchParams.get("q") ?? "";
  const sortBy = searchParams.get("sortBy") ?? "";
  const sortOrder = searchParams.get("sortOrder") ?? "desc";

  const filters = useMemo(() => {
    const f = {};
    filterKeys.forEach((key) => {
      f[key] = searchParams.get(key) ?? "";
    });
    return f;
  }, [filterKeys.join(","), searchParams]);

  /** Encoded path+query for ?returnTo= so forms can restore this listing state. */
  const listReturnTo = useMemo(
    () => buildListReturnTo(pathname, searchParams),
    [pathname, searchParams]
  );

  const buildSearchParams = useCallback(
    (updates) => {
      const next = currentParams();
      Object.entries(updates).forEach(([key, value]) => {
        if (value === "" || value == null) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      });
      return next;
    },
    [currentParams]
  );

  const setPage = useCallback(
    (p) => {
      const next = buildSearchParams({ page: p <= 1 ? undefined : String(p) });
      return commit(next);
    },
    [commit, buildSearchParams]
  );

  const setLimit = useCallback(
    (l) => {
      const nextLimit = Number(l);
      if (nextLimit === limit) return;
      const next = buildSearchParams({ limit: String(l), page: undefined });
      return commit(next);
    },
    [commit, buildSearchParams, limit]
  );

  const setQ = useCallback(
    (value) => {
      const next = buildSearchParams({ q: value || undefined, page: undefined });
      return commit(next);
    },
    [commit, buildSearchParams]
  );

  const setSort = useCallback(
    (by, order) => {
      const next = buildSearchParams({
        sortBy: by || undefined,
        sortOrder: order || undefined,
        page: undefined,
      });
      return commit(next);
    },
    [commit, buildSearchParams]
  );

  const setFilters = useCallback(
    (newFilters, resetPage = true) => {
      const next = currentParams();
      if (resetPage) next.delete("page");
      Object.entries(newFilters).forEach(([key, raw]) => {
        const value = Array.isArray(raw) ? raw.join(",") : raw;
        if (value === "" || value == null) next.delete(key);
        else next.set(key, String(value));
      });
      // Ensure listing params are preserved (in case they were missing from newFilters)
      if (next.get("limit") == null && limit != null) next.set("limit", String(limit));
      const hasQInUpdates = Object.prototype.hasOwnProperty.call(newFilters || {}, "q");
      if (next.get("q") == null && !hasQInUpdates && q != null && q !== "") next.set("q", q);
      if (next.get("sortBy") == null && sortBy) next.set("sortBy", sortBy);
      if (next.get("sortOrder") == null && sortOrder) next.set("sortOrder", sortOrder);
      return commit(next);
    },
    [commit, currentParams, limit, q, sortBy, sortOrder]
  );

  const setFilter = useCallback(
    (key, value) => {
      const nextFilters = { ...filters, [key]: value };
      setFilters(nextFilters);
    },
    [filters, setFilters]
  );

  const clearFilters = useCallback(
    (options) => {
      const keepQuickSearch =
        options == null ||
        (typeof options === "object" && options.keepQuickSearch !== false);
      const next = new URLSearchParams();
      next.set("limit", String(limit));
      if (keepQuickSearch && q) next.set("q", q);
      if (sortBy) next.set("sortBy", sortBy);
      if (sortOrder) next.set("sortOrder", sortOrder);
      const current = currentParams();
      keepOnClear.forEach((key) => {
        if (current.get(key)) next.set(key, current.get(key));
      });
      return commit(next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commit, currentParams, limit, q, sortBy, sortOrder, keepOnClear.join(",")]
  );

  return {
    page,
    limit,
    q,
    sortBy: sortBy || null,
    sortOrder: sortOrder || "desc",
    filters,
    setPage,
    setLimit,
    setQ,
    setFilters,
    setFilter,
    setSort,
    clearFilters,
    listReturnTo,
    pathname,
  };
}

export default useListingQueryState;
