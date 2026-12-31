"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { IconReceipt, IconExternalLink } from "@tabler/icons-react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import ListingPageContainer from "@/components/common/ListingPageContainer";
import PaginatedTable from "@/components/common/PaginatedTable";
import StatusBadge from "@/components/common/StatusBadge";
import EmptyState from "@/components/common/EmptyState";
import CsvImportDialog from "@/components/common/CsvImportDialog";
import useListTableState from "@/hooks/useListTableState";
import useModulePermission from "@/hooks/useModulePermission";
import { unwrap } from "@/lib/apiUnwrap";
import { toastSuccess, toastErrorFromApi } from "@/utils/toast";
import { employeeLogin } from "@/utils/employeeLogin";
import * as hrmsService from "@/services/hrmsService";
import { listBranches } from "@/services/companyService";
import { rupees } from "@/app/hrms/components/salary/salaryFields";
import AnnexureFilterPanel from "./components/AnnexureFilterPanel";

const MODULE_KEY = "hrms_annexure";

const IMPORT_GUIDELINES = [
  "Download the sample CSV. It lists every active employee with their current monthly CTC (or gross, if your Salary Rules use the gross).",
  "Type the new ctc_per_month or gross_per_month, not both. Amounts left blank are calculated by Salary Rules; amounts you type are kept.",
  "pf_applies: Yes or No. Leave it blank to keep the employee's present setting.",
  "Keep emp_code and the header row as they are; employee_name is only for reference.",
  "Take-home, CTC and yearly amounts are always calculated.",
  "Upload the file. If some rows fail, download the Error CSV, fix those rows and upload it again.",
];

const EMPTY_FILTERS = {
  issue: "",
  status: "active",
  department_id: "",
  designation_id: "",
  branch_id: "",
};

function initials(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

function EmployeeCell({ row }) {
  const { name } = employeeLogin(row);
  return (
    <div className="flex items-center gap-2">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#1b365d]/10 text-[11px] font-semibold text-[#1b365d]">
        {initials(name)}
      </span>
      <div className="min-w-0">
        <div className="truncate text-sm font-medium text-foreground">{name || "Unnamed"}</div>
        <div className="truncate text-xs text-muted-foreground">{row.emp_code}</div>
      </div>
    </div>
  );
}

export default function HrmsAnnexureLandingPage() {
  const router = useRouter();
  const perm = useModulePermission(MODULE_KEY);

  const [tableKey, setTableKey] = useState(0);
  const list = useListTableState({ defaultLimit: 10, filters: EMPTY_FILTERS });
  const { filters, setFilters, q, setQ } = list;
  const [branchOptions, setBranchOptions] = useState([]);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    listBranches()
      .catch(() => null)
      .then((res) => {
        const payload = unwrap(res);
        const rows = payload?.data || (Array.isArray(payload) ? payload : []);
        setBranchOptions(
          rows.map((b) => ({
            value: String(b.id),
            label: b.name || b.title || `Branch #${b.id}`,
          }))
        );
      });
  }, []);

  const listParams = useMemo(() => {
    const status =
      filters.status && filters.status !== "all" ? filters.status : undefined;
    return {
      issue: filters.issue || undefined,
      search: q.trim() || undefined,
      status,
      department_id: filters.department_id || undefined,
      designation_id: filters.designation_id || undefined,
      branch_id: filters.branch_id || undefined,
    };
  }, [filters, q]);

  const filterPanelValues = useMemo(() => ({ ...filters, q }), [filters, q]);

  const advancedActiveCount = useMemo(() => {
    let n = 0;
    if (filters.issue) n += 1;
    if (filters.department_id) n += 1;
    if (filters.designation_id) n += 1;
    if (filters.branch_id) n += 1;
    if (filters.status && filters.status !== "active") n += 1;
    if (q.trim()) n += 1;
    return n;
  }, [filters, q]);

  const handleApplyFilters = (next) => {
    setFilters({
      issue: next.issue || "",
      status: next.status || "active",
      department_id: next.department_id || "",
      designation_id: next.designation_id || "",
      branch_id: next.branch_id || "",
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
    } else if (key === "status") {
      setFilters((prev) => ({ ...prev, status: "active" }));
    } else {
      setFilters((prev) => ({ ...prev, [key]: "" }));
    }
    setTableKey((k) => k + 1);
  };

  const openAnnexure = (id) => router.push(`/hrms/employees/${id}/annexure`);

  const handleSampleCsvClick = useCallback(async () => {
    try {
      const blob = await hrmsService.downloadAnnexureSampleCsv();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "annexure-import-sample.csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toastSuccess("Sample CSV downloaded");
    } catch (err) {
      toastErrorFromApi(err, "Failed to download sample CSV");
    }
  }, []);

  const fetcher = useCallback(
    async ({ page, limit }) => {
      const res = await hrmsService.listAnnexureRegister({
        page,
        limit,
        ...listParams,
      });
      const payload = unwrap(res);
      const rows = payload?.data || [];
      const meta = payload?.meta || { total: rows.length, page: 1, pages: 1, limit: limit || 20 };
      return { data: rows, meta };
    },
    [listParams]
  );

  const columns = useMemo(
    () => [
      {
        field: "name",
        label: "Employee",
        sortable: false,
        render: (row) => <EmployeeCell row={row} />,
      },
      {
        field: "department",
        label: "Department",
        sortable: false,
        render: (row) => (
          <div className="min-w-0 text-sm">
            <div className="truncate">{row.department?.title || "—"}</div>
            <div className="truncate text-xs text-muted-foreground">{row.designation?.title || ""}</div>
          </div>
        ),
      },
      ...[
        ["gross", "Gross", "gross_per_month"],
        ["ctc", "CTC", "ctc_per_month"],
        ["net", "Take-home", "net_take_home"],
      ].map(([field, label, key]) => ({
        field,
        label,
        sortable: false,
        render: (row) =>
          row.annexure ? (
            <span className="tabular-nums">{rupees(row.annexure[key])}</span>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      })),
      {
        field: "annexure",
        label: "Annexure",
        sortable: false,
        render: (row) => {
          if (!row.annexure) return <span className="text-xs text-muted-foreground">Not made</span>;
          return row.annexure.problem ? (
            <span className="text-xs font-medium text-amber-700 dark:text-amber-300" title={row.annexure.problem}>
              Needs correction
            </span>
          ) : (
            <span className="text-xs text-[#00823b]">OK</span>
          );
        },
      },
      {
        field: "status",
        label: "Status",
        sortable: false,
        render: (row) => <StatusBadge status={row.status} />,
      },
      {
        field: "actions",
        label: "Actions",
        sortable: false,
        render: (row) => (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="outline"
              size="sm"
              aria-label={`Open annexure for ${employeeLogin(row).name || row.emp_code}`}
              title="Open annexure"
              onClick={() => openAnnexure(row.id)}
            >
              <IconExternalLink className="h-4 w-4" />
              Open
            </Button>
          </div>
        ),
      },
    ],
    [router]
  );

  if (!perm.can_read) {
    return (
      <ProtectedRoute>
        <EmptyState
          icon={IconReceipt}
          title="Annexure access required"
          description="Your role needs the Annexure module to view salary CTC breakups."
        />
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <ListingPageContainer
        title="Annexure"
        subtitle="Monthly gross, CTC and take-home of every employee"
        secondaryButtonLabel="Salary Rules"
        onSecondaryClick={() => router.push("/hrms/annexure/rules")}
        sampleCsvButtonLabel={perm.can_update ? "Sample CSV" : undefined}
        onSampleCsvClick={perm.can_update ? handleSampleCsvClick : undefined}
        importButtonLabel={perm.can_update ? "Import" : undefined}
        onImportClick={perm.can_update ? () => setImportOpen(true) : undefined}
      >
        <AnnexureFilterPanel
          values={filterPanelValues}
          quickSearch={q}
          branchOptions={branchOptions}
          activeCount={advancedActiveCount}
          onQuickSearch={(v) => {
            setQ(v);
            setTableKey((k) => k + 1);
          }}
          onApply={handleApplyFilters}
          onReset={handleResetFilters}
          onRemove={handleRemoveFilter}
          loadDepartments={(query) => hrmsService.searchHrmsDepartments(query)}
          loadDesignations={(query, deptId) =>
            hrmsService.searchHrmsDesignations(query, { department_id: deptId || undefined })
          }
          resolveDepartment={(id) => hrmsService.resolveHrmsDepartment(id)}
          resolveDesignation={(id) => hrmsService.resolveHrmsDesignation(id)}
        />

        <div className="flex min-h-[320px] flex-1 flex-col">
          <PaginatedTable
            key={tableKey}
            columns={columns}
            fetcher={fetcher}
            showSearch={false}
            height="100%"
            {...list.tableProps}
            emptyState={
              <EmptyState
                icon={IconReceipt}
                title={
                  advancedActiveCount
                    ? "No employees match these filters"
                    : "No employees yet"
                }
                description={
                  advancedActiveCount
                    ? "Try removing a filter chip or clearing the quick search."
                    : "Add employees first, then set their salary annexure here."
                }
              />
            }
          />
        </div>
      </ListingPageContainer>

      <CsvImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Import annexure (all employees)"
        guidelines={IMPORT_GUIDELINES}
        sampleFileName="annexure-import-sample.csv"
        onDownloadSample={() => hrmsService.downloadAnnexureSampleCsv()}
        onUpload={async (file) => unwrap(await hrmsService.importAnnexureCsv(file))}
        errorCsvFileName="annexure-import-errors.csv"
        resultCsvFileName="annexure-import-result.csv"
        onImportSuccess={() => setTableKey((k) => k + 1)}
      />
    </ProtectedRoute>
  );
}