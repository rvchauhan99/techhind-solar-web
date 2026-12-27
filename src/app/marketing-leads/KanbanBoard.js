"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  Box,
  Chip,
  IconButton,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  Tooltip,
  Typography,
  Grid,
  CircularProgress,
} from "@mui/material";
import PhoneIcon from "@mui/icons-material/Phone";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import EditIcon from "@mui/icons-material/Edit";
import VisibilityIcon from "@mui/icons-material/Visibility";
import DeleteIcon from "@mui/icons-material/Delete";
import marketingLeadsService from "@/services/marketingLeadsService";
import LeadPipelineStatus from "@/components/marketing-leads/LeadPipelineStatus";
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
import moment from "moment";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import AddCallDetailsForm from "./components/AddCallDetailsForm";
import useKanbanColumns, { KANBAN_PAGE_SIZE } from "@/hooks/useKanbanColumns";
import KanbanColumnFooter from "@/components/common/KanbanColumnFooter";

const COLUMN_WIDTH = 320;
const COLUMN_HEIGHT = "100%";

const NON_EDITABLE_STATUSES = ["converted", "not_interested", "junk"];

const openMarketingLeadInNewTab = (id, page = "view") => {
  if (!id) return;
  window.open(`/marketing-leads/${page}?id=${id}`, "_blank", "noopener,noreferrer");
};

/**
 * `statuses`: lead statuses shown in the column. `null` = catch-all for any status that is
 * not owned by another column (legacy `contacted` lives in "viewed").
 */
const STATUS_COLUMNS = [
  { key: "new", title: "New", color: "#0ea5e9", statuses: null },
  { key: "viewed", title: "Viewed", color: "#6366f1", statuses: ["viewed", "contacted"] },
  { key: "follow_up", title: "Follow Up", color: "#f97316", statuses: ["follow_up"] },
  { key: "converted", title: "Converted", color: "#16a34a", statuses: ["converted"] },
  { key: "not_interested", title: "Not Interested", color: "#94a3b8", statuses: ["not_interested"] },
];

const COLUMN_KEYS = STATUS_COLUMNS.map((c) => c.key);
const OWNED_STATUSES = STATUS_COLUMNS.flatMap((c) => c.statuses || []);

const splitCsv = (value) =>
  String(value ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

/** Column a lead belongs to (mirrors the per-column query rules). */
function columnKeyForStatus(status) {
  const s = String(status || "new");
  const col = STATUS_COLUMNS.find((c) => c.statuses?.includes(s));
  return col ? col.key : "new";
}

/**
 * Query params for one column page, or `null` when the user's status filter excludes the column.
 * `apiFilters` are the already-built list filters (comma-joined multi-values).
 */
function buildColumnParams(colKey, apiFilters, page) {
  const col = STATUS_COLUMNS.find((c) => c.key === colKey);
  if (!col) return null;
  const params = { ...apiFilters, page, limit: KANBAN_PAGE_SIZE };
  const userStatuses = splitCsv(apiFilters?.status);

  if (col.statuses) {
    const statuses = userStatuses.length
      ? col.statuses.filter((s) => userStatuses.includes(s))
      : col.statuses;
    if (!statuses.length) return null;
    params.status = statuses.join(",");
    return params;
  }

  // Catch-all column: everything not owned by another column.
  if (userStatuses.length) {
    const statuses = userStatuses.filter((s) => s === "new" || !OWNED_STATUSES.includes(s));
    if (!statuses.length) return null;
    params.status = statuses.join(",");
  }
  const notStatuses = Array.from(new Set([...splitCsv(apiFilters?.not_status), ...OWNED_STATUSES]));
  params.not_status = notStatuses.join(",");
  return params;
}

/**
 * Kanban board with per-column lazy loading.
 * `filters`: built list filters (no page/limit). `reloadKey`: bump to reload every column.
 */
export default function KanbanBoard({ filters, reloadKey = 0 }) {
  const { user } = useAuth();
  const canDeleteMarketingLead = useRoleAccess(RBAC_CONFIG_KEYS.MARKETING_LEADS_DELETE);
  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuLead, setMenuLead] = useState(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [leadToDelete, setLeadToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  /** New identity on every filter apply / clear so the hook reloads all columns. */
  const resetSignal = useMemo(() => ({}), [filters, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchPage = useCallback(async (colKey, page) => {
    const params = buildColumnParams(colKey, filtersRef.current || {}, page);
    if (!params) return null;
    return marketingLeadsService.getMarketingLeadsPage(params);
  }, []);

  const { cols, setCols, refreshColumns, handleColumnScroll, bindColumnEl } = useKanbanColumns({
    columnKeys: COLUMN_KEYS,
    fetchPage,
    resetSignal,
  });
  const [followUpDialogOpen, setFollowUpDialogOpen] = useState(false);
  const [pendingLeadId, setPendingLeadId] = useState(null);
  const [pendingLead, setPendingLead] = useState(null);
  const [pendingToStatus, setPendingToStatus] = useState(null);
  const pointerStart = useRef({ x: 0, y: 0 });

  const handleMenuOpen = (event, lead) => {
    event.stopPropagation();
    setMenuAnchor(event.currentTarget);
    setMenuLead(lead);
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
    setMenuLead(null);
  };

  const handleView = () => {
    if (menuLead?.id) openMarketingLeadInNewTab(menuLead.id, "view");
    handleMenuClose();
  };

  const handleEdit = () => {
    if (menuLead?.id) openMarketingLeadInNewTab(menuLead.id, "edit");
    handleMenuClose();
  };

  const handleDeleteClick = () => {
    if (!menuLead?.id) return;
    setLeadToDelete(menuLead);
    setDeleteDialogOpen(true);
    handleMenuClose();
  };

  const handleDeleteConfirm = useCallback(async () => {
    if (!leadToDelete?.id) return;
    setDeleting(true);
    try {
      await marketingLeadsService.deleteMarketingLead(leadToDelete.id);
      setDeleteDialogOpen(false);
      setLeadToDelete(null);
      toastSuccess("Marketing lead deleted");
      refreshColumns([columnKeyForStatus(leadToDelete.status)]);
    } catch (err) {
      toastError(err.response?.data?.message || err.message || "Failed to delete lead");
    } finally {
      setDeleting(false);
    }
  }, [leadToDelete, refreshColumns]);

  /** After a stage change only the source and destination columns need fresh data. */
  const refreshAfterStageChange = useCallback(
    async (lead, toStatus) => {
      setUpdatingStatus(true);
      try {
        await refreshColumns([columnKeyForStatus(lead?.status), columnKeyForStatus(toStatus)]);
      } finally {
        setUpdatingStatus(false);
      }
    },
    [refreshColumns]
  );

  const openFollowUpDialog = (lead, toStatus) => {
    if (!lead?.id || !toStatus) return;
    setPendingLeadId(lead.id);
    setPendingLead(lead);
    setPendingToStatus(toStatus);
    setFollowUpDialogOpen(true);
  };

  const closeFollowUpDialog = () => {
    setFollowUpDialogOpen(false);
    setPendingLeadId(null);
    setPendingLead(null);
    setPendingToStatus(null);
  };

  const outcomeForStatus = (statusKey) => {
    if (statusKey === "follow_up") return "follow_up";
    if (statusKey === "converted") return "converted";
    if (statusKey === "viewed") return "viewed";
    if (statusKey === "not_interested") return "not_interested";
    return "";
  };

  const getOutcomeRulesForStatus = (statusKey) => {
    if (statusKey === "viewed") return { forcedOutcome: "viewed", allowedOutcomes: null };
    if (statusKey === "follow_up") return { forcedOutcome: null, allowedOutcomes: ["follow_up", "no_answer", "switched_off"] };
    if (statusKey === "not_interested") return { forcedOutcome: null, allowedOutcomes: ["not_interested", "wrong_number"] };
    if (statusKey === "converted") return { forcedOutcome: "converted", allowedOutcomes: null };
    return { forcedOutcome: null, allowedOutcomes: null };
  };

  const pendingStatusTitle =
    STATUS_COLUMNS.find((c) => c.key === pendingToStatus)?.title || pendingToStatus || "";

  /** Stable reference so AddCallDetailsForm reset effect does not run on every parent re-render. */
  const followUpDefaultValues = useMemo(
    () => ({ outcome: outcomeForStatus(pendingToStatus) }),
    [pendingToStatus]
  );

  const onDragEnd = async (result) => {
    const { destination, source } = result;
    if (!destination) return;

    const sourceColKey = source.droppableId;
    const destColKey = destination.droppableId;

    if (sourceColKey === destColKey) {
      if (source.index === destination.index) return;
      setCols((prev) => {
        const srcCol = prev[sourceColKey];
        const srcItems = Array.from(srcCol.items);
        const [moved] = srcItems.splice(source.index, 1);
        srcItems.splice(destination.index, 0, moved);
        return { ...prev, [sourceColKey]: { ...srcCol, items: srcItems } };
      });
      return;
    }

    const sourceColumn = cols[sourceColKey];
    const leadItem = sourceColumn?.items?.[source.index];
    if (!leadItem) return;

    const currentStatus = leadItem.status || sourceColKey;

    // Block any status updates for non-editable leads
    if (NON_EDITABLE_STATUSES.includes(String(currentStatus || "").toLowerCase())) {
      return;
    }

    // Mandatory follow-up for any cross-column move
    openFollowUpDialog(leadItem, destColKey);
  };

  return (
    <Paper
      sx={{
        display: "flex",
        flexDirection: "column",
        height: COLUMN_HEIGHT,
        p: 0,
      }}
    >
      <DragDropContext onDragEnd={onDragEnd}>
        <Box
          sx={{
            flex: 1,
            overflowX: "auto",
            overflowY: "hidden",
            whiteSpace: "nowrap",
            scrollbarGutter: "stable",
            scrollbarWidth: "thin",
            msOverflowStyle: "auto",
            "&::-webkit-scrollbar": {
              width: 8,
              height: 8,
            },
            "&::-webkit-scrollbar-track": {
              background: "#f1f1f1",
            },
            "&::-webkit-scrollbar-thumb": {
              background: "#888",
              borderRadius: 4,
            },
            "&::-webkit-scrollbar-thumb:hover": {
              background: "#555",
            },
          }}
        >
          <Grid container spacing={2} wrap="nowrap" sx={{ height: "100%" }}>
            {COLUMN_KEYS.map((colKey) => {
              const colCfg = STATUS_COLUMNS.find((c) => c.key === colKey);
              const col = cols[colKey] || { items: [], total: 0, loading: false };

              return (
                <Grid
                  key={colKey}
                  sx={{
                    flex: "0 0 auto",
                    display: "flex",
                  }}
                >
                  <Paper
                    elevation={0}
                    sx={{
                      p: 0.5,
                      borderRadius: 1,
                      border: 1,
                      borderColor: "divider",
                      width: COLUMN_WIDTH,
                      minWidth: COLUMN_WIDTH,
                      maxWidth: COLUMN_WIDTH,
                      height: COLUMN_HEIGHT,
                      minHeight: COLUMN_HEIGHT,
                      maxHeight: COLUMN_HEIGHT,
                      display: "flex",
                      flexDirection: "column",
                      overflow: "hidden",
                    }}
                  >
                    <Stack
                      direction="row"
                      alignItems="center"
                      justifyContent="space-between"
                      sx={{
                        mb: 0.5,
                        px: 1,
                        py: 0.25,
                        borderRadius: 1,
                        bgcolor: colCfg?.color || "#0ea5e9",
                        color: "#fff",
                      }}
                    >
                      <Typography variant="subtitle2" fontWeight={700}>
                        {colCfg?.title || colKey}
                      </Typography>
                      <Chip
                        label={col.loading ? "…" : col.total}
                        size="small"
                        sx={{
                          bgcolor: "rgba(255,255,255,0.2)",
                          color: "#fff",
                          height: 20,
                        }}
                      />
                    </Stack>

                    <Droppable droppableId={colKey}>
                      {(provided, snapshot) => (
                        <Box
                          ref={(el) => {
                            provided.innerRef(el);
                            bindColumnEl(colKey, el);
                          }}
                          {...provided.droppableProps}
                          onScroll={(e) => handleColumnScroll(colKey, e)}
                          sx={{
                              flex: 1,
                              overflowY: "scroll",
                              scrollbarGutter: "stable",
                              pr: 0.5,
                              pb: 4,
                              scrollbarWidth: "thin",
                              msOverflowStyle: "auto",
                              "&::-webkit-scrollbar": { width: 8 },
                              "&::-webkit-scrollbar-track": {
                                background: "#f1f1f1",
                              },
                              "&::-webkit-scrollbar-thumb": {
                                background: "#888",
                                borderRadius: 4,
                              },
                              "&::-webkit-scrollbar-thumb:hover": {
                                background: "#555",
                              },
                              outline: snapshot.isDraggingOver ? "2px dashed #1976d2" : "none",
                              outlineOffset: "-2px",
                              transition: "outline 0.15s ease",
                            }}
                        >
                          {col.items.map((lead, index) => {
                            const nextFollowUp =
                              lead.next_follow_up_at &&
                              moment(lead.next_follow_up_at).format("DD-MM-YYYY HH:mm");
                            const createdAt =
                              lead.created_at && moment(lead.created_at).format("DD-MM-YYYY");

                            const isDragDisabled = NON_EDITABLE_STATUSES.includes(
                              String(lead.status || "").toLowerCase()
                            );

                            return (
                              <Draggable
                                key={String(lead.id)}
                                draggableId={String(lead.id)}
                                index={index}
                                isDragDisabled={isDragDisabled}
                              >
                                {(dragProvided, dragSnapshot) => (
                                  <Paper
                                    ref={dragProvided.innerRef}
                                    {...dragProvided.draggableProps}
                                    {...dragProvided.dragHandleProps}
                                    elevation={0}
                                    onPointerDown={(e) => {
                                      pointerStart.current = { x: e.clientX, y: e.clientY };
                                    }}
                                    onClick={(e) => {
                                      if (e.target.closest?.("button, [role='button'], a")) return;
                                      const dx = Math.abs(e.clientX - pointerStart.current.x);
                                      const dy = Math.abs(e.clientY - pointerStart.current.y);
                                      if (dx > 5 || dy > 5) return;
                                      openMarketingLeadInNewTab(lead.id, "view");
                                    }}
                                    sx={{
                                      mb: 0.5,
                                      p: 0.5,
                                      borderRadius: 1,
                                      border: 1,
                                      borderColor: dragSnapshot.isDragging
                                        ? "primary.main"
                                        : "divider",
                                      opacity: isDragDisabled ? 0.75 : 1,
                                      cursor: isDragDisabled ? "not-allowed" : "grab",
                                      boxShadow: dragSnapshot.isDragging ? 4 : 0,
                                    }}
                                  >
                                    <Stack
                                      direction="row"
                                      alignItems="center"
                                      justifyContent="space-between"
                                      spacing={0.5}
                                      mb={0.5}
                                    >
                                      <Typography
                                        component="span"
                                        variant="caption"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openMarketingLeadInNewTab(lead.id, "view");
                                        }}
                                        sx={{
                                          fontWeight: 600,
                                          color: "primary.main",
                                          cursor: "pointer",
                                          "&:hover": { textDecoration: "underline" },
                                        }}
                                      >
                                        #{lead.lead_number || lead.id}
                                      </Typography>
                                      <Stack direction="row" alignItems="center" spacing={0.25}>
                                        {lead.campaign_name && (
                                          <Chip
                                            label={lead.campaign_name}
                                            size="small"
                                            sx={{
                                              height: 18,
                                              fontSize: "0.62rem",
                                            }}
                                          />
                                        )}
                                        <IconButton
                                          size="small"
                                          onClick={(e) => handleMenuOpen(e, lead)}
                                          sx={{ p: 0.25 }}
                                          aria-label="Actions"
                                        >
                                          <MoreVertIcon fontSize="small" />
                                        </IconButton>
                                      </Stack>
                                    </Stack>

                                    <Typography variant="body2" sx={{ fontWeight: 700, mb: 0.5 }}>
                                      {lead.customer_name || "-"}
                                    </Typography>

                                    {lead.pipeline_status ? (
                                      <Box sx={{ mb: 0.5 }}>
                                        <LeadPipelineStatus lead={lead} />
                                      </Box>
                                    ) : null}

                                    {String(lead.address || "").trim() ? (
                                      <Tooltip
                                        title={String(lead.address).trim()}
                                        disableHoverListener={
                                          String(lead.address).trim().length <= 48
                                        }
                                        placement="top"
                                      >
                                        <Typography
                                          variant="caption"
                                          color="text.secondary"
                                          noWrap
                                          sx={{ display: "block", mb: 0.5, maxWidth: "100%" }}
                                        >
                                          {lead.address}
                                        </Typography>
                                      </Tooltip>
                                    ) : null}

                                    <Stack spacing={0.25}>
                                      {lead.mobile_number && (
                                        <Typography
                                          variant="caption"
                                          color="primary"
                                          sx={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: 0.5,
                                          }}
                                        >
                                          <PhoneIcon sx={{ fontSize: 14 }} />
                                          {lead.mobile_number}
                                        </Typography>
                                      )}
                                      {lead.inquiry_source_name && (
                                        <Typography variant="caption" color="text.secondary">
                                          Source: {lead.inquiry_source_name}
                                        </Typography>
                                      )}
                                      {lead.branch_name && (
                                        <Typography variant="caption" color="text.secondary">
                                          Branch: {lead.branch_name}
                                        </Typography>
                                      )}
                                      {lead.assigned_to_name && (
                                        <Typography variant="caption" color="text.secondary">
                                          Assigned: {lead.assigned_to_name}
                                        </Typography>
                                      )}
                                      {nextFollowUp && (
                                        <Typography variant="caption" color="text.secondary">
                                          Next F/U: {nextFollowUp}
                                        </Typography>
                                      )}
                                      {createdAt && (
                                        <Typography variant="caption" color="text.secondary">
                                          Created: {createdAt}
                                        </Typography>
                                      )}
                                    </Stack>
                                  </Paper>
                                )}
                              </Draggable>
                            );
                          })}

                          {provided.placeholder}

                          <KanbanColumnFooter
                            col={col}
                            colKey={colKey}
                            title={colCfg?.title}
                          />
                        </Box>
                      )}
                    </Droppable>
                  </Paper>
                </Grid>
              );
            })}
          </Grid>
        </Box>
      </DragDropContext>

      <Menu
        anchorEl={menuAnchor}
        open={Boolean(menuAnchor)}
        onClose={handleMenuClose}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <MenuItem onClick={handleView}>
          <ListItemIcon>
            <VisibilityIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="View" />
        </MenuItem>
        {menuLead && !NON_EDITABLE_STATUSES.includes(menuLead.status) && (
          <MenuItem onClick={handleEdit}>
            <ListItemIcon>
              <EditIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary="Edit" />
          </MenuItem>
        )}
        {canDeleteMarketingLead &&
          menuLead &&
          !NON_EDITABLE_STATUSES.includes(menuLead.status) && (
            <MenuItem onClick={handleDeleteClick} sx={{ color: "error.main" }}>
              <ListItemIcon>
                <DeleteIcon fontSize="small" color="error" />
              </ListItemIcon>
              <ListItemText primary="Delete" />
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
              {leadToDelete?.customer_name ? ` (${leadToDelete.customer_name})` : ""}? This
              action cannot be undone.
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

      {updatingStatus && (
        <Box
          sx={{
            position: "fixed",
            top: 16,
            right: 16,
            bgcolor: "background.paper",
            p: 1,
            borderRadius: 1,
            boxShadow: 3,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 1,
          }}
        >
          <CircularProgress size={18} />
          <Typography variant="caption" sx={{ fontWeight: 600 }}>
            Updating…
          </Typography>
        </Box>
      )}

      <Dialog open={followUpDialogOpen} onOpenChange={(open) => !open && closeFollowUpDialog()}>
        <DialogContent className="sm:max-w-3xl" showCloseButton>
          <DialogHeader>
            <DialogTitle>
              Add Call Details {pendingStatusTitle ? `→ ${pendingStatusTitle}` : ""}
            </DialogTitle>
          </DialogHeader>
          {pendingToStatus === "not_interested" ? (
            <div className="text-sm text-muted-foreground">
              Next follow-up date is not required for not interested leads.
            </div>
          ) : pendingToStatus && pendingToStatus !== "converted" ? (
            <div className="text-sm text-muted-foreground">
              Follow-up is mandatory when changing lead stage.
            </div>
          ) : null}
          <div className="pt-2">
            {followUpDialogOpen && pendingLeadId ? (
            <AddCallDetailsForm
              key={`${pendingLeadId}-${pendingToStatus}`}
              leadId={pendingLeadId}
              lead={pendingLead}
              forcedStatus={pendingToStatus}
              forcedOutcome={pendingToStatus ? getOutcomeRulesForStatus(pendingToStatus).forcedOutcome : null}
              allowedOutcomes={pendingToStatus ? getOutcomeRulesForStatus(pendingToStatus).allowedOutcomes : null}
              skipNextFollowUp={pendingToStatus === "not_interested"}
              defaultValues={followUpDefaultValues}
              onSaved={async () => {
                const movedLead = pendingLead;
                const toStatus = pendingToStatus;
                closeFollowUpDialog();
                await refreshAfterStageChange(movedLead, toStatus);
              }}
              onConverted={async () => {
                const movedLead = pendingLead;
                closeFollowUpDialog();
                await refreshAfterStageChange(movedLead, "converted");
              }}
            />
            ) : null}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={closeFollowUpDialog}>
              Cancel
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Paper>
  );
}

