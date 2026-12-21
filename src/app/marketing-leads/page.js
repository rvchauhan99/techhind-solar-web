"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import {
  IconPlus,
  IconUpload,
  IconPhoneCall,
  IconUserPlus,
  IconReport,
  IconChartPie,
  IconLayoutKanban,
  IconList,
  IconDownload,
} from "@tabler/icons-react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import LeadListFilterPanel from "@/components/common/LeadListFilterPanel";
import { getDefaultFilterLast30Days } from "@/components/common/LeadListFilterPanel";
import ListingMemory from "@/components/common/ListingMemory";
import { useListingQueryState } from "@/hooks/useListingQueryState";
import ListView from "./ListView";
import KanbanBoard from "./KanbanBoard";
import marketingLeadsService from "@/services/marketingLeadsService";
import { MARKETING_LEAD_FILTER_KEYS } from "./marketingLeadFilterKeys";
import { toast } from "sonner";

import { usePageHeader } from "@/components/layout/nav/NavContext";
const PAGE_QUERY_KEYS = ["view", "range", ...MARKETING_LEAD_FILTER_KEYS];
/** `range` value: the dates are the automatic last 30 days, not picked by the user. */
const LAST_30_DAYS = "last30";

function getFirstVisitQuery() {
  const { created_from, created_to } = getDefaultFilterLast30Days();
  return new URLSearchParams({ created_from, created_to, range: LAST_30_DAYS }).toString();
}

function MarketingLeadsPageInner() {
  // Title lives in the global top bar (breadcrumb).
  usePageHeader({ title: "Marketing Leads" });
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
  const [reloadKey, setReloadKey] = useState(0);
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

  /**
   * Applied filters in API shape. The board fetches each column (20 at a time)
   * with these; a new object identity (Apply / Clear) makes it reload every column.
   */
  const listApiFilters = useMemo(() => {
    const apiFilters = buildApiFilters(filters);
    const hasStatusFilter = Array.isArray(filters?.status)
      ? filters.status.length > 0
      : filters?.status != null && String(filters.status).trim() !== "";
    if (!hasStatusFilter && !apiFilters.not_status) {
      apiFilters.not_status = "junk";
    }
    return apiFilters;
  }, [filters, buildApiFilters]);

  // Remembered from an earlier day: move the automatic range up to today.
  useEffect(() => {
    if (urlFilters.range !== LAST_30_DAYS) return;
    const { created_from, created_to } = getDefaultFilterLast30Days();
    if (created_to !== urlFilters.created_to) setFilters({ created_from, created_to }, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleApply = useCallback(
    (values) => {
      const sameDates =
        (values.created_from || "") === urlFilters.created_from &&
        (values.created_to || "") === urlFilters.created_to;
      const changed = setFilters({ ...values, range: sameDates ? urlFilters.range : "" });
      // Same filters applied again: reload the data.
      if (!changed) setReloadKey((k) => k + 1);
    },
    [setFilters, urlFilters]
  );

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const blob = await marketingLeadsService.exportMarketingLeads(listApiFilters);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `marketing-leads-${new Date().toISOString().split("T")[0]}.xlsx`;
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

  return (
    <ProtectedRoute>
      <div className="flex h-full flex-col overflow-hidden">
        <div className="mb-2 flex shrink-0 flex-wrap items-center justify-end gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="default"
              onClick={() => router.push("/marketing-leads/add")}
            >
              <IconPlus className="mr-2 size-4" />
              Add Lead
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push("/marketing-leads/upload")}
            >
              <IconUpload className="mr-2 size-4" />
              Import Leads
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push("/marketing-leads/call-report")}
            >
              <IconPhoneCall className="mr-2 size-4" />
              Call Report
            </Button>
            <Button
              variant="outline"
              onClick={() => router.push("/marketing-leads/assign")}
            >
              <IconUserPlus className="mr-2 size-4" />
              Assign Leads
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
              onClick={() => router.push("/marketing-leads/analysis")}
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
            onApply={handleApply}
            onClear={() => clearFilters({ keepQuickSearch: false })}
            defaultOpen={false}
            showPipelineFilters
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


export default function MarketingLeadsPage() {
  return (
    <ListingMemory path="/marketing-leads" getDefaultQuery={getFirstVisitQuery}>
      <MarketingLeadsPageInner />
    </ListingMemory>
  );
}
