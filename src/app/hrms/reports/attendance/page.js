"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  IconDownload,
  IconUsers,
  IconUserCheck,
  IconClockExclamation,
  IconCalendarStats,
  IconCalendarOff,
  IconFileSpreadsheet,
  IconBeach,
  IconAlertTriangle,
  IconCoffee,
  IconLogout,
  IconHeartbeat,
  IconX,
  IconFilter,
} from "@tabler/icons-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import ListingPageContainer from "@/components/common/ListingPageContainer";
import PaginatedTable from "@/components/common/PaginatedTable";
import StatCard from "@/components/common/StatCard";
import StatusBadge from "@/components/common/StatusBadge";
import EmptyState from "@/components/common/EmptyState";
import { unwrap } from "@/lib/apiUnwrap";
import { toastSuccess, toastErrorFromApi } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";
import { monthDateBounds } from "@/components/common/hrmsFilterDates";
import useListTableState, { useRememberedChoice } from "@/hooks/useListTableState";
import AttendanceReportFilterPanel, {
  ATTENDANCE_REPORT_TYPE_OPTIONS,
} from "./components/AttendanceReportFilterPanel";

const NOW = new Date();
const DEFAULT_YEAR = String(NOW.getFullYear());
const DEFAULT_MONTH = String(NOW.getMonth() + 1);
const DEFAULT_BOUNDS = monthDateBounds(DEFAULT_YEAR, DEFAULT_MONTH);

const YEAR_OPTIONS = [NOW.getFullYear() - 1, NOW.getFullYear(), NOW.getFullYear() + 1].map((y) => ({
  value: String(y),
  label: String(y),
}));
const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1),
  label: new Date(2000, i, 1).toLocaleString("en", { month: "short" }),
}));

const TYPE_LABELS = Object.fromEntries(ATTENDANCE_REPORT_TYPE_OPTIONS.map((o) => [o.value, o.label]));

const KPI_CARDS = [
  {
    key: "employees",
    label: "Employees",
    type: "",
    accentColor: "#1b365d",
    icon: IconUsers,
    summaryKey: "employees",
    subLabel: "In selected period",
    kind: "scope",
  },
  {
    key: "present",
    label: "Present",
    type: "present",
    accentColor: "#00823b",
    icon: IconUserCheck,
    summaryKey: "present_days",
    subLabel: "Present day rows",
    kind: "filter",
  },
  {
    key: "late",
    label: "Late",
    type: "late",
    accentColor: "#f37021",
    icon: IconClockExclamation,
    summaryKey: "late_marks",
    subLabel: "After grace",
    kind: "filter",
  },
  {
    key: "half_day",
    label: "Half day",
    type: "half_day",
    accentColor: "#7c3aed",
    icon: IconCalendarStats,
    summaryKey: "half_days",
    subLabel: "Short / half leave",
    kind: "filter",
  },
  {
    key: "absent",
    label: "Absent",
    type: "absent",
    accentColor: "#dc2626",
    icon: IconCalendarOff,
    summaryKey: "absent_days",
    subLabel: "No punch / leave",
    kind: "filter",
  },
  {
    key: "leave",
    label: "Leave",
    type: "leave",
    accentColor: "#0d9488",
    icon: IconBeach,
    summaryKey: "leave_days",
    subLabel: "Approved leave",
    kind: "filter",
  },
  {
    key: "lwp",
    label: "LWP",
    type: "lwp",
    accentColor: "#b45309",
    icon: IconAlertTriangle,
    summaryKey: "lwp_days",
    subLabel: "Leave without pay",
    kind: "filter",
  },
  {
    key: "cl",
    label: "CL",
    type: "cl",
    accentColor: "#2563eb",
    icon: IconCoffee,
    summaryKey: "cl_days",
    subLabel: "Casual leave days",
    kind: "filter",
  },
  {
    key: "sl",
    label: "SL",
    type: "sl",
    accentColor: "#db2777",
    icon: IconHeartbeat,
    summaryKey: "sl_days",
    subLabel: "Sick leave days",
    kind: "filter",
  },
  {
    key: "holiday",
    label: "Holiday",
    type: "holiday",
    accentColor: "#64748b",
    icon: IconCalendarOff,
    summaryKey: "holiday_days",
    subLabel: "Calendar holidays",
    kind: "filter",
  },
  {
    key: "week_off",
    label: "Week off",
    type: "week_off",
    accentColor: "#475569",
    icon: IconCalendarStats,
    summaryKey: "week_off_days",
    subLabel: "Weekly offs",
    kind: "filter",
  },
  {
    key: "open_punch",
    label: "Open punches",
    type: "open_punch",
    accentColor: "#ea580c",
    icon: IconLogout,
    summaryKey: "open_punches",
    subLabel: "Not punched out",
    kind: "filter",
  },
  {
    key: "mis_punch",
    label: "Mis punch",
    type: "mis_punch",
    accentColor: "#c026d3",
    icon: IconAlertTriangle,
    summaryKey: "mis_punch_days",
    subLabel: "Policy exceptions",
    kind: "filter",
  },
  {
    key: "working_hours",
    label: "Working hours",
    type: "",
    accentColor: "#0891b2",
    icon: IconFileSpreadsheet,
    summaryKey: "working_hours",
    subLabel: "Net of breaks",
    kind: "metric",
    format: (v) => (v == null ? "—" : Number(v).toFixed(2)),
  },
];

const PRIMARY_KPI_KEYS = new Set([
  "present",
  "late",
  "half_day",
  "absent",
  "leave",
  "lwp",
  "mis_punch",
  "open_punch",
]);
const SECONDARY_KPI_KEYS = new Set([
  "employees",
  "cl",
  "sl",
  "holiday",
  "week_off",
  "working_hours",
]);

const IST = { timeZone: "Asia/Kolkata" };

const EMPTY_FILTERS = {
  year: DEFAULT_YEAR,
  month: DEFAULT_MONTH,
  from: DEFAULT_BOUNDS.from,
  to: DEFAULT_BOUNDS.to,
  department_id: "",
  designation_id: "",
  employee_id: "",
  attendance_type: "",
};

function buildApiParams(filters, q) {
  const params = {
    year: Number(filters.year) || Number(DEFAULT_YEAR),
    month: Number(filters.month) || Number(DEFAULT_MONTH),
  };
  if (filters.from) params.from = filters.from;
  if (filters.to) params.to = filters.to;
  if (q?.trim()) params.q = q.trim();
  if (filters.department_id) params.department_id = filters.department_id;
  if (filters.designation_id) params.designation_id = filters.designation_id;
  if (filters.employee_id) params.employee_id = filters.employee_id;
  if (filters.attendance_type) params.attendance_type = filters.attendance_type;
  return params;
}

const fmtDate = (value) => {
  if (!value) return "—";
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const d = new Date(`${raw}T00:00:00+05:30`);
    if (Number.isNaN(d.getTime())) return raw;
    return d.toLocaleDateString("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      ...IST,
    });
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...IST,
  });
};

const timeOf = (value) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", ...IST });
};

export default function HrmsAttendanceReportPage() {
  const list = useListTableState({
    defaultLimit: 10,
    filters: EMPTY_FILTERS,
    sortBy: "employee_name",
    sortOrder: "asc",
  });
  const detailList = useListTableState({ name: "detail", defaultLimit: 10 });
  const { filters, q, setFilters: setListFilters, setQ: setListQ } = list;
  const { setPage: setDetailPage } = detailList;
  // Both tables show the same filters, so a change sends both to page 1.
  const setFilters = useCallback(
    (next) => {
      setListFilters(next);
      setDetailPage(1);
    },
    [setListFilters, setDetailPage]
  );
  const setQ = useCallback(
    (value) => {
      setListQ(value);
      setDetailPage(1);
    },
    [setListQ, setDetailPage]
  );
  const [tableKey, setTableKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [tab, setTab] = useRememberedChoice("tab", "summary");

  const apiParams = useMemo(() => buildApiParams(filters, q), [filters, q]);

  const filterPanelValues = useMemo(() => ({ ...filters, q }), [filters, q]);

  const advancedActiveCount = useMemo(() => {
    const keys = ["department_id", "designation_id", "employee_id", "attendance_type"];
    let n = keys.filter((k) => String(filters[k] ?? "").trim() !== "").length;
    if (q.trim()) n += 1;
    if (String(filters.year) !== DEFAULT_YEAR || String(filters.month) !== DEFAULT_MONTH) n += 1;
    if (
      filters.from &&
      filters.to &&
      (filters.from !== DEFAULT_BOUNDS.from || filters.to !== DEFAULT_BOUNDS.to)
    ) {
      n += 1;
    }
    return n;
  }, [filters, q]);

  const activeType = filters.attendance_type || "";
  const activeTypeLabel = TYPE_LABELS[activeType] || activeType;
  const kpiSummary = summary?.kpis || summary;

  const handleKpiClick = useCallback((card) => {
    if (card.kind === "metric") {
      setFilters((prev) => ({ ...prev, attendance_type: "" }));
      setTableKey((k) => k + 1);
      return;
    }
    if (card.kind === "scope") {
      setFilters((prev) => ({ ...prev, attendance_type: "" }));
      setTableKey((k) => k + 1);
      return;
    }
    if (!card.type) return;
    setFilters((prev) => ({
      ...prev,
      attendance_type: prev.attendance_type === card.type ? "" : card.type,
    }));
    setTableKey((k) => k + 1);
  }, [setFilters]);

  const clearTypeFilter = useCallback(() => {
    setFilters((prev) => ({ ...prev, attendance_type: "" }));
    setTableKey((k) => k + 1);
  }, [setFilters]);

  const loadSummary = useCallback(async () => {
    setSummaryLoading(true);
    try {
      const res = await hrmsService.listAttendanceReport(apiParams);
      setSummary(unwrap(res)?.summary || null);
    } catch {
      setSummary(null);
    } finally {
      setSummaryLoading(false);
    }
  }, [apiParams]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const handleApplyFilters = (next) => {
    const year = next.year || DEFAULT_YEAR;
    const month = next.month || DEFAULT_MONTH;
    const bounds = monthDateBounds(year, month);
    setFilters({
      year: String(year),
      month: String(month),
      from: next.from || bounds.from,
      to: next.to || bounds.to,
      department_id: next.department_id || "",
      designation_id: next.designation_id || "",
      employee_id: next.employee_id || "",
      attendance_type: next.attendance_type || "",
    });
    setTableKey((k) => k + 1);
  };

  const handleResetFilters = () => {
    setFilters({ ...EMPTY_FILTERS });
    setQ("");
    setTableKey((k) => k + 1);
  };

  const handleRemoveFilter = (key) => {
    if (key === "q") {
      setQ("");
      setTableKey((k) => k + 1);
      return;
    }
    if (key === "year" || key === "month" || key === "from" || key === "to") {
      setFilters((prev) => ({
        ...prev,
        year: DEFAULT_YEAR,
        month: DEFAULT_MONTH,
        from: DEFAULT_BOUNDS.from,
        to: DEFAULT_BOUNDS.to,
      }));
      setTableKey((k) => k + 1);
      return;
    }
    setFilters((prev) => ({ ...prev, [key]: "" }));
    setTableKey((k) => k + 1);
  };

  const summaryFetcher = useMemo(
    () =>
      async ({ page, limit }) => {
        const res = await hrmsService.listAttendanceReport(apiParams);
        const payload = unwrap(res);
        if (payload?.summary) setSummary(payload.summary);
        const rows = payload?.data || [];
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const pageNum = Math.max(1, Number(page) || 1);
        const start = (pageNum - 1) * take;
        return {
          data: rows.slice(start, start + take),
          meta: {
            total: rows.length,
            page: pageNum,
            pages: Math.ceil(rows.length / take) || 1,
            limit: take,
          },
        };
      },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apiParams, tableKey]
  );

  const detailFetcher = useMemo(
    () =>
      async ({ page, limit }) => {
        const take = Math.min(100, Math.max(1, Number(limit) || 20));
        const pageNum = Math.max(1, Number(page) || 1);
        const res = await hrmsService.listAttendanceReport({
          ...apiParams,
          detail_page: pageNum,
          detail_limit: take,
        });
        const payload = unwrap(res);
        if (payload?.summary) setSummary(payload.summary);
        const meta = payload?.detail_meta || {};
        return {
          data: payload?.detail || [],
          meta: {
            total: Number(meta.total || 0),
            page: Number(meta.page || pageNum),
            pages: Number(meta.pages || 1),
            limit: Number(meta.limit || take),
          },
        };
      },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [apiParams, tableKey]
  );

  const summaryColumns = useMemo(
    () => [
      {
        field: "employee_name",
        label: "Employee",
        sortable: false,
        render: (row) => (
          <div className="flex flex-col">
            <span className="font-medium text-foreground">{row.employee_name}</span>
            {row.emp_code ? (
              <span className="text-xs text-muted-foreground">{row.emp_code}</span>
            ) : null}
          </div>
        ),
      },
      {
        field: "department_title",
        label: "Department",
        sortable: false,
        render: (row) => <span>{row.department_title || "—"}</span>,
      },
      { field: "present_days", label: "Present", sortable: false },
      { field: "late_marks", label: "Late", sortable: false },
      { field: "half_days", label: "Half", sortable: false },
      { field: "absent_days", label: "Absent", sortable: false },
      { field: "leave_days", label: "Leave", sortable: false },
      { field: "lwp_days", label: "LWP", sortable: false },
      { field: "cl_days", label: "CL", sortable: false },
      { field: "sl_days", label: "SL", sortable: false },
      { field: "holiday_days", label: "Holiday", sortable: false },
      { field: "week_off_days", label: "Week off", sortable: false },
      { field: "open_punches", label: "Open", sortable: false },
      { field: "mis_punch_days", label: "Mis punch", sortable: false },
      {
        field: "working_hours",
        label: "Hours",
        sortable: false,
        render: (row) => (
          <span className="tabular-nums">{Number(row.working_hours || 0).toFixed(2)}</span>
        ),
      },
    ],
    []
  );

  const detailColumns = useMemo(
    () => [
      {
        field: "employee_name",
        label: "Employee",
        sortable: false,
        render: (row) => (
          <div className="flex flex-col">
            <span className="font-medium text-foreground">{row.employee_name}</span>
            {row.emp_code ? (
              <span className="text-xs text-muted-foreground">{row.emp_code}</span>
            ) : null}
          </div>
        ),
      },
      {
        field: "date",
        label: "Date",
        sortable: false,
        render: (row) => <span>{fmtDate(row.date)}</span>,
      },
      {
        field: "attendance_type",
        label: "Type",
        sortable: false,
        render: (row) => (
          <StatusBadge
            status={row.attendance_type}
            label={TYPE_LABELS[row.attendance_type] || row.attendance_type}
          />
        ),
      },
      {
        field: "check_in_at",
        label: "In",
        sortable: false,
        render: (row) => <span>{timeOf(row.check_in_at)}</span>,
      },
      {
        field: "check_out_at",
        label: "Out",
        sortable: false,
        render: (row) => <span>{timeOf(row.check_out_at)}</span>,
      },
      {
        field: "break_start_at",
        label: "Break",
        sortable: false,
        render: (row) => {
          const start = row.break_start_at ? new Date(row.break_start_at) : null;
          const end = row.break_end_at ? new Date(row.break_end_at) : null;
          const totalMins = Math.max(0, Number(row.break_minutes || 0));
          const onBreak = !!start && !end;
          const windowMins =
            start && end ? Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000)) : 0;
          const earlierMins = !onBreak ? Math.max(0, totalMins - windowMins) : totalMins;
          const hasEarlier = earlierMins >= 1 && !!start;

          if (!start && totalMins <= 0) return <span className="text-xs text-muted-foreground">—</span>;

          const totalLabel = totalMins > 0 ? `${totalMins}m` : "0m";
          const windowLabel = start
            ? `${timeOf(row.break_start_at)} – ${onBreak ? "On break" : timeOf(row.break_end_at)}`
            : null;
          const title = [
            windowLabel ? `Last/current break: ${windowLabel}` : null,
            `Total break: ${totalLabel}`,
            hasEarlier ? `Includes ${earlierMins}m from earlier breaks` : null,
          ]
            .filter(Boolean)
            .join("\n");

          return (
            <div className="tabular-nums" title={title}>
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-foreground">{totalLabel}</span>
                {onBreak ? (
                  <span className="rounded bg-[#f37021]/10 px-1 py-0.5 text-[9px] font-semibold text-[#f37021]">
                    On break
                  </span>
                ) : null}
              </div>
              {windowLabel ? (
                <div className="text-[10px] text-muted-foreground">
                  {onBreak ? "Current" : hasEarlier ? "Last" : "Window"}: {windowLabel}
                </div>
              ) : null}
              {hasEarlier ? (
                <div className="text-[10px] text-muted-foreground">+{earlierMins}m earlier</div>
              ) : null}
            </div>
          );
        },
      },
      {
        field: "working_hours",
        label: "Hours",
        sortable: false,
        render: (row) => (
          <span className="tabular-nums">{Number(row.working_hours || 0).toFixed(2)}</span>
        ),
      },
      {
        field: "leave_type",
        label: "Leave type",
        sortable: false,
        render: (row) => <span>{row.leave_type || "—"}</span>,
      },
    ],
    []
  );

  const onExport = async () => {
    setBusy(true);
    try {
      const blob = await hrmsService.exportAttendanceReport(apiParams);
      const url = window.URL.createObjectURL(new Blob([blob]));
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance-report-${filters.year}-${String(filters.month).padStart(2, "0")}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
      toastSuccess("Export downloaded — matches the selected filters");
    } catch (err) {
      toastErrorFromApi(err, "Export failed");
    } finally {
      setBusy(false);
    }
  };

  const periodLabel =
    filters.from && filters.to ? `${fmtDate(filters.from)} – ${fmtDate(filters.to)}` : "Selected period";

  return (
    <ProtectedRoute>
      <ListingPageContainer
        title="Attendance Report"
        subtitle="Premium monthly attendance — KPIs, employee summary, and daily punch detail for the applied filters"
        actions={
          <Button size="sm" variant="outline" onClick={onExport} loading={busy}>
            <IconDownload className="size-4" /> Export
          </Button>
        }
      >
        <AttendanceReportFilterPanel
          values={filterPanelValues}
          quickSearch={q}
          yearOptions={YEAR_OPTIONS}
          monthOptions={MONTH_OPTIONS}
          activeCount={advancedActiveCount}
          onQuickSearch={(v) => {
            setQ(v || "");
            setTableKey((k) => k + 1);
          }}
          onApply={handleApplyFilters}
          onReset={handleResetFilters}
          onRemove={handleRemoveFilter}
          loadDepartments={(query) => hrmsService.searchHrmsDepartments(query)}
          loadDesignations={(query) => hrmsService.searchHrmsDesignations(query)}
          loadEmployees={(query, opts = {}) =>
            hrmsService.searchHrmsEmployees(query, {
              department_id: opts.department_id || undefined,
              designation_id: opts.designation_id || undefined,
            })
          }
          resolveDepartment={(id) => hrmsService.resolveHrmsDepartment(id)}
          resolveDesignation={(id) => hrmsService.resolveHrmsDesignation(id)}
          resolveEmployee={(id) => hrmsService.resolveHrmsEmployee(id)}
        />

        <div className="mb-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                KPI overview
              </span>
              <span className="text-xs text-muted-foreground">{periodLabel}</span>
            </div>
            <div className="flex items-center gap-2">
              {activeType ? (
                <button
                  type="button"
                  onClick={clearTypeFilter}
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/5 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
                  title="Clear attendance type filter"
                >
                  <IconFilter size={13} />
                  Filtered by {activeTypeLabel}
                  <IconX size={13} />
                </button>
              ) : (
                <span className="text-xs text-muted-foreground">Click a KPI card to filter</span>
              )}
            </div>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-8">
            {KPI_CARDS.filter((c) => PRIMARY_KPI_KEYS.has(c.key)).map((card) => {
              const Icon = card.icon;
              const raw = kpiSummary?.[card.summaryKey];
              const value = card.format ? card.format(raw) : raw ?? "—";
              const active = card.type ? activeType === card.type : false;
              const interactive = card.kind !== "metric";
              return (
                <StatCard
                  key={card.key}
                  compact
                  icon={<Icon size={16} />}
                  label={card.label}
                  value={summaryLoading ? "—" : value}
                  accentColor={card.accentColor}
                  subLabel={active ? "Filtered" : card.subLabel}
                  loading={summaryLoading}
                  active={active}
                  onClick={interactive ? () => handleKpiClick(card) : undefined}
                />
              );
            })}
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {KPI_CARDS.filter((c) => SECONDARY_KPI_KEYS.has(c.key)).map((card) => {
              const Icon = card.icon;
              const raw = kpiSummary?.[card.summaryKey];
              const value = card.format ? card.format(raw) : raw ?? "—";
              const interactive = card.kind === "scope";
              const active = interactive && !activeType;
              return (
                <StatCard
                  key={card.key}
                  compact
                  icon={<Icon size={16} />}
                  label={card.label}
                  value={summaryLoading ? "—" : value}
                  accentColor={card.accentColor}
                  subLabel={active ? "Showing all types" : card.subLabel}
                  loading={summaryLoading}
                  active={active}
                  onClick={interactive ? () => handleKpiClick(card) : undefined}
                />
              );
            })}
          </div>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
          <TabsList className="mb-2 w-fit">
            <TabsTrigger value="summary">Employee summary</TabsTrigger>
            <TabsTrigger value="detail">Daily detail</TabsTrigger>
          </TabsList>

          <TabsContent value="summary" className="mt-0 flex min-h-[360px] flex-1 flex-col">
            <PaginatedTable
              key={`summary-${tableKey}`}
              columns={summaryColumns}
              fetcher={summaryFetcher}
              showSearch={false}
              height="100%"
              {...list.tableProps}
              emptyState={
                <EmptyState
                  icon={IconUsers}
                  title={activeType ? `No ${activeTypeLabel.toLowerCase()} rows` : "No attendance rows"}
                  description={
                    activeType
                      ? `No employees match the ${activeTypeLabel.toLowerCase()} KPI for the selected period. Clear the KPI filter or adjust Advanced Filters.`
                      : "No employees match the selected dates and filters. Adjust Advanced Filters or Reset to this month."
                  }
                  actionLabel={activeType ? "Clear KPI filter" : undefined}
                  onAction={activeType ? clearTypeFilter : undefined}
                />
              }
            />
          </TabsContent>

          <TabsContent value="detail" className="mt-0 flex min-h-[360px] flex-1 flex-col">
            <p className="mb-1.5 text-xs text-muted-foreground">
              Daily punches and exceptions for {periodLabel}
              {activeType ? ` · ${activeTypeLabel} filter active` : ""}. Export matches these filters.
            </p>
            <PaginatedTable
              key={`detail-${tableKey}`}
              columns={detailColumns}
              fetcher={detailFetcher}
              showSearch={false}
              height="100%"
              {...detailList.tableProps}
              emptyState={
                <EmptyState
                  icon={IconFileSpreadsheet}
                  title={activeType ? `No ${activeTypeLabel.toLowerCase()} daily rows` : "No daily rows"}
                  description={
                    activeType
                      ? `No daily rows match the ${activeTypeLabel.toLowerCase()} KPI for the selected period. Clear the KPI filter to see all rows.`
                      : "No punches or exceptions for the selected date range and filters."
                  }
                  actionLabel={activeType ? "Clear KPI filter" : undefined}
                  onAction={activeType ? clearTypeFilter : undefined}
                />
              }
            />
          </TabsContent>
        </Tabs>
      </ListingPageContainer>
    </ProtectedRoute>
  );
}
