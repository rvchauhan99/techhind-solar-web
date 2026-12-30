"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { IconBrandWhatsapp, IconFileText, IconTrash, IconUsers } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import ListingPageContainer from "@/components/common/ListingPageContainer";
import PaginatedTable from "@/components/common/PaginatedTable";
import EmptyState from "@/components/common/EmptyState";
import useListTableState, { useRememberedChoice } from "@/hooks/useListTableState";
import useModulePermission from "@/hooks/useModulePermission";
import { unwrap } from "@/lib/apiUnwrap";
import { cn } from "@/lib/utils";
import { toastSuccess, toastErrorFromApi, toastInfo } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";
import CandidateFilterPanel from "./components/CandidateFilterPanel";
import { LATE_DAYS, STEP_TABS, formatDateTime, fullName, waitingText } from "./candidateView";
import { openWhatsApp } from "./whatsapp";

const MODULE_KEY = "hrms_candidates";

const EMPTY_FILTERS = { step: "open", group: "", position_id: "" };

/** Groups the recruitment dashboard opens (`presetListingFilters`). */
const DASHBOARD_GROUPS = {
  screening: "In screening",
  interview: "In interview",
  selected: "Selected, offered or joined",
  rejected: "Rejected",
};

const BAR = { done: "bg-[#00823b]", current: "bg-[#1b365d]", rejected: "bg-red-600", locked: "bg-slate-200" };

function Round2Skipped({ row, className }) {
  if (!row.round2_skipped_at) return null;
  return (
    <Badge variant="secondary" className={className} title={row.round2_skip_reason || undefined}>
      Round 2 skipped
    </Badge>
  );
}

function StepProgress({ row }) {
  const p = row.pipeline;
  return (
    <div className="min-w-[150px]">
      <div className="flex items-center gap-1.5 text-sm font-medium text-foreground">
        {p.status === "rejected" ? `Rejected at ${p.step_label}` : p.step_label}
        {p.status === "on_hold" ? <Badge variant="accent">On hold</Badge> : null}
      </div>
      <div className="mt-1 flex gap-0.5" aria-hidden>
        {p.steps.map((s) => (
          <span key={s.key} className={cn("h-1.5 flex-1 rounded-full", BAR[s.state])} />
        ))}
      </div>
      <Round2Skipped row={row} className="mt-1" />
    </div>
  );
}

function Waiting({ row }) {
  const days = row.pipeline.waiting_days;
  return (
    <span className={cn("whitespace-nowrap", days >= LATE_DAYS && "font-semibold text-[#a33d00]")}>
      {days == null ? "Closed" : waitingText(days)}
    </span>
  );
}

function HrmsCandidatesPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const perm = useModulePermission(MODULE_KEY);
  const fileRef = useRef(null);
  const [counts, setCounts] = useState(null);
  const list = useListTableState({ defaultLimit: 10, filters: EMPTY_FILTERS });
  const { q, setQ, setFilters, setFilter } = list;
  const { step, group, position_id: positionId } = list.filters;
  const setPositionId = useCallback((id) => setFilter("position_id", id), [setFilter]);
  const [ready, setReady] = useState(false);
  const [viewMode, setViewMode] = useRememberedChoice("view", "list");
  const [boardRows, setBoardRows] = useState([]);
  const [boardLoading, setBoardLoading] = useState(false);
  const [tableKey, setTableKey] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);

  const refreshCounts = useCallback(() => {
    hrmsService
      .getCandidatePipelineSummary()
      .then((res) => setCounts(unwrap(res)?.steps || null))
      .catch(() => setCounts(null));
  }, []);

  useEffect(() => refreshCounts(), [refreshCounts]);

  // A step in the address wins; a plain address shows the last list again.
  useEffect(() => {
    const tab = searchParams.get("step");
    if (STEP_TABS.some((t) => t.key === tab) && (group || tab !== step)) {
      setFilters({ group: "", step: tab });
    }
    setReady(true);
    // Only a new address may change the list, not a click that is still on its way to the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const pickStep = (key) => {
    setFilters({ group: "", step: key });
    router.replace(key === "open" ? "/hrms/candidates" : `/hrms/candidates?step=${key}`, { scroll: false });
  };

  const listParams = useMemo(
    () => ({
      search: q.trim() || undefined,
      position_id: positionId || undefined,
      ...(group ? { pipeline_kpi: group } : { step }),
    }),
    [q, positionId, group, step]
  );

  useEffect(() => {
    if (viewMode !== "board") return undefined;
    let alive = true;
    setBoardLoading(true);
    hrmsService
      .listCandidates({ page: 1, limit: 100, search: listParams.search, position_id: listParams.position_id, step: "open" })
      .then((res) => alive && setBoardRows(unwrap(res)?.data || []))
      .catch(() => alive && setBoardRows([]))
      .finally(() => alive && setBoardLoading(false));
    return () => {
      alive = false;
    };
  }, [viewMode, listParams.search, listParams.position_id, tableKey]);

  const fetcher = useCallback(
    async ({ page, limit }) => {
      const payload = unwrap(await hrmsService.listCandidates({ page, limit, ...listParams }));
      const rows = payload?.data || [];
      return { data: rows, meta: payload?.meta || { total: rows.length, page: 1, pages: 1, limit: limit || 20 } };
    },
    [listParams]
  );

  const onDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await hrmsService.deleteCandidate(deleteTarget.id);
      toastSuccess("Candidate deleted");
      setDeleteTarget(null);
      setTableKey((k) => k + 1);
      refreshCounts();
    } catch (err) {
      toastErrorFromApi(err, "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  const copyFormLink = async () => {
    try {
      const res = await hrmsService.getCandidateFormLink({
        site_url: typeof window !== "undefined" ? window.location.origin : undefined,
      });
      const payload = unwrap(res) || {};
      const url = payload.url || "";
      if (!url) throw new Error("No link returned");
      await navigator.clipboard.writeText(url);
      toastSuccess("Interview form link copied");
    } catch (err) {
      toastErrorFromApi(err, "Could not copy form link");
    }
  };

  const onImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImporting(true);
    try {
      const res = await hrmsService.importCandidatesFile(file);
      const payload = unwrap(res) || {};
      const ok = payload.success?.length || 0;
      const fail = payload.failed?.length || 0;
      toastSuccess(`Import done: ${ok} added, ${fail} failed`);
      if (fail) toastInfo("Check failed rows — usually missing position or duplicate contact");
      setTableKey((k) => k + 1);
      refreshCounts();
    } catch (err) {
      toastErrorFromApi(err, "Import failed");
    } finally {
      setImporting(false);
    }
  };

  const downloadTemplate = async () => {
    try {
      const blob = await hrmsService.downloadCandidateImportTemplate();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "candidate-pipeline-import-template.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toastErrorFromApi(err, "Template download failed");
    }
  };

  const columns = useMemo(
    () => [
      {
        field: "name",
        label: "Candidate",
        sortable: false,
        render: (row) => (
          <div className="min-w-[160px]">
            <button
              type="button"
              className="text-left font-medium text-foreground hover:underline"
              onClick={() => router.push(`/hrms/candidates/${row.id}`)}
            >
              {fullName(row)}
            </button>
            <div className="text-xs text-muted-foreground">{row.position_title || "No position"}</div>
          </div>
        ),
      },
      { field: "mobile", label: "Mobile", sortable: false, render: (row) => row.mobile || "—" },
      { field: "step", label: "Step", sortable: false, render: (row) => <StepProgress row={row} /> },
      { field: "waiting", label: "Waiting", sortable: false, render: (row) => <Waiting row={row} /> },
      {
        field: "next",
        label: "Next action",
        sortable: false,
        render: (row) => (
          <Button
            size="sm"
            variant={["open", "on_hold"].includes(row.pipeline.status) ? "default" : "outline"}
            onClick={() => router.push(`/hrms/candidates/${row.id}`)}
          >
            {row.pipeline.next_action.label}
          </Button>
        ),
      },
      {
        field: "interview_date",
        label: "Last interview",
        sortable: false,
        render: (row) => <span className="whitespace-nowrap">{formatDateTime(row.interview_date)}</span>,
      },
      { field: "reference", label: "Reference", sortable: false, render: (row) => row.reference || "—" },
      {
        field: "actions",
        label: "Actions",
        sortable: false,
        render: (row) => (
          <div className="flex items-center justify-end gap-0.5">
            {row.resume_url ? (
              <Button
                size="icon"
                variant="ghost"
                aria-label="Open resume"
                title="Open resume"
                onClick={() => window.open(row.resume_url, "_blank", "noopener,noreferrer")}
              >
                <IconFileText className="h-4 w-4" />
              </Button>
            ) : null}
            <Button size="icon" variant="ghost" aria-label="WhatsApp" title="WhatsApp" onClick={() => openWhatsApp(row)}>
              <IconBrandWhatsapp className="h-4 w-4 text-emerald-600" />
            </Button>
            {perm.can_delete && row.pipeline.status !== "joined" ? (
              <Button size="icon" variant="ghost" aria-label="Delete candidate" title="Delete" onClick={() => setDeleteTarget(row)}>
                <IconTrash className="h-4 w-4 text-destructive" />
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [perm.can_delete, router]
  );

  return (
    <ProtectedRoute>
      <ListingPageContainer
        title="Candidate Pipeline"
        subtitle="Each candidate moves one step at a time"
        secondaryButtonLabel="Direct Interview Form Link"
        onSecondaryClick={copyFormLink}
        sampleCsvButtonLabel={perm.can_create ? "Template" : undefined}
        onSampleCsvClick={perm.can_create ? downloadTemplate : undefined}
        importButtonLabel={perm.can_create ? (importing ? "Uploading…" : "Upload Excel") : undefined}
        onImportClick={perm.can_create ? () => fileRef.current?.click() : undefined}
        addButtonLabel={perm.can_create ? "Add Candidate" : undefined}
        onAddClick={perm.can_create ? () => router.push("/hrms/candidates/add") : undefined}
      >
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          onChange={onImportFile}
        />
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div role="group" aria-label="Filter by step" className="flex flex-wrap gap-1">
            {STEP_TABS.map((t) => {
              const on = viewMode === "list" && !group && step === t.key;
              return (
                <Button
                  key={t.key}
                  type="button"
                  size="sm"
                  variant={on ? "default" : "outline"}
                  aria-pressed={on}
                  onClick={() => {
                    setViewMode("list");
                    pickStep(t.key);
                  }}
                >
                  {t.label}
                  {counts ? <span className="tabular-nums">{counts[t.key] ?? 0}</span> : null}
                </Button>
              );
            })}
          </div>
          <div role="group" aria-label="View" className="flex gap-1">
            {["list", "board"].map((mode) => (
              <Button
                key={mode}
                type="button"
                size="sm"
                variant={viewMode === mode ? "default" : "outline"}
                aria-pressed={viewMode === mode}
                onClick={() => setViewMode(mode)}
              >
                {mode === "list" ? "List" : "Board"}
              </Button>
            ))}
          </div>
        </div>

        <CandidateFilterPanel
          positionId={positionId}
          search={q}
          onSearch={setQ}
          onPosition={setPositionId}
        />

        {group && viewMode === "list" ? (
          <p className="mb-2 flex flex-wrap items-center gap-2 text-sm">
            From the dashboard: <strong>{DASHBOARD_GROUPS[group]}</strong>
            <Button type="button" size="xs" variant="outline" onClick={() => pickStep("open")}>
              Clear
            </Button>
          </p>
        ) : null}

        {viewMode === "board" ? (
          <div className="flex min-h-[320px] flex-1 flex-col overflow-hidden">
            {boardLoading ? (
              <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">Loading board…</div>
            ) : (
              <div className="flex flex-1 gap-2 overflow-x-auto pb-2">
                {STEP_TABS.slice(1, 7).map((col) => {
                  const cards = boardRows.filter((row) => row.pipeline.step_key === col.key);
                  return (
                    <div key={col.key} className="flex min-w-[210px] flex-1 flex-col rounded-md border bg-muted/20">
                      <div className="border-b px-2 py-1.5 text-sm font-semibold text-[#1b365d]">
                        {col.label}
                        <span className="ml-1 font-normal text-muted-foreground">({cards.length})</span>
                      </div>
                      <div className="flex max-h-[calc(100vh-18rem)] flex-col gap-1.5 overflow-y-auto p-1.5">
                        {cards.length === 0 ? (
                          <p className="px-1 py-2 text-xs text-muted-foreground">No candidates</p>
                        ) : (
                          cards.map((row) => (
                            <button
                              key={row.id}
                              type="button"
                              className="rounded-md border bg-background p-2 text-left shadow-sm transition-colors hover:bg-muted/50"
                              onClick={() => router.push(`/hrms/candidates/${row.id}`)}
                            >
                              <span className="block text-sm font-medium text-foreground">{fullName(row)}</span>
                              <span className="block truncate text-xs text-muted-foreground">{row.position_title || "No position"}</span>
                              <Round2Skipped row={row} className="mt-1" />
                              <span className="mt-1 flex items-center justify-between gap-2 text-xs">
                                <span className="font-medium text-[#00823b]">{row.pipeline.next_action.label}</span>
                                <Waiting row={row} />
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div className="flex min-h-[320px] flex-1 flex-col">
            {ready ? (
              <PaginatedTable
                key={`${tableKey}-${JSON.stringify(listParams)}`}
                columns={columns}
                fetcher={fetcher}
                showSearch={false}
                height="100%"
                {...list.tableProps}
                emptyState={
                  <EmptyState
                    icon={IconUsers}
                    title="No candidates here"
                    description="Choose another step, clear the search, or add a candidate."
                    actionLabel={perm.can_create ? "Add candidate" : undefined}
                    onAction={perm.can_create ? () => router.push("/hrms/candidates/add") : undefined}
                  />
                }
              />
            ) : null}
          </div>
        )}

        <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete candidate?</AlertDialogTitle>
              <AlertDialogDescription>
                {fullName(deleteTarget)} will be removed.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Back</AlertDialogCancel>
              <AlertDialogAction size="sm" variant="destructive" loading={deleting} onClick={onDelete}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </ListingPageContainer>
    </ProtectedRoute>
  );
}

export default function HrmsCandidatesPage() {
  return (
    <Suspense
      fallback={
        <div className="p-4 text-sm text-muted-foreground">Loading candidate pipeline…</div>
      }
    >
      <HrmsCandidatesPageContent />
    </Suspense>
  );
}
