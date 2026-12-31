"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import {
  IconPlus,
  IconChartPie,
  IconLayoutKanban,
  IconList,
  IconUserPlus,
  IconDownload,
  IconUpload,
} from "@tabler/icons-react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import LeadListFilterPanel from "@/components/common/LeadListFilterPanel";
import ListingMemory from "@/components/common/ListingMemory";
import { useListingQueryState } from "@/hooks/useListingQueryState";
import { getLast6MonthsQuery, useLast6MonthsRange } from "@/hooks/useLast6MonthsRange";
import ListView from "./ListView";
import KanbanBoard from "./KanbanBoard";
import b2bLeadService from "@/services/b2bLeadService";
import Input from "@/components/common/Input";
import {
  B2B_STATUS_OPTIONS,
  B2B_PRIORITY_OPTIONS,
  B2B_LEAD_FILTER_KEYS,
} from "./b2bLeadFilterOptions";
import { toast } from "sonner";

import { usePageHeader } from "@/components/layout/nav/NavContext";
const PAGE_QUERY_KEYS = ["view", "range", ...B2B_LEAD_FILTER_KEYS];
const getFirstVisitQuery = () => getLast6MonthsQuery("created_from", "created_to");

function B2bLeadsPageInner() {
  // Title lives in the global top bar (breadcrumb).
  usePageHeader({ title: "B2B Leads" });
  const router = useRouter();
  // View and filters live in the URL, shared by Kanban and List.
  const { q, filters: urlFilters, setFilters, clearFilters } = useListingQueryState({
    defaultLimit: 25,
    filterKeys: PAGE_QUERY_KEYS,
    remember: true,
    keepOnClear: ["view"],
  });
  const view = urlFilters.view === "list" ? "list" : "kanban";
  const filters = useMemo(() => {
    const values = { ...urlFilters, q };
    delete values.view;
    delete values.range;
    return values;
  }, [urlFilters, q]);
  useLast6MonthsRange({
    filters: urlFilters,
    setFilters,
    fromKey: "created_from",
    toKey: "created_to",
  });
  const [reloadKey, setReloadKey] = useState(0);
  const [extraDraft, setExtraDraft] = useState({ company_name: "", city: "" });
  const [exporting, setExporting] = useState(false);

  const buildApiFilters = useCallback((filters = {}) => {
    const result = {};
    Object.entries(filters || {}).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        const cleaned = value
          .map((v) => String(v).trim())
          .filter((v) => v !== "");
        if (cleaned.length) {
          result[key] = cleaned.join(",");
        }
      } else if (value != null && String(value).trim() !== "") {
        result[key] = value;
      }
    });
    return result;
  }, []);

  /** Applied filters in API shape; the board fetches each column (20 at a time) with these. */
  const listApiFilters = useMemo(() => buildApiFilters(filters), [filters, buildApiFilters]);

  useEffect(() => {
    setExtraDraft({
      company_name: filters.company_name || "",
      city: filters.city || "",
    });
  }, [filters.company_name, filters.city]);

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const blob = await b2bLeadService.exportB2bLeads(listApiFilters);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `b2b-leads-${new Date().toISOString().split("T")[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Export completed");
    } catch (err) {
      toast.error(err?.response?.data?.message || err.message || "Export failed");
    } finally {
      setExporting(false);
    }
  }, [listApiFilters]);

  const extraFields = (
    <>
      <Input
        name="company_name"
        label="Company Name"
        placeholder="Company name"
        value={extraDraft.company_name}
        onChange={(e) =>
          setExtraDraft((prev) => ({ ...prev, company_name: e.target.value }))
        }
      />
      <Input
        name="city"
        label="City"
        placeholder="City"
        value={extraDraft.city}
        onChange={(e) => setExtraDraft((prev) => ({ ...prev, city: e.target.value }))}
      />
    </>
  );

  return (
    <ProtectedRoute>
      <div className="flex h-full flex-col overflow-hidden">
        <div className="mb-2 flex shrink-0 flex-wrap items-center justify-end gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="default"
              onClick={() => router.push("/b2b-leads/add")}
            >
              <IconPlus className="mr-2 size-4" />
              Add Lead
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push("/b2b-leads/assign")}
            >
              <IconUserPlus className="mr-2 size-4" />
              Assign Leads
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push("/b2b-leads/upload")}
            >
              <IconUpload className="mr-2 size-4" />
              Import Leads
            </Button>
            <Button
              variant="outline"
              onClick={handleExport}
              disabled={exporting}
            >
              <IconDownload className="mr-2 size-4" />
              {exporting ? "Exporting…" : "Export"}
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push("/b2b-leads/analysis")}
            >
              <IconChartPie className="mr-2 size-4" />
              Analysis
            </Button>
            <Button
              variant="secondary"
              onClick={() => setFilters({ view: view === "kanban" ? "list" : "kanban" })}
            >
              {view === "kanban" ? (
                <>
                  <IconList className="mr-2 size-4" />
                  List View
                </>
              ) : (
                <>
                  <IconLayoutKanban className="mr-2 size-4" />
                  Kanban View
                </>
              )}
            </Button>
          </div>
        </div>
        <div className="shrink-0">
          <LeadListFilterPanel
            values={filters}
            onApply={(v) => {
              const sameDates =
                (v.created_from || "") === urlFilters.created_from &&
                (v.created_to || "") === urlFilters.created_to;
              const changed = setFilters({
                ...v,
                range: sameDates ? urlFilters.range : "",
                company_name: extraDraft.company_name,
                city: extraDraft.city,
              });
              // Same filters applied again: reload the data.
              if (!changed) setReloadKey((k) => k + 1);
            }}
            onClear={() => {
              setExtraDraft({ company_name: "", city: "" });
              clearFilters({ keepQuickSearch: false });
            }}
            defaultOpen={false}
            hideFields={["customer_name", "branch_id"]}
            statusOptions={B2B_STATUS_OPTIONS}
            priorityOptions={B2B_PRIORITY_OPTIONS}
            extraFields={extraFields}
          />
        </div>
        <div className="min-h-0 flex-1 overflow-hidden pb-10">
          {view === "kanban" ? (
            <KanbanBoard filters={listApiFilters} reloadKey={reloadKey} />
          ) : (
            <ListView filterParams={listApiFilters} reloadKey={reloadKey} />
          )}
        </div>
      </div>
    </ProtectedRoute>
  );
}

export default function B2bLeadsPage() {
  return (
    <ListingMemory path="/b2b-leads" getDefaultQuery={getFirstVisitQuery}>
      <B2bLeadsPageInner />
    </ListingMemory>
  );
}
