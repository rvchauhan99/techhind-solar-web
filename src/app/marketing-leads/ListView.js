"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconPhone, IconBrandFacebook } from "@tabler/icons-react";
import { isFacebookMarketingLead } from "@/components/marketing-leads/FacebookLeadDetailsSection";
import LeadPipelineStatus from "@/components/marketing-leads/LeadPipelineStatus";
import { Badge } from "@/components/ui/badge";
import moment from "moment";
import PaginatedTable from "@/components/common/PaginatedTable";
import LeadListFilterPanel, {
  DEFAULT_FILTER_LAST_30_DAYS,
} from "@/components/common/LeadListFilterPanel";
import { useListingQueryState } from "@/hooks/useListingQueryState";
import marketingLeadsService from "@/services/marketingLeadsService";
import { cn } from "@/lib/utils";
import { Box, IconButton, Menu, MenuItem, ListItemIcon, ListItemText, Tooltip } from "@mui/material";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import EditIcon from "@mui/icons-material/Edit";
import VisibilityIcon from "@mui/icons-material/Visibility";
import DeleteIcon from "@mui/icons-material/Delete";
import { useAuth } from "@/hooks/useAuth";
import { useRoleAccess } from "@/hooks/useRoleAccess";
import { RBAC_CONFIG_KEYS } from "@/lib/platformRoleAccess";
import { toastError, toastSuccess } from "@/utils/toast";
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

const NON_EDITABLE_STATUSES = ["converted", "not_interested", "junk"];

const openMarketingLeadInNewTab = (id, page = "view") => {
  if (!id) return;
  window.open(`/marketing-leads/${page}?id=${id}`, "_blank", "noopener,noreferrer");
};

const LEAD_LIST_FILTER_KEYS = [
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
  "pipeline_phase",
  "pipeline_status",
];

const DRILLDOWN_FILTER_KEYS = [
  "status",
  "not_status",
  "priority",
  "assigned_to",
  "branch_id",
  "inquiry_source_id",
  "campaign_id",
  "campaign_name",
  "next_follow_up_from",
  "next_follow_up_to",
  "product_interest",
  "lead_segment",
  "customer_name",
  "mobile_number",
];

const getStatusBadgeVariant = (status) => {
  switch (status) {
    case "new":
      return "bg-sky-100 text-sky-800";
    case "viewed":
      return "bg-indigo-100 text-indigo-800";
    case "follow_up":
      return "bg-orange-100 text-orange-800";
    case "converted":
      return "bg-[#138808]/10 text-[#138808]";
    case "not_interested":
    case "junk":
      return "bg-slate-100 text-slate-600";
    default:
      return "bg-slate-100 text-slate-800";
  }
};

const getPriorityBadgeVariant = (priority) => {
  switch (priority) {
    case "hot":
      return "bg-red-100 text-red-800";
    case "high":
      return "bg-orange-100 text-orange-800";
    case "medium":
      return "bg-sky-100 text-sky-800";
    case "low":
    default:
      return "bg-slate-100 text-slate-600";
  }
};

export default function ListView() {
  const { user } = useAuth();
  const canDeleteMarketingLead = useRoleAccess(RBAC_CONFIG_KEYS.MARKETING_LEADS_DELETE);
  const listingState = useListingQueryState({
    defaultLimit: 25,
    filterKeys: LEAD_LIST_FILTER_KEYS,
  });
  const {
    page,
    limit,
    q,
    sortBy,
    sortOrder,
    filters,
    setPage,
    setLimit,
    setQ,
    setFilters,
    setSort,
    clearFilters,
    listReturnTo,
  } = listingState;

  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuLead, setMenuLead] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [leadToDelete, setLeadToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [reloadTrigger, setReloadTrigger] = useState(0);

  const handleMenuOpen = useCallback((event, row) => {
    event.stopPropagation();
    setMenuAnchor(event.currentTarget);
    setMenuLead(row);
  }, []);

  const handleMenuClose = useCallback(() => {
    setMenuAnchor(null);
    setMenuLead(null);
  }, []);

  const handleView = useCallback(() => {
    if (menuLead?.id) openMarketingLeadInNewTab(menuLead.id, "view");
    handleMenuClose();
  }, [menuLead, handleMenuClose]);

  const handleEdit = useCallback(() => {
    if (menuLead?.id) openMarketingLeadInNewTab(menuLead.id, "edit");
    handleMenuClose();
  }, [menuLead, handleMenuClose]);

  const handleDeleteClick = useCallback(() => {
    if (!menuLead?.id) return;
    setLeadToDelete(menuLead);
    setDeleteDialogOpen(true);
    handleMenuClose();
  }, [menuLead, handleMenuClose]);

  const handleDeleteConfirm = useCallback(async () => {
    if (!leadToDelete?.id) return;
    setDeleting(true);
    try {
      await marketingLeadsService.deleteMarketingLead(leadToDelete.id);
      setDeleteDialogOpen(false);
      setLeadToDelete(null);
      setReloadTrigger((p) => p + 1);
      toastSuccess("Marketing lead deleted");
    } catch (err) {
      toastError(err.response?.data?.message || err.message || "Failed to delete lead");
    } finally {
      setDeleting(false);
    }
  }, [leadToDelete]);

  const defaultDatesAppliedRef = useRef(false);

  useEffect(() => {
    if (defaultDatesAppliedRef.current) return;
    if (filters.created_from || filters.created_to) {
      defaultDatesAppliedRef.current = true;
      return;
    }
    const hasDrilldownFilter = DRILLDOWN_FILTER_KEYS.some((key) => {
      const value = filters[key];
      if (Array.isArray(value)) return value.length > 0;
      return value != null && String(value).trim() !== "";
    });
    if (hasDrilldownFilter) {
      defaultDatesAppliedRef.current = true;
      return;
    }
    defaultDatesAppliedRef.current = true;
    setFilters(
      {
        ...filters,
        created_from: DEFAULT_FILTER_LAST_30_DAYS.created_from,
        created_to: DEFAULT_FILTER_LAST_30_DAYS.created_to,
      },
      false
    );
  }, [filters, setFilters]);

  const fetchLeads = useCallback(async (params) => {
    const res = await marketingLeadsService.getMarketingLeads(params);
    const result = res?.result ?? res?.data ?? res;
    if (Array.isArray(result)) {
      return {
        data: result,
        meta: {
          total: result.length,
          page: params.page || 1,
          pages: 1,
          limit: params.limit || 25,
        },
      };
    }
    if (result?.data && result?.meta) {
      return { data: result.data, meta: result.meta };
    }
    return res;
  }, []);

  const columns = useMemo(
    () => [
      {
        field: "actions",
        label: "Actions",
        sortable: false,
        isActionColumn: true,
        render: (row) => (
          <Box display="flex" gap={0.5} alignItems="center" onClick={(e) => e.stopPropagation()}>
            <IconButton size="small" onClick={(e) => handleMenuOpen(e, row)} sx={{ p: 0.5 }} aria-label="Actions">
              <MoreVertIcon fontSize="small" />
            </IconButton>
          </Box>
        ),
      },
      {
        field: "lead_number",
        label: "Lead No",
        sortable: true,
        render: (row) => (
          <span className="text-primary cursor-pointer hover:underline">
            {row.lead_number || `ML-${row.id}`}
          </span>
        ),
      },
      {
        field: "customer_name",
        label: "Name",
        sortable: true,
        render: (row) => (
          <span className="inline-flex items-center gap-1 font-semibold text-xs text-foreground">
            {isFacebookMarketingLead(row) && (
              <span
                className="inline-flex shrink-0 text-[#1877F2]"
                title={row.tags?.fb_form_name || "Facebook Lead"}
              >
                <IconBrandFacebook className="size-3.5" />
              </span>
            )}
            {(row.customer_name || "-").toUpperCase()}
          </span>
        ),
      },
      {
        field: "mobile_number",
        label: "Mobile",
        render: (row) => (
          <span className="inline-flex items-center gap-1 text-[0.75rem] text-primary">
            <IconPhone className="size-3.5" /> {row.mobile_number}
          </span>
        ),
      },
      {
        field: "address",
        label: "Address",
        render: (row) => {
          const text = String(row.address || "").trim();
          if (!text) return "-";
          const isLong = text.length > 48;
          const preview = (
            <span className="block max-w-[220px] truncate text-[0.75rem]">{text}</span>
          );
          if (!isLong) return preview;
          return (
            <Tooltip title={text} placement="top">
              {preview}
            </Tooltip>
          );
        },
      },
      {
        field: "branch_name",
        label: "Branch",
        render: (row) => row.branch_name || "-",
      },
      {
        field: "inquiry_source_name",
        label: "Source",
        render: (row) => row.inquiry_source_name || "-",
      },
      {
        field: "campaign_name",
        label: "Campaign",
        render: (row) => row.campaign_name || "-",
      },
      {
        field: "status",
        label: "Status",
        render: (row) => {
          return (
            <span
              className={cn("px-2 py-0.5 rounded-full text-[10px] uppercase font-semibold tracking-wide border border-transparent whitespace-nowrap", getStatusBadgeVariant(row.status))}
            >
              {(row.status || "new").replace(/_/g, " ")}
            </span>
          );
        },
      },
      {
        field: "pipeline_status",
        label: "Progress",
        sortable: false,
        render: (row) => <LeadPipelineStatus lead={row} />,
      },
      {
        field: "priority",
        label: "Priority",
        render: (row) => {
          return (
            <span
              className={cn("px-2 py-0.5 rounded-full text-[10px] uppercase font-semibold tracking-wide border border-transparent whitespace-nowrap", getPriorityBadgeVariant(row.priority))}
            >
              {row.priority || "medium"}
            </span>
          );
        },
      },
      {
        field: "expected_capacity_kw",
        label: "Capacity",
        render: (row) =>
          row.expected_capacity_kw ? `${row.expected_capacity_kw} kW` : "-",
      },
      {
        field: "expected_project_cost",
        label: "Expected Value",
        render: (row) =>
          row.expected_project_cost != null
            ? `₹${Number(row.expected_project_cost).toLocaleString()}`
            : "-",
      },
      {
        field: "assigned_to_name",
        label: "Assigned To",
        render: (row) => row.assigned_to_name || "Unassigned",
      },
      {
        field: "next_follow_up_at",
        label: "Next Follow-Up",
        render: (row) => {
          const nextFollowUp =
            row.next_follow_up_at &&
            moment(row.next_follow_up_at).format("DD-MM-YYYY HH:mm");
          return nextFollowUp || "Not scheduled";
        },
      },
      {
        field: "last_call_outcome",
        label: "Last Outcome",
        render: (row) => row.last_call_outcome || "-",
      },
      {
        field: "city_name",
        label: "City",
        render: (row) => row.city_name || "-",
      },
      {
        field: "created_at",
        label: "Created",
        render: (row) =>
          row.created_at ? moment(row.created_at).format("DD-MM-YYYY") : "-",
      },
    ],
    [handleMenuOpen]
  );

  const filterParams = useMemo(() => {
    const entries = [];
    Object.entries(filters || {}).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        const cleaned = value
          .map((v) => String(v).trim())
          .filter((v) => v !== "");
        if (cleaned.length) {
          entries.push([key, cleaned.join(",")]);
        }
      } else if (value != null && String(value).trim() !== "") {
        entries.push([key, value]);
      }
    });
    const obj = Object.fromEntries(entries);
    const hasStatusFilter = Array.isArray(filters?.status)
      ? filters.status.length > 0
      : filters?.status != null && String(filters.status).trim() !== "";
    if (!hasStatusFilter && !obj.not_status) {
      obj.not_status = "junk";
    }
    return obj;
  }, [filters]);

  return (
    <div className="w-full h-full flex flex-col min-h-0">
      <LeadListFilterPanel
        values={filters}
        onApply={(v) => setFilters(v)}
        onClear={clearFilters}
        defaultOpen={false}
        showPipelineFilters
      />
      <div className="flex-1 min-h-0 flex flex-col">
        <PaginatedTable
          key={`${reloadTrigger}-${JSON.stringify(filterParams)}`}
          columns={columns}
          fetcher={fetchLeads}
          showSearch={false}
          size="small"
          moduleKey="marketing-leads"
          height="100%"
          filterParams={filterParams}
          page={page}
          limit={limit}
          q={q}
          sortBy={sortBy || "id"}
          sortOrder={sortOrder || "desc"}
          onPageChange={(zeroBased) => setPage(zeroBased + 1)}
          onRowsPerPageChange={setLimit}
          onQChange={setQ}
          onSortChange={setSort}
          onRowClick={(row) => openMarketingLeadInNewTab(row.id, "view")}
          persistScrollbars
        />
        <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={handleMenuClose} anchorOrigin={{ vertical: "bottom", horizontal: "right" }} transformOrigin={{ vertical: "top", horizontal: "right" }}>
          <MenuItem onClick={handleView}>
            <ListItemIcon>
              <VisibilityIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>View</ListItemText>
          </MenuItem>
          {menuLead && !NON_EDITABLE_STATUSES.includes(menuLead.status) && (
            <MenuItem onClick={handleEdit}>
              <ListItemIcon>
                <EditIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>Edit</ListItemText>
            </MenuItem>
          )}
          {canDeleteMarketingLead &&
            menuLead &&
            !NON_EDITABLE_STATUSES.includes(menuLead.status) && (
              <MenuItem onClick={handleDeleteClick} sx={{ color: "error.main" }}>
                <ListItemIcon>
                  <DeleteIcon fontSize="small" color="error" />
                </ListItemIcon>
                <ListItemText>Delete</ListItemText>
              </MenuItem>
            )}
        </Menu>
        <AlertDialog
          open={deleteDialogOpen}
          onOpenChange={(open) => {
            if (!open) {
              setDeleteDialogOpen(false);
              setLeadToDelete(null);
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete marketing lead</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete{" "}
                {leadToDelete?.lead_number || `ML-${leadToDelete?.id}`}
                {leadToDelete?.customer_name
                  ? ` (${leadToDelete.customer_name})`
                  : ""}
                ? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={handleDeleteConfirm}
                disabled={deleting}
                loading={deleting}
              >
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </div>
  );
}
