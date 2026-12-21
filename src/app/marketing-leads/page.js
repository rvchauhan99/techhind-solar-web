"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { useRouter, useSearchParams } from "next/navigation";
import {
  IconPlus,
  IconUpload,
  IconPhoneCall,
  IconUserPlus,
  IconReport,
  IconChartPie,
  IconLayoutKanban,
  IconList,
  IconHome,
  IconDownload,
} from "@tabler/icons-react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import LeadListFilterPanel from "@/components/common/LeadListFilterPanel";
import { EMPTY_VALUES, DEFAULT_FILTER_LAST_30_DAYS } from "@/components/common/LeadListFilterPanel";
import ListView from "./ListView";
import KanbanBoard from "./KanbanBoard";
import marketingLeadsService from "@/services/marketingLeadsService";
import { toast } from "sonner";

/** Filter keys persisted in the URL by ListView (useListingQueryState). */
const LIST_EXPORT_FILTER_KEYS = [
  "customer_name",
  "mobile_number",
  "branch_id",
  "inquiry_source_id",
  "status",
  "priority",
  "campaign_name",
  "campaign_id",
  "created_from",
  "created_to",
  "next_follow_up_from",
  "next_follow_up_to",
  "not_status",
  "assigned_to",
  "product_interest",
  "lead_segment",
];

export default function MarketingLeadsPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [view, setView] = useState(() => (searchParams.get("view") === "list" ? "list" : "kanban"));
  const [kanbanFilters, setKanbanFilters] = useState(DEFAULT_FILTER_LAST_30_DAYS);
  const [kanbanReloadKey, setKanbanReloadKey] = useState(0);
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
   * Applied Kanban filters in API shape. The board fetches each column (20 at a time)
   * with these; a new object identity (Apply / Clear) makes it reload every column.
   */
  const kanbanApiFilters = useMemo(() => {
    const apiFilters = buildApiFilters(kanbanFilters);
    const hasStatusFilter = Array.isArray(kanbanFilters?.status)
      ? kanbanFilters.status.length > 0
      : kanbanFilters?.status != null && String(kanbanFilters.status).trim() !== "";
    if (!hasStatusFilter && !apiFilters.not_status) {
      apiFilters.not_status = "junk";
    }
    return apiFilters;
  }, [kanbanFilters, buildApiFilters]);

  useEffect(() => {
    if (searchParams.get("view") === "list") {
      setView("list");
    }
  }, [searchParams]);

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      // Kanban filters live in state; list filters are URL params (useListingQueryState).
      const sourceFilters =
        view === "list"
          ? Object.fromEntries(
              LIST_EXPORT_FILTER_KEYS.map((key) => [key, searchParams.get(key) ?? ""])
            )
          : kanbanFilters;
      const filters = buildApiFilters(sourceFilters);
      if (view === "list") {
        const quickSearch = searchParams.get("q");
        if (quickSearch) filters.q = quickSearch;
      }
      const hasStatusFilter = Array.isArray(sourceFilters?.status)
        ? sourceFilters.status.length > 0
        : sourceFilters?.status != null && String(sourceFilters.status).trim() !== "";
      if (!hasStatusFilter && !filters.not_status) {
        filters.not_status = "junk";
      }
      const blob = await marketingLeadsService.exportMarketingLeads(filters);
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
  }, [view, searchParams, kanbanFilters, buildApiFilters]);

  return (
    <ProtectedRoute>
      <div className="flex h-full flex-col overflow-hidden">
        <div className="mb-4 flex shrink-0 flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold flex-1">Marketing Leads</h1>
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
              onClick={() =>
                setView((prev) => (prev === "kanban" ? "list" : "kanban"))
              }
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
            <Button
              variant="ghost"
              onClick={() => router.push("/home")}
            >
              <IconHome className="mr-2 size-4" />
              Home
            </Button>
          </div>
        </div>
        {view === "kanban" && (
          <div className="shrink-0">
            <LeadListFilterPanel
              values={kanbanFilters}
              onApply={(v) => {
                setKanbanFilters(v);
                setKanbanReloadKey((k) => k + 1);
              }}
              onClear={() => {
                setKanbanFilters(EMPTY_VALUES);
                setKanbanReloadKey((k) => k + 1);
              }}
              defaultOpen={false}
            />
          </div>
        )}
        <div className="min-h-0 flex-1 overflow-hidden pb-10">
          {view === "kanban" ? (
            <KanbanBoard filters={kanbanApiFilters} reloadKey={kanbanReloadKey} />
          ) : (
            <ListView />
          )}
        </div>
      </div>
    </ProtectedRoute>
  );
}

