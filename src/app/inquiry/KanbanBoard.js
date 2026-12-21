"use client";

import {
  Box,
  Chip,
  Divider,
  Grid,
  IconButton,
  Menu,
  MenuItem,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  Tooltip,
  Typography,
  Modal,
} from "@mui/material";
import Input from "@/components/common/Input";
import PhoneIcon from "@mui/icons-material/Phone";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import EditIcon from "@mui/icons-material/Edit";
import CloseIcon from "@mui/icons-material/Close";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import ShoppingCartIcon from "@mui/icons-material/ShoppingCart";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import FollowupForm from "@/app/followup/components/FollowupForm";
import SiteVisitForm from "@/app/site-visit/components/SiteVisitForm";
import DocumentUploadForm from "../inquiry/components/DocumentUploadForm";
import MarkDeadModal from "../inquiry/components/MarkDeadModal";
import followupService from "@/services/followupService";
import { formatSiteVisitUploadError } from '@/lib/siteVisitMedia';
import siteVisitService from "@/services/siteVisitService";
import inquiryService from "@/services/inquiryService";
import inquiryDocumentsService from "@/services/inquiryDocumentsService";
import { Snackbar, Alert, CircularProgress } from "@mui/material";
import BlockIcon from "@mui/icons-material/Block";
import VisibilityIcon from "@mui/icons-material/Visibility";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import MapIcon from "@mui/icons-material/Map";
import EventRepeatIcon from "@mui/icons-material/EventRepeat";
import { toastSuccess, toastError } from "@/utils/toast";
import SiteVisitDetailsDrawer from "@/components/common/SiteVisitDetailsDrawer";

const COLUMN_WIDTH = 330;
const COLUMN_HEIGHT = "100%"; // Let the parent container control the height
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { useCallback, useMemo, useRef, useState } from "react";
import useKanbanColumns, { KANBAN_PAGE_SIZE } from "@/hooks/useKanbanColumns";
import KanbanColumnFooter from "@/components/common/KanbanColumnFooter";
import { useRouter } from "next/navigation";

// ===== Helpers =====
const kwLabel = (kw) => `${Number(kw || 0).toFixed(2)} KW`;

const SITE_VISIT_FLAG_META = {
  not_assigned: { label: "Not Assigned", color: "error" },
  assigned: { label: "Assigned", color: "warning" },
  done: { label: "Site Visit Done", color: "success" },
};

const STATUS_COLUMNS = {
  New: { id: "new", title: "New", color: "#dc3545" },
  Connected: { id: "connected", title: "Connected", color: "#17a2b8" },
  "Site Visit Done": {
    id: "siteVisit",
    title: "Site Visit Done",
    color: "#ffc107",
    fontColor: 'black',
  },
  Quotation: { id: "quotation", title: "Quotation", color: "#ffc107", fontColor: 'black' },
  "Under Discussion": {
    id: "discussion",
    title: "Under Discussion",
    color: "#28a745",
  },
  Converted: { id: "converted", title: "Converted", color: "#6c757d" },
};

// Map column ID to status name
const getStatusFromColumnId = (columnId) => {
  const statusMap = {
    new: "New",
    connected: "Connected",
    siteVisit: "Site Visit Done",
    quotation: "Quotation",
    discussion: "Under Discussion",
  };
  return statusMap[columnId] || null;
};

// Map status name to column ID
const getColumnIdFromStatus = (status) => {
  const columnIdMap = {
    "New": "new",
    "Connected": "connected",
    "Site Visit Done": "siteVisit",
    "Quotation": "quotation",
    "Under Discussion": "discussion",
  };
  return columnIdMap[status] || "new";
};

const COLUMN_KEYS = Object.values(STATUS_COLUMNS).map((c) => c.id);

// Column id -> inquiry status (the Converted column is not draggable-to, but it still has a status)
const COLUMN_STATUS = {
  new: "New",
  connected: "Connected",
  siteVisit: "Site Visit Done",
  quotation: "Quotation",
  discussion: "Under Discussion",
  converted: "Converted",
};

/**
 * Query params for one column page, or `null` when the column must stay empty.
 * `filters` are the active list filters (single-value `status` select, optional `is_dead`).
 * Default list excludes Converted, so that column only loads when the Stage filter asks for it.
 */
const buildColumnParams = (colId, filters, page) => {
  const columnStatus = COLUMN_STATUS[colId];
  if (!columnStatus) return null;
  const userStatus = String(filters?.status ?? "").trim();
  if (userStatus && userStatus !== "all" && userStatus !== columnStatus) return null;
  if (!userStatus && columnStatus === "Converted") return null;
  return {
    ...filters,
    status: columnStatus,
    page,
    limit: KANBAN_PAGE_SIZE,
    include_totals: true,
  };
};

// Validation rules for status transitions
const ALLOWED_TRANSITIONS = {
  "New": ["Connected", "Site Visit Done", "Quotation"],
  "Connected": ["Site Visit Done", "Quotation"],
  "Site Visit Done": ["Quotation"],
  "Quotation": ["Under Discussion"],
  "Under Discussion": [], // Cannot move from Under Discussion
};

// Validate if a drag is allowed
const isDragAllowed = (sourceStatus, destinationStatus) => {
  // No backward movement allowed
  const statusOrder = ["New", "Connected", "Site Visit Done", "Quotation", "Under Discussion"];
  const sourceIndex = statusOrder.indexOf(sourceStatus);
  const destIndex = statusOrder.indexOf(destinationStatus);

  if (sourceIndex === -1 || destIndex === -1) return false;

  // Check if moving forward
  if (destIndex <= sourceIndex) return false;

  // Check if transition is allowed based on rules
  const allowedTargets = ALLOWED_TRANSITIONS[sourceStatus] || [];
  if (!allowedTargets.includes(destinationStatus)) return false;

  // Special rule: Under Discussion can only be moved from Quotation
  if (destinationStatus === "Under Discussion" && sourceStatus !== "Quotation") {
    return false;
  }

  return true;
};

/** Raw inquiry row -> Kanban card item. */
const toCardItem = (inq) => ({
  id: String(inq.id),
  inquiryNumber: inq.inquiry_number,
  source: inq.inquiry_source,
  kw: inq.capacity,
  customerName: inq.customer_name,
  inquiryBy: inq.inquiry_by,
  mobile: inq.mobile_number,
  projectScheme: inq.project_scheme,
  handledBy: inq.handled_by,
  dateOfInquiry: inq.date_of_inquiry,
  assignedOn: inq.assigned_on || inq.date_of_inquiry,
  nextReminder: inq.next_reminder_date,
  status: inq.status, // Store original status
  siteVisitFlag: inq.site_visit_flag || "not_assigned",
  siteVisitId: inq.site_visit_id || null,
});

const modalStyle = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  width: "90%",
  maxWidth: 700,
  bgcolor: "background.paper",
  boxShadow: 24,
  borderRadius: 1,
  p: 4,
  maxHeight: "90vh",
  overflowY: "auto",
};
const siteVisitModalStyle = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  width: "90%",
  maxWidth: 1000,
  bgcolor: "background.paper",
  boxShadow: 24,
  borderRadius: 1,
  p: 4,
  maxHeight: "90vh",
  overflowY: "auto",
};

/**
 * Inquiry Kanban with per-column lazy loading (20 per column, scroll for more).
 * `filters`: active list filters incl. `is_dead` (no page/limit). `reloadKey`: bump to reload all columns.
 */
export default function KanbanBoard({ filters, reloadKey = 0 }) {
  const router = useRouter();

  const filtersRef = useRef(filters);
  filtersRef.current = filters;
  /** New identity on every filter apply / clear so the hook reloads all columns. */
  const resetSignal = useMemo(() => ({}), [filters, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const fetchPage = useCallback(async (colId, page) => {
    const params = buildColumnParams(colId, filtersRef.current || {}, page);
    if (!params) return null;
    const { items, total, pages, meta } = await inquiryService.getInquiriesPage(params);
    return { items, total, pages, extra: { kw: Number(meta?.total_capacity || 0) } };
  }, []);

  const { cols, setCols, refreshColumns, handleColumnScroll, bindColumnEl } = useKanbanColumns({
    columnKeys: COLUMN_KEYS,
    fetchPage,
    resetSignal,
    errorMessage: "Failed to load inquiries",
  });

  /** Reload the loaded columns (cards stay visible while refreshing). */
  const onRefresh = useCallback(() => refreshColumns(), [refreshColumns]);

  // Raw rows currently loaded (menu / drag / quotation handlers look the original row up by id).
  const inquiries = useMemo(() => COLUMN_KEYS.flatMap((k) => cols[k]?.items || []), [cols]);

  // Board model for rendering: raw rows mapped to card items, per column.
  const data = useMemo(() => {
    const columns = {};
    Object.values(STATUS_COLUMNS).forEach((cfg) => {
      columns[cfg.id] = { ...cfg, items: (cols[cfg.id]?.items || []).map(toCardItem) };
    });
    return { columns, columnOrder: COLUMN_KEYS };
  }, [cols]);

  const [menuAnchor, setMenuAnchor] = useState(null);
  const [menuInquiryId, setMenuInquiryId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [siteVisitModalOpen, setSiteVisitModalOpen] = useState(false);
  const [siteVisitMode, setSiteVisitMode] = useState("complete"); // complete | assign | edit
  const [editingSiteVisitId, setEditingSiteVisitId] = useState(null);
  const [siteVisitFormDefaults, setSiteVisitFormDefaults] = useState(null);
  const [siteVisitDetailsOpen, setSiteVisitDetailsOpen] = useState(false);
  const [siteVisitDetailsRecord, setSiteVisitDetailsRecord] = useState(null);
  const [documentModalOpen, setDocumentModalOpen] = useState(false);
  const [markDeadModalOpen, setMarkDeadModalOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [siteVisitLoading, setSiteVisitLoading] = useState(false);
  const [documentLoading, setDocumentLoading] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [siteVisitServerError, setSiteVisitServerError] = useState(null);
  const [documentServerError, setDocumentServerError] = useState(null);
  const [selectedInquiryId, setSelectedInquiryId] = useState(null);
  const [dragError, setDragError] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [dragState, setDragState] = useState({ isDragging: false, sourceStatus: null, destinationStatus: null, isValid: true });
  const [pendingDragStatus, setPendingDragStatus] = useState(null); // Store destination status for followup modal
  const [siteVisitBadgeMenu, setSiteVisitBadgeMenu] = useState({ anchor: null, item: null });

  // Totals per column come from the server (whole filtered set), not just the loaded cards.
  const totals = useMemo(() => {
    const out = {};
    for (const key of data.columnOrder) {
      const col = cols[key];
      out[key] = { count: col?.total ?? 0, kw: col?.extra?.kw ?? 0, loading: !!col?.loading };
    }
    return out;
  }, [data, cols]);

  const handleMenuOpen = (event, item) => {
    setMenuAnchor(event.currentTarget);
    setMenuInquiryId(item?.id || null);
  };

  const handleMenuClose = () => {
    setMenuAnchor(null);
    setMenuInquiryId(null);
  };

  const handleViewInquiry = () => {
    if (menuInquiryId) {
      router.push(`/inquiry/${menuInquiryId}`);
    }
    handleMenuClose();
  };

  const handleViewInNewTab = () => {
    if (menuInquiryId) {
      window.open(`/inquiry/${menuInquiryId}`, "_blank", "noopener,noreferrer");
    }
    handleMenuClose();
  };

  const handleEdit = () => {
    if (menuInquiryId) {
      router.push(`/inquiry/edit?id=${menuInquiryId}`);
    }
    handleMenuClose();
  };

  const handleCall = () => {
    if (menuInquiryId) {
      handleOpenModal(menuInquiryId);
    }
  };

  const handleQuotation = () => {
    const inquiry = inquiries.find((inq) => String(inq.id) === menuInquiryId);

    router.push(
      `/quotation/add?inquiry=${encodeURIComponent(JSON.stringify(inquiry))}`
    );

    handleMenuClose();
  };


  const handleUploadDocuments = () => {
    if (menuInquiryId) {
      setSelectedInquiryId(menuInquiryId);
      setDocumentModalOpen(true);
      setDocumentServerError(null);
    }
    handleMenuClose();
  };

  const handleConvertToOrder = async () => {
    if (!menuInquiryId) return;

    try {
      // Navigate to order add page with only inquiry ID
      router.push(`/order/add?inquiryId=${menuInquiryId}`);
    } catch (err) {
      setDragError("Failed to navigate to order page");
    }
    handleMenuClose();
  };

  const handleOpenDocumentModal = (inquiryId) => {
    setSelectedInquiryId(inquiryId);
    setDocumentModalOpen(true);
    setDocumentServerError(null);
    handleMenuClose();
  };

  const handleCloseDocumentModal = () => {
    // Don't close if there's an error - user must acknowledge the error first
    if (documentServerError) {
      return;
    }
    setDocumentModalOpen(false);
    setSelectedInquiryId(null);
    setDocumentServerError(null);
  };

  const handleDocumentSubmit = async (payload) => {
    setDocumentLoading(true);
    setDocumentServerError(null);
    try {
      await inquiryDocumentsService.createInquiryDocument(payload);
      // Only close modal on success
      setDocumentModalOpen(false);
      setDocumentServerError(null);
      setSelectedInquiryId(null);
      toastSuccess("Document uploaded successfully");
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      // Extract error message from response - check multiple possible locations
      let errorMessage = "Failed to upload document";

      if (err.response) {
        // Check if data is a string (sometimes axios doesn't parse JSON)
        const responseData = err.response.data;
        if (typeof responseData === 'string') {
          try {
            const parsed = JSON.parse(responseData);
            errorMessage = parsed.message || parsed.error?.message || errorMessage;
          } catch (e) {
            errorMessage = responseData || errorMessage;
          }
        } else if (responseData && typeof responseData === 'object') {
          // Try different possible locations for the error message
          errorMessage =
            responseData.message ||
            responseData.error?.message ||
            responseData.error ||
            err.response.statusText ||
            err.message ||
            "Failed to upload document";
        } else {
          errorMessage = err.response.statusText || err.message || errorMessage;
        }
      } else if (err.message) {
        errorMessage = err.message;
      }

      // Set error state - this will prevent modal from closing
      setDocumentServerError(errorMessage);
      toastError(errorMessage);
      // DO NOT close modal on error - keep it open so user can see the error
      // Modal will remain open because we're not calling handleCloseDocumentModal()
      // Note: Form state is preserved so user can fix and retry
    } finally {
      setDocumentLoading(false);
    }
  };

  const handleOpenModal = (inquiryId) => {
    setSelectedInquiryId(inquiryId);
    setModalOpen(true);
    setServerError(null);
    handleMenuClose();
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setSelectedInquiryId(null);
    setPendingDragStatus(null);
    setServerError(null);
  };

  const handleOpenSiteVisitModal = (inquiryId, mode = "complete") => {
    setSelectedInquiryId(inquiryId);
    setSiteVisitMode(mode);
    setEditingSiteVisitId(null);
    setSiteVisitFormDefaults(
      mode === "assign"
        ? {
            inquiry_id: inquiryId || "",
            visit_status: "Pending",
            isFromInquiry: true,
          }
        : {
            inquiry_id: inquiryId || "",
            visit_status: "Visited",
            isFromInquiry: true,
          }
    );
    setSiteVisitModalOpen(true);
    setSiteVisitServerError(null);
    handleMenuClose();
  };

  const handleAssignSiteVisit = () => {
    if (menuInquiryId) {
      handleOpenSiteVisitModal(menuInquiryId, "assign");
    }
  };

  const handleScheduleRevisit = () => {
    if (menuInquiryId) {
      handleOpenSiteVisitModal(menuInquiryId, "assign");
    }
  };

  const handleCloseSiteVisitBadgeMenu = () => {
    setSiteVisitBadgeMenu({ anchor: null, item: null });
  };

  const handleCloseSiteVisitModal = () => {
    setSiteVisitModalOpen(false);
    setSelectedInquiryId(null);
    setSiteVisitMode("complete");
    setEditingSiteVisitId(null);
    setSiteVisitFormDefaults(null);
    setSiteVisitServerError(null);
  };

  const handleOpenSiteVisitDetails = async (siteVisitId) => {
    if (!siteVisitId) return;
    try {
      const response = await siteVisitService.getById(siteVisitId);
      const result = response?.result ?? response;
      setSiteVisitDetailsRecord(result);
      setSiteVisitDetailsOpen(true);
    } catch (err) {
      toastError(err.response?.data?.message || err.message || "Failed to load site visit");
    }
  };

  const handleEditAssignedSiteVisit = async (inquiryId, siteVisitId) => {
    if (!siteVisitId) {
      handleOpenSiteVisitModal(inquiryId, "assign");
      return;
    }
    try {
      const response = await siteVisitService.getById(siteVisitId);
      const result = response?.result ?? response;
      setSelectedInquiryId(inquiryId);
      setSiteVisitMode("edit");
      setEditingSiteVisitId(result.id);
      setSiteVisitFormDefaults({
        id: result.id,
        inquiry_id: result.inquiry_id ? String(result.inquiry_id) : String(inquiryId),
        visit_status: result.visit_status || "Pending",
        schedule_on: result.schedule_on ? String(result.schedule_on).slice(0, 10) : "",
        schedule_remarks: result.schedule_remarks ?? "",
        visit_assign_to: result.visit_assign_to ?? "",
        remarks: result.remarks ?? "",
        isFromInquiry: true,
      });
      setSiteVisitModalOpen(true);
      setSiteVisitServerError(null);
      handleMenuClose();
    } catch (err) {
      toastError(err.response?.data?.message || err.message || "Failed to load site visit");
    }
  };

  const handleSiteVisitBadgeClick = (e, item) => {
    e.stopPropagation();
    e.preventDefault();
    const flag = item.siteVisitFlag || "not_assigned";
    if (flag === "not_assigned") {
      handleOpenSiteVisitModal(item.id, "assign");
      return;
    }
    if (flag === "assigned") {
      handleEditAssignedSiteVisit(item.id, item.siteVisitId);
      return;
    }
    setSiteVisitBadgeMenu({ anchor: e.currentTarget, item });
  };

  const handleSubmit = async (payload) => {
    setLoading(true);
    setServerError(null);
    try {
      await followupService.createFollowup(payload);
      toastSuccess("Followup created successfully");
      handleCloseModal();
      // Refresh inquiries list after successful followup creation
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      const errorMessage = err.response?.data?.message || err.message || "Failed to create followup";
      setServerError(errorMessage);
      toastError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAsDead = () => {
    if (menuInquiryId) {
      setSelectedInquiryId(menuInquiryId);
      setMarkDeadModalOpen(true);
    }
    handleMenuClose();
  };

  const handleSiteVisitSubmit = async (formData, files) => {
    setSiteVisitLoading(true);
    setSiteVisitServerError(null);
    try {
      const payload = {
        ...formData,
        inquiry_id: selectedInquiryId || formData.inquiry_id,
      };

      if (siteVisitMode === "edit" && editingSiteVisitId) {
        await siteVisitService.update(editingSiteVisitId, {
          visit_status: payload.visit_status,
          visit_assign_to: payload.visit_assign_to,
          schedule_on: payload.schedule_on,
          schedule_remarks: payload.schedule_remarks,
          remarks: payload.remarks,
        });
        toastSuccess("Site visit updated successfully");
      } else {
        await siteVisitService.create(payload, files);
        toastSuccess(
          siteVisitMode === "assign"
            ? "Site visit assigned successfully"
            : "Site visit created successfully"
        );
      }
      handleCloseSiteVisitModal();
      if (onRefresh) {
        await onRefresh();
      }
    } catch (err) {
      const errorMessage = formatSiteVisitUploadError(err);
      setSiteVisitServerError(errorMessage);
    } finally {
      setSiteVisitLoading(false);
    }
  };

  // Track drag updates to show visual feedback
  const onDragUpdate = (update) => {
    const { destination, source, draggableId } = update;

    if (!destination) {
      setDragState({ isDragging: true, sourceStatus: null, destinationStatus: null, isValid: true });
      return;
    }

    const sourceColKey = source.droppableId;
    const destColKey = destination.droppableId;

    // Same column - always valid
    if (sourceColKey === destColKey) {
      setDragState({ isDragging: true, sourceStatus: null, destinationStatus: null, isValid: true });
      return;
    }

    // Different columns - validate
    const sourceStatus = getStatusFromColumnId(sourceColKey);
    const destinationStatus = getStatusFromColumnId(destColKey);

    // Get the inquiry item being moved
    const sourceColumn = data.columns[sourceColKey];
    const inquiryItem = sourceColumn?.items[source.index];

    if (!inquiryItem) {
      setDragState({ isDragging: true, sourceStatus, destinationStatus, isValid: false });
      return;
    }

    // Get the current status of the inquiry from original inquiries data
    const originalInquiry = inquiries.find((inq) => String(inq.id) === inquiryItem.id);
    const currentStatus = originalInquiry?.status || sourceStatus;

    // Validate the drag
    const isValid = isDragAllowed(currentStatus, destinationStatus);
    setDragState({
      isDragging: true,
      sourceStatus: currentStatus,
      destinationStatus,
      isValid
    });
  };

  // Handle drag start
  const onDragStart = (start) => {
    setDragState({ isDragging: true, sourceStatus: null, destinationStatus: null, isValid: true });
  };

  // Drag & Drop handler
  const onDragEnd = async (result) => {
    // Reset drag state
    setDragState({ isDragging: false, sourceStatus: null, destinationStatus: null, isValid: true });

    const { destination, source } = result;
    if (!destination) return;

    const sourceColKey = source.droppableId;
    const destColKey = destination.droppableId;

    // If moving within same column (reordering), allow it without validation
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

    // Moving between columns - validate the transition
    const sourceStatus = getStatusFromColumnId(sourceColKey);
    const destinationStatus = getStatusFromColumnId(destColKey);

    // Get the inquiry item being moved
    const sourceColumn = data.columns[sourceColKey];
    const inquiryItem = sourceColumn.items[source.index];

    if (!inquiryItem) {
      return; // Silently block - no error message
    }

    // Get the current status of the inquiry from original inquiries data
    const originalInquiry = inquiries.find((inq) => String(inq.id) === inquiryItem.id);
    const currentStatus = originalInquiry?.status || sourceStatus;

    // Validate the drag - if invalid, just return without updating (will snap back)
    if (!isDragAllowed(currentStatus, destinationStatus)) {
      return; // Block the drag silently
    }

    // Check if this transition requires a followup (New → Connected)
    // If moving from "New" to "Connected", show followup modal instead of directly updating
    if (currentStatus === "New" && destinationStatus === "Connected") {
      // Open followup modal with pre-filled inquiry_id and destination status
      setSelectedInquiryId(inquiryItem.id);
      setPendingDragStatus(destinationStatus);
      setModalOpen(true);
      setServerError(null);
      // Don't update status here - followup creation will handle it
      return;
    }

    // Check if this transition requires a site visit (any status → Site Visit Done)
    // If moving to "Site Visit Done", show site visit modal instead of directly updating
    if (destinationStatus === "Site Visit Done") {
      // Open site visit modal with pre-filled inquiry_id (Visited / complete flow)
      setSelectedInquiryId(inquiryItem.id);
      setSiteVisitMode("complete");
      setEditingSiteVisitId(null);
      setSiteVisitFormDefaults({
        inquiry_id: inquiryItem.id || "",
        visit_status: "Visited",
        isFromInquiry: true,
      });
      setSiteVisitModalOpen(true);
      setSiteVisitServerError(null);
      // Don't update status here - site visit creation will handle it
      return;
    }

    // Check if moving to "Quotation"
    if (destinationStatus === "Quotation") {
      router.push(
        `/quotation/add?inquiry=${encodeURIComponent(JSON.stringify(originalInquiry))}`
      );
      // Don't update status here - quotation creation will handle it
      return;
    }

    // For other valid transitions, update status directly in backend
    setUpdatingStatus(true);
    setDragError(null);

    try {
      // Update inquiry status in backend
      await inquiryService.updateInquiry(inquiryItem.id, {
        status: destinationStatus,
      });

      // Update local state after successful backend update, then reload only the two columns involved
      setCols((prev) => {
        const srcCol = prev[sourceColKey];
        const dstCol = prev[destColKey];

        const srcItems = Array.from(srcCol.items);
        const [moved] = srcItems.splice(source.index, 1);
        if (!moved) return prev;

        const dstItems = Array.from(dstCol.items);
        dstItems.splice(destination.index, 0, { ...moved, status: destinationStatus });

        return {
          ...prev,
          [sourceColKey]: { ...srcCol, items: srcItems },
          [destColKey]: { ...dstCol, items: dstItems },
        };
      });

      await refreshColumns([sourceColKey, destColKey]);
    } catch (err) {
      const errorMessage = err.response?.data?.message || err.message || "Failed to update inquiry status";
      setDragError(errorMessage);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const calculateKanbanBoardHeight = () => {
    // Optimized height for dense ERP view
    return `calc(100vh - 125px)`;
  };

  const calculateDroppableHeight = () => {
    // Dense ERP view
    return `calc(100vh - 145px)`;
  };

  return (
    <Paper
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        padding: 0.5,
        backgroundColor: "transparent",
      }}
    >

      <DragDropContext
        onDragStart={onDragStart}
        onDragUpdate={onDragUpdate}
        onDragEnd={onDragEnd}
      >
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
          <Grid container spacing={1} wrap="nowrap" sx={{ height: "100%" }}>
            {data.columnOrder.map((colKey) => {
              const col = data.columns[colKey];
              const total = totals[colKey];

              return (
                <Grid
                  key={col.id}
                  sx={{
                    flex: "0 0 auto", // 🔥 column stays fixed width
                    display: "flex",
                  }}
                >
                  <Paper
                    elevation={0}
                      sx={{
                        p: 1.5,
                        borderRadius: 1,
                        border: 1,
                        borderColor: "divider",
                        // 🔒 fixed size box (the one you highlighted)
                        width: COLUMN_WIDTH,
                        minWidth: COLUMN_WIDTH,
                        maxWidth: COLUMN_WIDTH,
                        height: "100%",

                        display: "flex",
                        flexDirection: "column",
                        overflowX: "auto",
                      }}
                  >
                    {/* Each column's list is a Droppable and scrolls independently */}
                    <Droppable droppableId={col.id}>
                      {(provided, snapshot) => {
                        // Check if this is an invalid drop target
                        const isInvalidTarget = dragState.isDragging &&
                          snapshot.isDraggingOver &&
                          dragState.destinationStatus === getStatusFromColumnId(col.id) &&
                          !dragState.isValid;

                        return (
                          <Box
                            ref={(el) => {
                              provided.innerRef(el);
                              bindColumnEl(col.id, el);
                            }}
                            {...provided.droppableProps}
                            onScroll={(e) => handleColumnScroll(col.id, e)}
                            sx={{
                              flex: 1, // fill the Paper vertically
                              minHeight: 0,
                              height: "100%",
                              overflowY: "scroll",
                              scrollbarGutter: "stable",
                              pr: 0.5,
                              pb: 4, // Add padding at bottom to prevent cutting off
                              boxSizing: "border-box",
                              outline: isInvalidTarget
                                ? "3px solid red"
                                : snapshot.isDraggingOver
                                  ? "2px dashed #1976d2"
                                  : "none",
                              outlineOffset: "-2px",
                              backgroundColor: isInvalidTarget ? "rgba(255, 0, 0, 0.05)" : "transparent",
                              cursor: isInvalidTarget ? "not-allowed" : snapshot.isDraggingOver ? "move" : "default",
                              position: "relative",
                              transition: "all 0.2s ease",
                              scrollbarWidth: "thin",
                              msOverflowStyle: "auto",
                              "&::-webkit-scrollbar": {
                                width: 8,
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
                            {/* Block indicator overlay */}
                            {isInvalidTarget && (
                              <Box
                                sx={{
                                  position: "absolute",
                                  top: "50%",
                                  left: "50%",
                                  transform: "translate(-50%, -50%)",
                                  zIndex: 10,
                                  display: "flex",
                                  flexDirection: "column",
                                  alignItems: "center",
                                  gap: 1,
                                  pointerEvents: "none",
                                }}
                              >
                                <BlockIcon
                                  sx={{
                                    fontSize: 48,
                                    color: "error.main",
                                    filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.3))",
                                  }}
                                />
                                <Typography
                                  variant="body2"
                                  sx={{
                                    bgcolor: "error.main",
                                    color: "white",
                                    px: 2,
                                    py: 0.5,
                                    borderRadius: 1,
                                    fontWeight: 600,
                                  }}
                                >
                                  Invalid Move
                                </Typography>
                              </Box>
                            )}
                            {/* Sticky header inside the scroll area */}
                            <Stack
                              direction="row"
                              alignItems="center"
                              justifyContent="space-between"
                              sx={{
                                position: "sticky",
                                top: 0,
                                zIndex: 2,
                                bgcolor: col.color,
                                color: col.fontColor ? col.fontColor : "#fff",
                                pt: 1,
                                pb: 1,
                                px: 1.5,
                                mb: 1,
                                borderRadius: 1,
                              }}
                            >
                              <Typography variant="subtitle1" fontWeight={700}>
                                {col.title}
                              </Typography>
                              <Stack
                                direction="row"
                                spacing={1}
                                alignItems="center"
                              >
                                <Typography variant="body2" fontWeight={600}>
                                  {total.loading ? "…" : kwLabel(total.kw)}
                                </Typography>
                                <Typography variant="body2" fontWeight={600}>
                                  ({total.loading ? "…" : total.count})
                                </Typography>
                              </Stack>
                            </Stack>

                            {col.items.map((item, index) => (
                              <Draggable
                                key={item.id}
                                draggableId={item.id}
                                index={index}
                              >
                                {(dragProvided, dragSnapshot) => (
                                  <Paper
                                    ref={dragProvided.innerRef}
                                    {...dragProvided.draggableProps}
                                    {...dragProvided.dragHandleProps}
                                    sx={{
                                      mb: 1,
                                      p: 1,
                                      borderRadius: 1,
                                      border: 1,
                                      borderColor: dragSnapshot.isDragging
                                        ? "primary.main"
                                        : "divider",
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: 0.5,
                                      width: "100%",
                                      minWidth: 0,
                                      boxSizing: "border-box",
                                      overflow: "hidden",
                                      wordBreak: "break-word",
                                      "& .MuiChip-root": {
                                        maxWidth: "100%",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      },
                                      boxShadow: dragSnapshot.isDragging ? 4 : 0,
                                      background: (t) =>
                                        t.palette.background.paper,
                                    }}
                                  >
                                    {/* Top row: Inquiry # + Source + Capacity + SV badge + actions */}
                                    <Stack
                                      direction="row"
                                      alignItems="center"
                                      justifyContent="space-between"
                                      sx={{ flexWrap: "wrap", gap: 0.5 }}
                                    >
                                      <Stack
                                        direction="row"
                                        spacing={0.5}
                                        sx={{ flexWrap: "wrap", alignItems: "center", minWidth: 0 }}
                                      >
                                        <Typography
                                          variant="caption"
                                          sx={{
                                            color: "primary.main",
                                            fontWeight: 600,
                                          }}
                                        >
                                          #{item.inquiryNumber || item.id}
                                        </Typography>
                                        {item.source && (
                                          <Typography
                                            variant="caption"
                                            color="text.secondary"
                                          >
                                            {item.source}
                                          </Typography>
                                        )}
                                        <Chip
                                          size="small"
                                          label={kwLabel(item.kw)}
                                          color="success"
                                          sx={{ height: 20 }}
                                        />
                                      </Stack>
                                      <Tooltip title="More actions">
                                        <IconButton
                                          size="small"
                                          sx={{ flex: "0 0 auto" }}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            e.preventDefault();
                                            handleMenuOpen(e, item);
                                          }}
                                        >
                                          <MoreVertIcon fontSize="small" />
                                        </IconButton>
                                      </Tooltip>
                                    </Stack>

                                    {/* Customer name */}
                                    {item.customerName && (
                                      <Typography
                                        variant="body2"
                                        sx={{
                                          fontWeight: 700,
                                          lineHeight: 1.2,
                                          overflowWrap: "break-word",
                                          wordBreak: "break-word",
                                          whiteSpace: "normal",
                                        }}
                                        title={item.customerName}
                                      >
                                        {item.customerName}
                                      </Typography>
                                    )}

                                    {/* Inquiry By / Mobile / Project Scheme / Handled By / Dates */}
                                    <Stack spacing={0.2} mt={0.5}>
                                      {item.inquiryBy && (
                                        <Typography
                                          variant="caption"
                                          color="text.secondary"
                                        >
                                          Inquiry By: <b>{item.inquiryBy}</b>
                                        </Typography>
                                      )}
                                      {item.mobile && (
                                        <Stack direction="row" spacing={0.5} alignItems="center">
                                          <Typography
                                            variant="caption"
                                            color="text.secondary"
                                            sx={{ userSelect: "text", cursor: "text" }}
                                            onMouseDown={(e) => e.stopPropagation()}
                                            onTouchStart={(e) => e.stopPropagation()}
                                          >
                                            <b>{item.mobile}</b>
                                          </Typography>
                                          <Tooltip title="Copy mobile number">
                                            <IconButton
                                              size="small"
                                              sx={{ p: 0.25 }}
                                              onMouseDown={(e) => e.stopPropagation()}
                                              onTouchStart={(e) => e.stopPropagation()}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                navigator.clipboard
                                                  .writeText(String(item.mobile || ""))
                                                  .then(() => toastSuccess("Mobile number copied"))
                                                  .catch(() => toastError("Failed to copy mobile number"));
                                              }}
                                            >
                                              <ContentCopyIcon sx={{ fontSize: 12 }} />
                                            </IconButton>
                                          </Tooltip>
                                        </Stack>
                                      )}
                                      {/* {item.projectScheme && (
                                      <Typography
                                        variant="caption"
                                        color="text.secondary"
                                      >
                                        
                                      </Typography>
                                    )} */}
                                      {item.handledBy && (
                                        <Typography
                                          variant="caption"
                                          color="text.secondary"
                                        >
                                          Handled By: <b>{item.handledBy}</b>
                                        </Typography>
                                      )}
                                      {(() => {
                                        const flag = item.siteVisitFlag || "not_assigned";
                                        const meta = SITE_VISIT_FLAG_META[flag] || SITE_VISIT_FLAG_META.not_assigned;
                                        return (
                                          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ minHeight: 20 }}>
                                            <Typography variant="caption" color="text.secondary">
                                              Site Visit Status:
                                            </Typography>
                                            <Tooltip title={meta.label}>
                                              <Chip
                                                size="small"
                                                label={meta.label}
                                                color={meta.color}
                                                onClick={(e) => handleSiteVisitBadgeClick(e, item)}
                                                onKeyDown={(e) => {
                                                  if (e.key === "Enter" || e.key === " ") {
                                                    handleSiteVisitBadgeClick(e, item);
                                                  }
                                                }}
                                                tabIndex={0}
                                                aria-label={`Site visit status: ${meta.label}`}
                                                sx={{
                                                  height: 20,
                                                  fontSize: "0.65rem",
                                                  cursor: "pointer",
                                                  maxWidth: 110,
                                                }}
                                              />
                                            </Tooltip>
                                          </Stack>
                                        );
                                      })()}
                                      {item.dateOfInquiry && (
                                        <Typography
                                          variant="caption"
                                          color="text.secondary"
                                        >
                                          Date of Inquiry: {item.dateOfInquiry}
                                        </Typography>
                                      )}
                                      {item.assignedOn && (
                                        <Typography
                                          variant="caption"
                                          color="text.secondary"
                                        >
                                          Assigned On: {item.assignedOn}
                                        </Typography>
                                      )}
                                      {item.nextReminder && (
                                        <Typography
                                          variant="caption"
                                          color="text.secondary"
                                        >
                                          <AccessTimeIcon
                                            sx={{ fontSize: 12, mr: 0.3 }}
                                          />{" "}
                                          Next Reminder: {item.nextReminder}
                                        </Typography>
                                      )}
                                    </Stack>

                                  </Paper>
                                )}
                              </Draggable>
                            ))}
                            {provided.placeholder}
                            <KanbanColumnFooter
                              col={cols[col.id] || { items: [], loading: false }}
                              colKey={col.id}
                              title={col.title}
                              emptyLabel="No inquiries"
                            />
                          </Box>
                        );
                      }}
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
        <MenuItem onClick={handleViewInquiry}>
          <ListItemIcon>
            <VisibilityIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="View" />
        </MenuItem>
        <MenuItem onClick={handleViewInNewTab}>
          <ListItemIcon>
            <OpenInNewIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="View in New Tab" />
        </MenuItem>
        <MenuItem onClick={handleEdit}>
          <ListItemIcon>
            <EditIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Edit" />
        </MenuItem>
        <MenuItem onClick={handleCall}>
          <ListItemIcon>
            <PhoneIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Create Followup" />
        </MenuItem>
        {(() => {
          const inquiry = inquiries.find((inq) => String(inq.id) === menuInquiryId);
          const flag = inquiry?.site_visit_flag || "not_assigned";
          if (flag === "assigned") return null;
          return (
            <MenuItem onClick={flag === "done" ? handleScheduleRevisit : handleAssignSiteVisit}>
              <ListItemIcon>
                {flag === "done" ? (
                  <EventRepeatIcon fontSize="small" />
                ) : (
                  <MapIcon fontSize="small" />
                )}
              </ListItemIcon>
              <ListItemText primary={flag === "done" ? "Schedule Revisit" : "Assign Site Visit"} />
            </MenuItem>
          );
        })()}
        <MenuItem onClick={() => handleQuotation()}>
          <ListItemIcon>
            <UploadFileIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Create Quotation" />
        </MenuItem>
        <MenuItem onClick={handleUploadDocuments}>
          <ListItemIcon>
            <UploadFileIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Upload Documents" />
        </MenuItem>
        {(() => {
          const inquiry = inquiries.find((inq) => String(inq.id) === menuInquiryId);
          const canConvert = inquiry?.status === "Quotation" || inquiry?.status === "Under Discussion";
          return canConvert ? (
            <MenuItem onClick={handleConvertToOrder}>
              <ListItemIcon>
                <ShoppingCartIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText primary="Convert to Order" />
            </MenuItem>
          ) : null;
        })()}
        <MenuItem onClick={handleMarkAsDead}>
          <ListItemIcon>
            <BlockIcon fontSize="small" color="error" />
          </ListItemIcon>
          <ListItemText sx={{ color: "error.main" }}>Mark as Dead</ListItemText>
        </MenuItem>
      </Menu>

      <Menu
        anchorEl={siteVisitBadgeMenu.anchor}
        open={Boolean(siteVisitBadgeMenu.anchor)}
        onClose={handleCloseSiteVisitBadgeMenu}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
      >
        <MenuItem
          onClick={() => {
            handleOpenSiteVisitDetails(siteVisitBadgeMenu.item?.siteVisitId);
            handleCloseSiteVisitBadgeMenu();
          }}
        >
          <ListItemIcon>
            <VisibilityIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="View Details" />
        </MenuItem>
        <MenuItem
          onClick={() => {
            handleOpenSiteVisitModal(siteVisitBadgeMenu.item?.id, "assign");
            handleCloseSiteVisitBadgeMenu();
          }}
        >
          <ListItemIcon>
            <EventRepeatIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText primary="Schedule Revisit" />
        </MenuItem>
      </Menu>

      {/* Create Followup Modal */}
      <Modal open={modalOpen} onClose={handleCloseModal}>
        <Box sx={modalStyle}>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6">Create Followup</Typography>
            <IconButton onClick={handleCloseModal} size="small" color="error">
              <CloseIcon />
            </IconButton>
          </Box>
          <FollowupForm
            defaultValues={{
              inquiry_id: selectedInquiryId || "",
              inquiry_status: pendingDragStatus || "",
              isFromInquiry: true
            }}
            onSubmit={handleSubmit}
            loading={loading}
            serverError={serverError}
            onClearServerError={() => setServerError(null)}
            onCancel={handleCloseModal}
          />
        </Box>
      </Modal>

      {/* Site Visit Modal */}
      <Modal open={siteVisitModalOpen} onClose={handleCloseSiteVisitModal}>
        <Box sx={siteVisitModalStyle}>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6">
              {siteVisitMode === "assign"
                ? "Assign Site Visit"
                : siteVisitMode === "edit"
                  ? "Edit Site Visit"
                  : "Add Site Visit"}
            </Typography>
            <IconButton onClick={handleCloseSiteVisitModal} size="small" color="error">
              <CloseIcon />
            </IconButton>
          </Box>
          <SiteVisitForm
            defaultValues={
              siteVisitFormDefaults || {
                inquiry_id: selectedInquiryId || "",
                isFromInquiry: true,
              }
            }
            onSubmit={handleSiteVisitSubmit}
            loading={siteVisitLoading}
            serverError={siteVisitServerError}
            onClearServerError={() => setSiteVisitServerError(null)}
            onCancel={handleCloseSiteVisitModal}
          />
        </Box>
      </Modal>

      <SiteVisitDetailsDrawer
        open={siteVisitDetailsOpen}
        onClose={() => {
          setSiteVisitDetailsOpen(false);
          setSiteVisitDetailsRecord(null);
        }}
        siteVisit={siteVisitDetailsRecord}
      />

      {/* Upload Documents Modal */}
      <Modal
        open={documentModalOpen}
        disableEscapeKeyDown={!!documentServerError}
        onClose={(event, reason) => {
          console.log("Modal onClose called, reason:", reason, "error:", documentServerError);
          // Prevent closing if there's an error (backdrop click or ESC key)
          if (documentServerError) {
            console.log("Preventing modal close due to error");
            event?.preventDefault?.();
            return;
          }
          handleCloseDocumentModal();
        }}
      >
        <Box sx={modalStyle}>
          <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
            <Typography variant="h6">Upload Document</Typography>
            <IconButton
              onClick={() => {
                // Only allow closing if there's no error
                if (!documentServerError) {
                  setDocumentModalOpen(false);
                  setSelectedInquiryId(null);
                  setDocumentServerError(null);
                }
              }}
              size="small"
              color="error"
              disabled={!!documentServerError}
            >
              <CloseIcon />
            </IconButton>
          </Box>
          <DocumentUploadForm
            defaultValues={{ inquiry_id: selectedInquiryId || "" }}
            inquiryId={selectedInquiryId}
            onSubmit={handleDocumentSubmit}
            loading={documentLoading}
            serverError={documentServerError}
            onClearServerError={() => setDocumentServerError(null)}
            onCancel={() => {
              // Only allow closing if there's no error
              if (!documentServerError) {
                setDocumentModalOpen(false);
                setSelectedInquiryId(null);
                setDocumentServerError(null);
              }
            }}
          />
        </Box>
      </Modal>

      <MarkDeadModal
        open={markDeadModalOpen}
        onClose={() => {
          setMarkDeadModalOpen(false);
          setSelectedInquiryId(null);
        }}
        inquiryId={selectedInquiryId}
        onRefresh={onRefresh}
      />

      {/* Error Snackbar - only for backend errors */}
      {dragError && (
        <Snackbar
          open={!!dragError}
          autoHideDuration={6000}
          onClose={() => setDragError(null)}
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
        >
          <Alert onClose={() => setDragError(null)} severity="error" sx={{ width: "100%" }}>
            {dragError}
          </Alert>
        </Snackbar>
      )}

      {/* Status Update Loading Indicator */}
      {updatingStatus && (
        <Box
          sx={{
            position: "fixed",
            top: 16,
            right: 16,
            bgcolor: "background.paper",
            p: 2,
            borderRadius: 1,
            boxShadow: 3,
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: 1,
          }}
        >
          <CircularProgress size={20} />
          <Typography variant="body2">Updating status...</Typography>
        </Box>
      )}
    </Paper>
  );
}
