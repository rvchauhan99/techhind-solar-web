"use client";

import { useEffect, useRef, useState } from "react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import { IconFilter, IconChevronDown, IconChevronUp } from "@tabler/icons-react";
import { Badge } from "@/components/ui/badge";
import { FilterChips, FilterResetIcon, FilterDrawerFooter } from "@/components/common/FilterCardParts";
import DateField from "@/components/common/DateField";
import Input from "@/components/common/Input";
import AutocompleteField from "@/components/common/AutocompleteField";
import OrderListQuickSearch from "@/components/common/OrderListQuickSearch";
import { getReferenceOptionsSearch } from "@/services/mastersService";
import DocumentAuditTable from "./components/DocumentAuditTable";

import { usePageHeader } from "@/components/layout/nav/NavContext";
const INITIAL_FILTERS = {
  start_date: "",
  end_date: "",
  // Opens on pending so the list total matches the sidebar "needs action" badge.
  status: ["pending"],
  order_number: "",
  customer_name: "",
  doc_type: "",
  search: "",
};

const STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const FILTER_LABELS = {
  start_date: "Date From",
  end_date: "Date To",
  status: "Status",
  order_number: "Order #",
  customer_name: "Customer",
  doc_type: "Doc Type",
  search: "Search",
};

function countActive(f) {
  if (!f) return 0;
  return Object.values(f).filter((v) => v != null && v !== "" && !(Array.isArray(v) && v.length === 0))
    .length;
}

function getChips(filters) {
  return Object.entries(filters)
    .filter(([, v]) => v != null && v !== "" && !(Array.isArray(v) && v.length === 0))
    .map(([key, value]) => ({
      key,
      label: FILTER_LABELS[key] || key,
      value:
        key === "status"
          ? (Array.isArray(value) ? value : [value])
              .map((s) => STATUS_OPTIONS.find((o) => o.value === s)?.label || s)
              .join(", ")
          : String(value),
    }));
}

export default function DocumentAuditPage() {
  // Title lives in the global top bar (breadcrumb).
  usePageHeader({ title: "Document Audit" });
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const [refreshKey, setRefreshKey] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const searchFeedbackTimerRef = useRef(null);

  const activeCount = countActive(appliedFilters);
  const chips = getChips(appliedFilters);

  const setField = (key, value) => setFilters((prev) => ({ ...prev, [key]: value }));
  const apply = (override) => {
    const f = override ?? filters;
    setAppliedFilters(f);
    setRefreshKey((k) => k + 1);
  };
  const reset = () => {
    setFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
    setRefreshKey((k) => k + 1);
  };
  const handleQuickSearchChange = (value) => {
    const nextSearch = value ?? "";
    setQuickSearch(nextSearch);
    setIsSearching(true);
    if (searchFeedbackTimerRef.current) clearTimeout(searchFeedbackTimerRef.current);
    searchFeedbackTimerRef.current = setTimeout(() => setIsSearching(false), 500);

    setFilters((prev) => {
      const next = { ...prev, search: nextSearch };
      setAppliedFilters(next);
      setRefreshKey((k) => k + 1);
      return next;
    });
  };
  const removeChip = (key) => {
    // Removing the status chip clears it (all statuses) instead of snapping back to the pending default.
    const next = { ...appliedFilters, [key]: key === "status" ? null : INITIAL_FILTERS[key] };
    setFilters(next);
    setAppliedFilters(next);
    setRefreshKey((k) => k + 1);
  };

  useEffect(() => {
    setQuickSearch(filters.search || "");
  }, [filters.search]);

  useEffect(() => {
    return () => {
      if (searchFeedbackTimerRef.current) clearTimeout(searchFeedbackTimerRef.current);
    };
  }, []);

  return (
    <ProtectedRoute>
      <div className="min-h-full bg-slate-50 text-slate-900 font-sans">
        <div className="mx-auto max-w-[1440px] px-3 py-2 space-y-2">
          <div className="rounded-xl shadow-sm border border-slate-200 bg-white overflow-visible">
            <div className="flex flex-col sm:flex-row items-center gap-2 px-2.5 py-1.5">
              <button
                onClick={() => setFiltersOpen((o) => !o)}
                className="flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-slate-50 transition-colors rounded-lg border border-slate-200 focus:outline-none shrink-0 w-full sm:w-auto"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <IconFilter size={12} /> Advanced Filters
                  {activeCount > 0 && (
                    <Badge variant="secondary" className="text-[10px] h-4 px-1">
                      {activeCount}
                    </Badge>
                  )}
                </span>
                {filtersOpen ? (
                  <IconChevronUp size={13} className="text-slate-400" />
                ) : (
                  <IconChevronDown size={13} className="text-slate-400" />
                )}
              </button>
              <FilterChips chips={chips} onRemove={removeChip} />
              <OrderListQuickSearch
                value={quickSearch}
                onValueChange={handleQuickSearchChange}
                isSearching={isSearching}
                placeholder="Quick Search (Order/Customer/Doc Type/Keyword)"
                className="w-full sm:w-[320px] sm:ml-auto"
              />
              <FilterResetIcon show={activeCount > 0} onReset={reset} />
            </div>

            {filtersOpen && (
              <div className="border-t border-slate-100 px-2.5 py-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-1.5">
                <DateField
                  label="Date From"
                  name="start_date"
                  value={filters.start_date || ""}
                  onChange={(e) => setField("start_date", e.target.value || null)}
                />
                <DateField
                  label="Date To"
                  name="end_date"
                  value={filters.end_date || ""}
                  onChange={(e) => setField("end_date", e.target.value || null)}
                />
                <AutocompleteField
                  usePortal
                  name="status"
                  label="Status"
                  multiple
                  options={STATUS_OPTIONS}
                  getOptionLabel={(o) => o?.label ?? o?.value ?? ""}
                  value={(Array.isArray(filters.status) ? filters.status : [])
                    .map((v) => STATUS_OPTIONS.find((s) => s.value === v))
                    .filter(Boolean)}
                  onChange={(e, v) => setField("status", v?.length ? v.map((o) => o.value) : null)}
                  placeholder="All Statuses"
                />
                <Input
                  name="order_number"
                  label="Order Number"
                  value={filters.order_number || ""}
                  onChange={(e) => setField("order_number", e.target.value || null)}
                />
                <Input
                  name="customer_name"
                  label="Customer Name"
                  value={filters.customer_name || ""}
                  onChange={(e) => setField("customer_name", e.target.value || null)}
                />
                <AutocompleteField
                  usePortal
                  name="doc_type"
                  label="Document Type"
                  asyncLoadOptions={(q) =>
                    getReferenceOptionsSearch("order_document_type.model", { q, limit: 20 })
                  }
                  referenceModel="order_document_type.model"
                  getOptionLabel={(o) => o?.type ?? o?.label ?? ""}
                  value={filters.doc_type ? { type: filters.doc_type } : null}
                  onChange={(e, v) => setField("doc_type", v?.type ?? v?.label ?? null)}
                  placeholder="Search doc type..."
                />
                <Input
                  name="search"
                  label="Keyword Search"
                  value={filters.search || ""}
                  onChange={(e) => setField("search", e.target.value || null)}
                />
              </div>
              <FilterDrawerFooter onReset={reset} onApply={() => { apply(); setFiltersOpen(false); }} />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm">
            <DocumentAuditTable key={refreshKey} filterParams={appliedFilters} />
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
