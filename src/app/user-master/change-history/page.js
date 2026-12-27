"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import ListingPageContainer from "@/components/common/ListingPageContainer";
import PaginatedTable from "@/components/common/PaginatedTable";
import PaginationControls from "@/components/common/PaginationControls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { useListingQueryState } from "@/hooks/useListingQueryState";
import { isSuperAdminRole } from "@/lib/platformRoleAccess";
import { getUserChangeHistory } from "@/services/userMasterService";

const FILTER_KEYS = ["user_id", "action", "date_from", "date_to"];

const ACTIONS = {
  created: ["User added", "success"],
  updated: ["Details changed", "navy"],
  branches_changed: ["Branch changed", "navy"],
  password_reset: ["Password reset", "accent"],
  password_changed: ["Password changed", "accent"],
  unlocked: ["Login unlocked", "secondary"],
  deleted: ["User deleted", "destructive"],
};

const FIELD_LABELS = {
  name: "Name",
  email: "Email",
  mobile_number: "Mobile",
  role_id: "Role",
  manager_id: "Manager",
  status: "Status",
  address: "Address",
  brith_date: "Birth date",
  blood_group: "Blood group",
  photo: "Photo",
  two_factor_enabled: "Two-factor login",
  location_tracking_enabled: "Location tracking",
  location_tracking_capture_interval_minutes: "Location capture (minutes)",
  location_tracking_sync_interval_minutes: "Location sync (minutes)",
  branch_ids: "Branch",
};

const formatWhen = (value) =>
  new Date(value).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

function displayValue(field, value, label) {
  if (label) return label;
  if (value == null || value === "" || (Array.isArray(value) && !value.length)) return "blank";
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (field === "photo") return "a photo";
  if (field === "brith_date") {
    return new Date(value).toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }
  if (field === "status") return String(value).charAt(0).toUpperCase() + String(value).slice(1);
  return String(value);
}

function ChangeList({ row }) {
  // The action already says that the password changed; its value is never stored.
  const changes = (row.changes || []).filter((c) => c.field !== "password");
  if (!changes.length) return <span className="text-muted-foreground">-</span>;
  return (
    <ul className="space-y-0.5">
      {changes.map((c) => (
        <li key={c.field}>
          <span className="text-muted-foreground">{FIELD_LABELS[c.field] || c.field}: </span>
          {row.action !== "created" && <>{displayValue(c.field, c.from, c.from_label)} → </>}
          <span className="font-medium">{displayValue(c.field, c.to, c.to_label)}</span>
        </li>
      ))}
    </ul>
  );
}

const COLUMNS = [
  { field: "created_at", label: "When", width: 170, render: (row) => formatWhen(row.created_at) },
  { field: "user_name", label: "User", width: 180, render: (row) => row.user_name || `#${row.user_id}` },
  {
    field: "action",
    label: "Action",
    width: 150,
    render: (row) => {
      const [label, variant] = ACTIONS[row.action] || [row.action, "secondary"];
      return <Badge variant={variant}>{label}</Badge>;
    },
  },
  {
    field: "changes",
    label: "What changed (old → new)",
    minWidth: 320,
    wrap: true,
    maxWidth: 560,
    render: (row) => <ChangeList row={row} />,
  },
  {
    field: "changed_by_name",
    label: "Changed by",
    width: 180,
    render: (row) => row.changed_by_name || (row.changed_by ? `#${row.changed_by}` : "Not signed in"),
  },
];

function ChangeHistory() {
  const router = useRouter();
  const [totalCount, setTotalCount] = useState(0);
  const { page, limit, q, filters, setPage, setLimit, setQ, setFilter, clearFilters } =
    useListingQueryState({ defaultLimit: 20, filterKeys: FILTER_KEYS, keepOnClear: ["user_id"] });

  const filterParams = useMemo(
    () => Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
    [filters]
  );

  return (
    <ListingPageContainer
      title="Users Master"
      recordTitle="Change history"
      backHref="/user-master"
      backLabel="Users"
      filterConfig={[
        { key: "q", label: "User or changed by", type: "search" },
        {
          key: "action",
          label: "Action",
          type: "select",
          options: Object.entries(ACTIONS).map(([value, [label]]) => ({ value, label })),
        },
        { key: "date_from", label: "From date", type: "date" },
        { key: "date_to", label: "To date", type: "date" },
      ]}
      showFilterLabels
      filterValues={{ q, action: filters.action, date_from: filters.date_from, date_to: filters.date_to }}
      onFilterChange={(key, value) => (key === "q" ? setQ(value) : setFilter(key, value))}
      onClearFilters={() => clearFilters({ keepQuickSearch: false })}
      actions={
        filters.user_id ? (
          <Button size="sm" variant="outline" onClick={() => router.replace("/user-master/change-history")}>
            Show all users
          </Button>
        ) : undefined
      }
    >
      <PaginatedTable
        columns={COLUMNS}
        fetcher={async (params) => {
          const res = await getUserChangeHistory({ ...filterParams, page: params.page, limit: params.limit, q: params.q || undefined });
          return res?.result || res;
        }}
        moduleKey="/user-master"
        height="calc(100vh - 230px)"
        showSearch={false}
        showPagination={false}
        onTotalChange={setTotalCount}
        filterParams={filterParams}
        page={page}
        limit={limit}
        q={q}
        onPageChange={(zeroBased) => setPage(zeroBased + 1)}
        onRowsPerPageChange={setLimit}
      />
      <PaginationControls
        page={page - 1}
        rowsPerPage={limit}
        totalCount={totalCount}
        onPageChange={(zeroBased) => setPage(zeroBased + 1)}
        onRowsPerPageChange={setLimit}
        rowsPerPageOptions={[20, 50, 100, 200]}
      />
    </ListingPageContainer>
  );
}

function SuperAdminOnly({ children }) {
  const { user } = useAuth();
  if (isSuperAdminRole(user)) return children;
  return <p className="p-6 text-sm text-muted-foreground">Only a SuperAdmin can open the change history.</p>;
}

export default function ChangeHistoryPage() {
  return (
    <ProtectedRoute>
      <SuperAdminOnly>
        <Suspense fallback={null}>
          <ChangeHistory />
        </Suspense>
      </SuperAdminOnly>
    </ProtectedRoute>
  );
}
