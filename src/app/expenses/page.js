"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { IconCash, IconClockExclamation, IconEdit, IconReceipt } from "@tabler/icons-react";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import ListingPageContainer from "@/components/common/ListingPageContainer";
import PaginatedTable from "@/components/common/PaginatedTable";
import HrmsAdvancedFilterShell from "@/components/common/HrmsAdvancedFilterShell";
import StatCard from "@/components/common/StatCard";
import StatusBadge from "@/components/common/StatusBadge";
import EmptyState from "@/components/common/EmptyState";
import FormGrid from "@/components/common/FormGrid";
import DateField from "@/components/common/DateField";
import Select, { MenuItem } from "@/components/common/Select";
import useModulePermission from "@/hooks/useModulePermission";
import { toastErrorFromApi } from "@/utils/toast";
import * as expensesService from "@/services/expensesService";
import { STATUS_OPTIONS, formatDate, formatPeriod, rupees, statusLabel } from "./components/expenseFormat";

const EMPTY_FILTERS = { status: "", category_id: "", from: "", to: "", over_limit: "" };

export default function ExpenseClaimsPage() {
  const router = useRouter();
  const perm = useModulePermission("expense_claims");
  const [scope, setScope] = useState("mine");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [q, setQ] = useState("");
  const [categories, setCategories] = useState([]);
  const [stats, setStats] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    expensesService.listCategories().then((r) => setCategories(r?.data || [])).catch(() => setCategories([]));
    expensesService.getStats().then(setStats).catch(() => setStats({}));
  }, []);

  const apiParams = useMemo(() => {
    const params = { scope };
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params[k] = v;
    });
    if (q.trim()) params.q = q.trim();
    return params;
  }, [scope, filters, q]);

  const fetcher = useCallback(
    async ({ page, limit }) => {
      const res = await expensesService.listClaims({ ...apiParams, page, limit });
      return { data: res?.data || [], meta: res?.meta || { total: 0, page, limit } };
    },
    [apiParams]
  );

  const chips = useMemo(() => {
    const out = [];
    if (filters.status) out.push({ key: "status", label: "Status", text: statusLabel(filters.status) });
    if (filters.category_id) {
      const name = categories.find((x) => String(x.id) === String(filters.category_id))?.name;
      out.push({ key: "category_id", label: "Category", text: name || "Selected" });
    }
    if (filters.from) out.push({ key: "from", label: "From", text: formatDate(filters.from) });
    if (filters.to) out.push({ key: "to", label: "To", text: formatDate(filters.to) });
    if (filters.over_limit) out.push({ key: "over_limit", label: "Limit", text: "Over limit" });
    return out;
  }, [filters, categories]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await expensesService.exportClaims(apiParams);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "expense-claims.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      toastErrorFromApi(err, "Export failed");
    } finally {
      setExporting(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        field: "claim_no",
        label: "Claim",
        sortable: false,
        render: (row) => (
          <div>
            <div className="font-medium text-foreground">{row.claim_no}</div>
            <div className="max-w-[240px] truncate text-xs text-muted-foreground">{row.title}</div>
          </div>
        ),
      },
      { field: "user_name", label: "Employee", sortable: false },
      { field: "period", label: "Expense dates", sortable: false, render: formatPeriod },
      {
        field: "line_count",
        label: "Items",
        sortable: false,
        render: (row) => (
          <span>
            {row.line_count}
            {row.over_limit_count ? (
              <span className="ml-1 text-xs text-amber-700">({row.over_limit_count} over limit)</span>
            ) : null}
          </span>
        ),
      },
      { field: "total_claimed", label: "Claimed", sortable: false, render: (row) => rupees(row.total_claimed) },
      {
        field: "total_approved",
        label: "Approved",
        sortable: false,
        render: (row) =>
          ["approved", "partially_paid", "paid"].includes(row.status) ? rupees(row.total_approved) : "—",
      },
      {
        field: "status",
        label: "Status",
        sortable: false,
        render: (row) => <StatusBadge status={row.status} label={statusLabel(row.status)} />,
      },
    ],
    []
  );

  const addClaim = perm.can_create ? () => router.push("/expenses/add") : undefined;

  return (
    <ProtectedRoute>
      <ListingPageContainer
        title="Expense Claims"
        subtitle="Claims go to the reporting manager first, then to the HR Manager"
        addButtonLabel={perm.can_create ? "New claim" : undefined}
        onAddClick={addClaim}
        exportButtonLabel="Export"
        onExportClick={handleExport}
        exportDisabled={exporting}
      >
        <HrmsAdvancedFilterShell
          panelId="expense-filters"
          values={filters}
          chips={chips}
          activeCount={chips.length}
          quickSearch={q}
          quickSearchPlaceholder="Claim no, title or employee"
          resetLabel="Clear filters"
          onQuickSearch={(v) => setQ(v || "")}
          onApply={(next) => setFilters({ ...EMPTY_FILTERS, ...next })}
          onReset={() => setFilters(EMPTY_FILTERS)}
          onRemove={(key) => setFilters((p) => ({ ...p, [key]: "" }))}
        >
          {({ draft, setDraftValue }) => (
            <FormGrid cols={4}>
              <Select name="status" label="Status" value={draft.status} onChange={(e) => setDraftValue("status", e.target.value)}>
                {STATUS_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                ))}
              </Select>
              <Select name="category_id" label="Category" value={draft.category_id} onChange={(e) => setDraftValue("category_id", e.target.value)}>
                {categories.map((x) => (
                  <MenuItem key={x.id} value={x.id}>{x.name}</MenuItem>
                ))}
              </Select>
              <DateField name="from" label="Expense from" value={draft.from} onChange={(e) => setDraftValue("from", e.target.value)} />
              <DateField name="to" label="Expense to" value={draft.to} onChange={(e) => setDraftValue("to", e.target.value)} />
              <Select name="over_limit" label="Limit" value={draft.over_limit} onChange={(e) => setDraftValue("over_limit", e.target.value)}>
                <MenuItem value="true">Over limit only</MenuItem>
              </Select>
            </FormGrid>
          )}
        </HrmsAdvancedFilterShell>

        <div className="mb-1.5 grid shrink-0 grid-cols-2 gap-2 lg:grid-cols-4">
          <StatCard compact icon={<IconEdit size={16} />} label="My claims to submit" value={stats?.my_to_submit ?? "—"} accentColor="#f37021" subLabel="Draft or sent back" loading={!stats} />
          <StatCard compact icon={<IconClockExclamation size={16} />} label="My claims in approval" value={rupees(stats?.my_pending_amount)} accentColor="#1b365d" subLabel={`${stats?.my_pending_count ?? 0} claims`} loading={!stats} />
          <StatCard compact icon={<IconCash size={16} />} label="Approved, not yet paid" value={rupees(stats?.my_approved_unpaid)} accentColor="#00823b" subLabel="To be paid to me" loading={!stats} />
          <StatCard compact icon={<IconReceipt size={16} />} label="Waiting for my approval" value={stats?.waiting_on_me_count ?? "—"} accentColor="#f37021" subLabel={rupees(stats?.waiting_on_me_amount)} loading={!stats} onClick={stats?.waiting_on_me_count ? () => router.push("/expenses/approvals") : undefined} />
        </div>

        <Tabs value={scope} onValueChange={setScope} className="mb-1.5 shrink-0">
          <TabsList>
            <TabsTrigger value="mine">My claims</TabsTrigger>
            <TabsTrigger value="team">Team claims</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex min-h-[320px] flex-1 flex-col">
          <PaginatedTable
            key={JSON.stringify(apiParams)}
            columns={columns}
            fetcher={fetcher}
            showSearch={false}
            height="100%"
            onRowClick={(row) => router.push(`/expenses/${row.id}`)}
            emptyState={
              <EmptyState
                icon={IconReceipt}
                title={chips.length || q ? "No claims match these filters" : "No expense claims yet"}
                description={
                  scope === "mine"
                    ? "Create a claim, add each expense with its bill, then submit it."
                    : "Claims from your team will appear here."
                }
                actionLabel={scope === "mine" && addClaim ? "New claim" : undefined}
                onAction={addClaim}
              />
            }
          />
        </div>
      </ListingPageContainer>
    </ProtectedRoute>
  );
}
