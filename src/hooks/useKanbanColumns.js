"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toastError } from "@/utils/toast";

/** Cards fetched per Kanban column on open and on every scroll-load. */
export const KANBAN_PAGE_SIZE = 20;
/** Distance (px) from the bottom of a column at which the next page is requested. */
export const KANBAN_LOAD_MORE_THRESHOLD_PX = 150;

export const emptyKanbanColumn = (loading = false) => ({
  items: [],
  page: 0,
  total: 0,
  hasMore: false,
  loading,
  loadingMore: false,
  failed: false,
  /** Optional per-column aggregates returned by `fetchPage` (e.g. total KW). */
  extra: null,
});

const buildInitialColumns = (columnKeys, loading) =>
  Object.fromEntries(columnKeys.map((k) => [k, emptyKanbanColumn(loading)]));

const isNearBottom = (el) =>
  el.clientHeight > 0 &&
  el.scrollTop + el.clientHeight >= el.scrollHeight - KANBAN_LOAD_MORE_THRESHOLD_PX;

/**
 * Per-column lazy loading for Kanban boards.
 *
 * - `columnKeys`: stable array of column ids (module constant).
 * - `fetchPage(colKey, page)`: resolves `{ items, total, pages, extra? }`, or `null`
 *   when the column must stay empty (e.g. excluded by the active filters).
 *   Always read the latest filters through a ref/closure; the hook keeps the newest function.
 * - `resetSignal`: change its identity (filters applied / cleared) to reload every column.
 *
 * Returns the column state plus helpers for scroll loading and targeted refresh.
 */
export default function useKanbanColumns({ columnKeys, fetchPage, resetSignal, errorMessage }) {
  const [cols, setCols] = useState(() => buildInitialColumns(columnKeys, true));

  const fetchPageRef = useRef(fetchPage);
  fetchPageRef.current = fetchPage;
  const colsRef = useRef(cols);
  colsRef.current = cols;
  /** Bumped on every full reset; responses from an older generation are dropped. */
  const generationRef = useRef(0);
  /** Per-column request token; only the newest request for a column may write state. */
  const tokenRef = useRef({});
  const inflightRef = useRef({});
  const columnElsRef = useRef({});

  const patchColumn = useCallback((colKey, patch) => {
    setCols((prev) => ({
      ...prev,
      [colKey]: { ...prev[colKey], ...(typeof patch === "function" ? patch(prev[colKey]) : patch) },
    }));
  }, []);

  /**
   * Fetch one page for a column.
   * page 1 replaces the column (`silent` keeps current cards visible meanwhile);
   * page > 1 appends with de-duplication by `id`.
   */
  const fetchColumn = useCallback(
    async (colKey, page, { silent = false } = {}) => {
      const isFirstPage = page === 1;
      if (!isFirstPage && inflightRef.current[colKey]) return;

      const generation = generationRef.current;
      const token = (tokenRef.current[colKey] || 0) + 1;
      tokenRef.current[colKey] = token;
      const isCurrent = () =>
        generation === generationRef.current && token === tokenRef.current[colKey];

      inflightRef.current[colKey] = true;
      if (isFirstPage) {
        if (!silent) patchColumn(colKey, { loading: true, failed: false });
      } else {
        patchColumn(colKey, { loadingMore: true, failed: false });
      }

      try {
        const result = await fetchPageRef.current(colKey, page);
        if (!isCurrent()) return;
        if (!result) {
          patchColumn(colKey, emptyKanbanColumn(false));
          return;
        }
        const { items = [], total = 0, pages = 0, extra = null } = result;
        patchColumn(colKey, (prev) => {
          let merged = items;
          if (!isFirstPage) {
            const seen = new Set(prev.items.map((l) => String(l.id)));
            merged = [...prev.items, ...items.filter((l) => !seen.has(String(l.id)))];
          }
          return {
            items: merged,
            page,
            total,
            hasMore: page < pages && items.length > 0,
            loading: false,
            loadingMore: false,
            failed: false,
            extra,
          };
        });
      } catch (err) {
        if (!isCurrent()) return;
        patchColumn(colKey, { loading: false, loadingMore: false, failed: true });
        toastError(
          err?.response?.data?.message || err?.message || errorMessage || "Failed to load leads"
        );
      } finally {
        if (isCurrent()) inflightRef.current[colKey] = false;
      }
    },
    [patchColumn, errorMessage]
  );

  /** Reload page 1 of the given columns (default: all) without blanking visible cards. */
  const refreshColumns = useCallback(
    (colKeys = columnKeys) =>
      Promise.all(
        Array.from(new Set(colKeys))
          .filter((k) => columnKeys.includes(k))
          .map((k) => fetchColumn(k, 1, { silent: true }))
      ),
    [fetchColumn, columnKeys]
  );

  // Initial open + filter apply/clear: reset every column and load its first page.
  useEffect(() => {
    generationRef.current += 1;
    inflightRef.current = {};
    setCols(buildInitialColumns(columnKeys, true));
    columnKeys.forEach((k) => fetchColumn(k, 1));
  }, [resetSignal, columnKeys, fetchColumn]);

  const loadMore = useCallback(
    (colKey) => {
      const col = colsRef.current[colKey];
      if (!col || col.loading || col.loadingMore || !col.hasMore) return;
      fetchColumn(colKey, col.page + 1);
    },
    [fetchColumn]
  );

  const handleColumnScroll = useCallback(
    (colKey, event) => {
      if (isNearBottom(event.currentTarget)) loadMore(colKey);
    },
    [loadMore]
  );

  /** Pass to the scroll container `ref` so short columns can auto-fill. */
  const bindColumnEl = useCallback((colKey, el) => {
    columnElsRef.current[colKey] = el;
  }, []);

  // If a column's cards do not fill its height there is nothing to scroll: pull the next page.
  useEffect(() => {
    columnKeys.forEach((k) => {
      const col = cols[k];
      const el = columnElsRef.current[k];
      if (!el || !col || col.loading || col.loadingMore || !col.hasMore || col.failed) return;
      if (isNearBottom(el)) fetchColumn(k, col.page + 1);
    });
  }, [cols, columnKeys, fetchColumn]);

  return { cols, setCols, refreshColumns, handleColumnScroll, bindColumnEl };
}
