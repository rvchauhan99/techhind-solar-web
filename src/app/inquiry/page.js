"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import KanbanBoard from "./KanbanBoard";
import ListView from "./ListView";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import CsvImportDialog from "@/components/common/CsvImportDialog";
import ListingMemory from "@/components/common/ListingMemory";
import { useListingQueryState } from "@/hooks/useListingQueryState";
import { getLast6MonthsQuery, useLast6MonthsRange } from "@/hooks/useLast6MonthsRange";
import { useRouter } from "next/navigation";
import inquiryService from "@/services/inquiryService";
import { useAuth } from "@/hooks/useAuth";
import {
  IconPlus,
  IconFileDescription,
  IconList,
  IconChecklist,
  IconLayoutKanban,
  IconBan,
  IconDownload,
  IconChartPie,
} from "@tabler/icons-react";
import Container from "@/components/container";
import InquiryFilterPanel, { INQUIRY_FILTER_KEYS } from "@/components/common/InquiryFilterPanel";

import { usePageHeader } from "@/components/layout/nav/NavContext";
const INQUIRY_IMPORT_GUIDELINES = [
  "Download the sample CSV and fill required columns (Customer Name, Mobile Number, Date of Inquiry). Dates accept DD/MM/YYYY, DD-MM-YYYY, or YYYY-MM-DD.",
  "Upload the full file — valid rows are saved immediately; failed rows appear in the table below.",
  "If any rows fail: download Error CSV, fix only those rows, then upload that file again (do not re-upload already created rows).",
];

/** Everything of this page that is kept in the URL; `q` is handled by the hook itself. */
const PAGE_QUERY_KEYS = [
  "view",
  "range",
  "is_dead",
  ...INQUIRY_FILTER_KEYS.filter((k) => k !== "q"),
  // Set by the Analysis page links.
  "next_reminder_date_from",
  "next_reminder_date_to",
];

const getFirstVisitQuery = () => getLast6MonthsQuery("date_of_inquiry_from", "date_of_inquiry_to");

function InquiryPageInner() {
  // Title lives in the global top bar (breadcrumb).
  usePageHeader({ title: "Inquiry" });
  const { modulePermissions, currentModuleId } = useAuth();
  const currentPerm = modulePermissions?.[currentModuleId] || {
    can_create: false,
    can_read: false,
    can_update: false,
    can_delete: false,
  };

  const [reloadTrigger, setReloadTrigger] = useState(0);
  const [showAssignment, setShowAssignment] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const router = useRouter();

  // --- Advanced Filter Panel state ---
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);

  // View, Dead Inquiry and filters live in the URL, shared by Kanban and List.
  const { q, filters, setFilters, clearFilters } = useListingQueryState({
    defaultLimit: 20,
    filterKeys: PAGE_QUERY_KEYS,
    remember: true,
    keepOnClear: ["view", "is_dead"],
  });
  useLast6MonthsRange({
    filters,
    setFilters,
    fromKey: "date_of_inquiry_from",
    toKey: "date_of_inquiry_to",
  });
  const showDeadOnly = filters.is_dead === "true";
  // Kanban has no Dead or Converted column, so links with those open the list.
  const view =
    filters.view ||
    (showDeadOnly || ["Converted", "all"].includes(filters.status) ? "list" : "kanban");
  const filterValues = useMemo(() => {
    const values = { ...filters, q };
    delete values.view;
    delete values.range;
    delete values.is_dead;
    return values;
  }, [filters, q]);

  // Build active filter params (strip empty values)
  const activeFilters = useCallback(() => {
    const result = {};
    Object.entries(filterValues).forEach(([k, v]) => {
      if (v != null && String(v).trim() !== "") result[k] = v;
    });
    return result;
  }, [filterValues]);

  // Allow add/import for anyone who has access to the Inquiry module.
  const canAccessInquiryModule = currentPerm.can_create || currentPerm.can_read;

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const blob = await inquiryService.exportInquiries({ is_dead: showDeadOnly, ...activeFilters() });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `inquiries-${new Date().toISOString().split("T")[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Export completed");
    } catch (error) {
      console.error("Export error:", error);
      toast.error(error.response?.data?.message || error.message || "Failed to export inquiries");
    } finally {
      setExporting(false);
    }
  }, [showDeadOnly, activeFilters]);

  /** Filters handed to the Kanban board; it fetches each column (20 at a time) with these. */
  const kanbanFilters = useMemo(
    () => ({ is_dead: showDeadOnly, ...activeFilters() }),
    [showDeadOnly, activeFilters]
  );

  /** Kanban reloads its columns itself; list view refetches through its own table state. */
  const handleRefreshInquiries = useCallback(async () => {
    setReloadTrigger((prev) => prev + 1);
  }, []);

  const handleFilterApply = useCallback((values) => {
    setFilterPanelOpen(false);
    const sameDates =
      (values.date_of_inquiry_from || "") === filters.date_of_inquiry_from &&
      (values.date_of_inquiry_to || "") === filters.date_of_inquiry_to;
    const changed = setFilters({ ...values, view, range: sameDates ? filters.range : "" });
    // Same filters applied again: reload the data.
    if (!changed) setReloadTrigger((prev) => prev + 1);
  }, [setFilters, view, filters.date_of_inquiry_from, filters.date_of_inquiry_to, filters.range]);

  const handleFilterClear = useCallback(() => {
    clearFilters({ keepQuickSearch: false });
  }, [clearFilters]);

  // Pin the view, so changing a filter in the list never jumps to Kanban.
  useEffect(() => {
    if (!filters.view && view === "list") setFilters({ view }, false);
  }, [filters.view, view, setFilters]);

  return (
    <ProtectedRoute>
      <div className="flex h-full flex-col overflow-hidden">
        <div className="mb-2 flex shrink-0 flex-wrap items-center justify-end gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canAccessInquiryModule && (
              <Button onClick={() => router.push("/inquiry/add")}>
                <IconPlus className="mr-2 size-4" />
                New Inquiry
              </Button>
            )}
            <Button
              variant="outline"
              onClick={() => router.push("/inquiry/analysis")}
            >
              <IconChartPie className="mr-2 size-4" />
              Analysis
            </Button>
            <Button
              variant="outline"
              onClick={handleExport}
              disabled={exporting}
            >
              <IconDownload className="mr-2 size-4" />
              {exporting ? "Exporting..." : "Export"}
            </Button>
            {canAccessInquiryModule && (
              <Button
                variant="outline"
                onClick={() => setImportDialogOpen(true)}
              >
                <IconFileDescription className="mr-2 size-4" />
                Import Inquiry
              </Button>
            )}
            <Button
              variant={showAssignment ? "default" : "outline"}
              onClick={() => {
                if (showAssignment) {
                  setShowAssignment(false);
                  return;
                }
                setFilters({ view: "list", is_dead: "" });
                setShowAssignment(true);
              }}
            >
              <IconChecklist className="mr-2 size-4" />
              Assign Inquiry
            </Button>
            <Button
              variant={showDeadOnly ? "destructive" : "outline"}
              onClick={() => {
                if (showDeadOnly) {
                  setFilters({ is_dead: "" });
                } else {
                  setFilters({ view: "list", is_dead: "true" });
                  setShowAssignment(false);
                }
              }}
            >
              <IconBan className="mr-2 size-4" />
              Dead Inquiry
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setFilters({ view: view === "kanban" ? "list" : "kanban", is_dead: "" });
                setShowAssignment(false);
              }}
            >
              {view === "kanban" ? (
                <>
                  <IconList className="mr-2 size-4" />
                  List
                </>
              ) : (
                <>
                  <IconLayoutKanban className="mr-2 size-4" />
                  Kanban
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Advanced Filter Panel */}
        <div className="shrink-0">
          <InquiryFilterPanel
            open={filterPanelOpen}
            onToggle={setFilterPanelOpen}
            values={filterValues}
            onApply={handleFilterApply}
            onClear={handleFilterClear}
          />
        </div>

        <div className="min-h-0 flex-1 overflow-hidden pb-10">
          {view === "kanban" ? (
            <KanbanBoard filters={kanbanFilters} reloadKey={reloadTrigger} />
          ) : (
            <ListView
              onRefresh={handleRefreshInquiries}
              showAssignment={showAssignment}
              onExitAssignment={() => setShowAssignment(false)}
              filterParams={{ is_dead: showDeadOnly, ...activeFilters() }}
            />
          )}
        </div>

        <CsvImportDialog
          open={importDialogOpen}
          onOpenChange={setImportDialogOpen}
          title="Import Inquiries"
          guidelines={INQUIRY_IMPORT_GUIDELINES}
          sampleFileName="inquiry-import-sample.csv"
          errorCsvFileName="inquiry-import-errors.csv"
          resultCsvFileName="inquiry-import-result.csv"
          onDownloadSample={() => inquiryService.downloadInquiryImportSample()}
          onUpload={async (file) => {
            const data = await inquiryService.uploadInquiryCsv(file);
            const payload = data?.result ?? data;
            return payload?.inserted != null || payload?.errors
              ? payload
              : (payload?.result ?? payload);
          }}
          onImportSuccess={() => {
            handleRefreshInquiries();
            setReloadTrigger((prev) => prev + 1);
          }}
        />
      </div>
    </ProtectedRoute>
  );
}

export default function InquiryPage() {
  return (
    <ListingMemory path="/inquiry" getDefaultQuery={getFirstVisitQuery}>
      <InquiryPageInner />
    </ListingMemory>
  );
}
