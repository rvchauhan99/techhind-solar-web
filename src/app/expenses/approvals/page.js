"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { IconCircleCheck } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import ListingPageContainer from "@/components/common/ListingPageContainer";
import PaginatedTable from "@/components/common/PaginatedTable";
import EmptyState from "@/components/common/EmptyState";
import StatusBadge from "@/components/common/StatusBadge";
import * as expensesService from "@/services/expensesService";
import { toastErrorFromApi, toastSuccess, toastWarning } from "@/utils/toast";
import ReasonDialog from "../components/ReasonDialog";
import { formatDateTime, formatPeriod, rupees, statusLabel } from "../components/expenseFormat";

const BULK = {
  approve: { title: "Approve selected claims?", confirmLabel: "Approve" },
  return: { title: "Send selected claims back?", confirmLabel: "Send back", noteRequired: true },
  reject: { title: "Reject selected claims?", confirmLabel: "Reject", noteRequired: true, destructive: true },
};

export default function ExpenseApprovalsPage() {
  const router = useRouter();
  const [selected, setSelected] = useState({}); // id → claim
  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const chosen = Object.values(selected);
  const total = chosen.reduce((s, x) => s + x.total_approved, 0);

  const fetcher = useCallback(async ({ page, limit, q }) => {
    const res = await expensesService.listApprovals({ page, limit, q: q || undefined });
    return { data: res?.data || [], meta: res?.meta || { total: 0, page, limit } };
  }, []);

  const confirmBulk = async (note) => {
    setBusy(true);
    try {
      const res = await expensesService.bulkDecide({ ids: chosen.map((x) => x.id), action, note });
      if (res.updated) toastSuccess(`${res.updated} claim${res.updated === 1 ? "" : "s"} updated`);
      if (res.skipped.length) {
        const first = res.skipped[0];
        toastWarning(`${res.skipped.length} not updated. ${selected[first.id]?.claim_no || ""}: ${first.reason}`);
      }
      setSelected({});
      setAction(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toastErrorFromApi(err, "Could not save");
    } finally {
      setBusy(false);
    }
  };

  const columns = useMemo(
    () => [
      {
        field: "select",
        label: "",
        sortable: false,
        render: (row) => (
          <span onClick={(e) => e.stopPropagation()}>
            <Checkbox
              aria-label={`Select ${row.claim_no}`}
              checked={Boolean(selected[row.id])}
              onCheckedChange={(on) =>
                setSelected((p) => {
                  const next = { ...p };
                  if (on) next[row.id] = row;
                  else delete next[row.id];
                  return next;
                })
              }
            />
          </span>
        ),
      },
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
        field: "total_claimed",
        label: "Claimed",
        sortable: false,
        render: (row) => (
          <span>
            {rupees(row.total_claimed)}
            {row.total_approved !== row.total_claimed ? (
              <span className="block text-xs text-muted-foreground">Manager approved {rupees(row.total_approved)}</span>
            ) : null}
            {row.over_limit_count ? <span className="block text-xs text-amber-700">{row.over_limit_count} over limit</span> : null}
          </span>
        ),
      },
      { field: "submitted_at", label: "Submitted", sortable: false, render: (row) => formatDateTime(row.submitted_at) },
      {
        field: "status",
        label: "Step",
        sortable: false,
        render: (row) => <StatusBadge status={row.status} label={statusLabel(row.status)} />,
      },
    ],
    [selected]
  );

  return (
    <ProtectedRoute>
      <ListingPageContainer title="Expense Approvals" subtitle="Claims waiting for you. Open a claim to check bills or reduce an amount.">
        {chosen.length ? (
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <span className="text-sm font-medium">{chosen.length} selected, {rupees(total)}</span>
            <div className="flex gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => setSelected({})}>Clear</Button>
              <Button size="sm" variant="destructive" onClick={() => setAction("reject")}>Reject</Button>
              <Button size="sm" variant="outline" onClick={() => setAction("return")}>Send back</Button>
              <Button size="sm" variant="success" onClick={() => setAction("approve")}>Approve</Button>
            </div>
          </div>
        ) : null}
        <div className="flex min-h-[320px] flex-1 flex-col">
          <PaginatedTable
            key={reloadKey}
            columns={columns}
            fetcher={fetcher}
            height="100%"
            onRowClick={(row) => router.push(`/expenses/${row.id}`)}
            emptyState={<EmptyState icon={IconCircleCheck} title="Nothing waiting for you" description="New claims appear here when they need your approval." />}
          />
        </div>
        {action ? (
          <ReasonDialog
            key={action}
            {...BULK[action]}
            description={`${chosen.length} claim${chosen.length === 1 ? "" : "s"}, ${rupees(total)} in total.`}
            busy={busy}
            onConfirm={confirmBulk}
            onClose={() => setAction(null)}
          />
        ) : null}
      </ListingPageContainer>
    </ProtectedRoute>
  );
}
