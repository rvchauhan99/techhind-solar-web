"use client";

import { itemRuleLabel } from "@/constants/projectOptions";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import mastersService, { uploadLocationHierarchy, downloadLocationHierarchySample } from "@/services/mastersService";

// Masters that belong to the State → District → Taluka → Village → Pincode chain.
const LOCATION_MODELS = new Set(["state.model", "district.model", "taluka.model", "city.model", "pincode.model"]);
// Where a location row came from. Old values are kept (inactive) so old records still show them.
const LOCATION_SOURCE_LABELS = { lgd: "Government", legacy: "Old value", manual: "Added here", merged: "Merged" };
import PaginatedTable from "@/components/common/PaginatedTable";
import PaginationControls from "@/components/common/PaginationControls";
import MasterForm from "./components/MasterForm";
import SearchInput from "@/components/common/SearchInput";
import Loader from "@/components/common/Loader";
import { Button as ThemeButton } from "@/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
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
import { cn } from "@/lib/utils";
import { DIALOG_FORM_MEDIUM } from "@/utils/formConstants";
import { useAuth } from "@/hooks/useAuth";
import { useListingQueryState } from "@/hooks/useListingQueryState";
import { toastSuccess, toastError } from "@/utils/toast";

import { usePageHeader } from "@/components/layout/nav/NavContext";
import { buildTermsTypeOptions, termsTypeLabel } from "@/constants/termsAndConditions";
import { entryStageValueLabel, getEntryStageConfig, orderStageLabel } from "@/utils/commissionEntryStage";
import { formatRupeesInteger } from "@/utils/orderFormatters";
const VISIBILITY_OPTIONS = [
    { value: "active", label: "Yes" },
    { value: "inactive", label: "No" },
    { value: "all", label: "All" },
];
const BOOLEAN_OPTIONS = [
    { value: "true", label: "Yes" },
    { value: "false", label: "No" },
];

/** Human-readable labels for specific master fields (otherwise derived from snake_case). */
const MASTER_FIELD_LABEL_OVERRIDES = {
    allow_b2b_sales: "Allow B2B sales",
    allow_in_extra_materials: "Allow in extra materials",
};

const TERMS_CONDITIONS_MODEL = "termsAndConditions.model";
const PLATFORM_CONFIG_MODEL = "platform_config.model";
const USER_ID_ALLOWLIST_CONFIG_KEYS = new Set([
    "po_inward.import.allowed_approver_user_ids",
    "order.cancel.allowed_user_ids",
    "pending_order.kyc.allowed_user_ids",
    "b2b_sales_order.pnl_allowed_user_ids",
]);

const isUserIdAllowlistConfigKey = (configKey) =>
    USER_ID_ALLOWLIST_CONFIG_KEYS.has(String(configKey || "").trim());

const parseUserIdList = (raw) => {
    if (raw == null || raw === "") return [];
    let parsed = raw;
    if (typeof raw === "string") {
        try {
            parsed = JSON.parse(raw);
        } catch (_) {
            return [];
        }
    }
    if (!Array.isArray(parsed)) return [];
    return parsed.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
};

/** Resolve user-ID allowlist JSON → emails for list display (display-only; storage stays IDs). */
const enrichPlatformConfigApproverEmails = async (rows) => {
    if (!Array.isArray(rows) || rows.length === 0) return rows;
    const targetRows = rows.filter((r) => isUserIdAllowlistConfigKey(r?.config_key));
    if (targetRows.length === 0) return rows;

    const idSet = new Set();
    targetRows.forEach((r) => {
        parseUserIdList(r.config_value).forEach((id) => idSet.add(id));
    });
    const ids = [...idSet];
    if (ids.length === 0) {
        return rows.map((r) =>
            isUserIdAllowlistConfigKey(r?.config_key)
                ? { ...r, config_value_display: "" }
                : r
        );
    }

    let options = [];
    try {
        options = await mastersService.getReferenceOptionsSearch("user.model", {
            id_in: ids.join(","),
            limit: Math.min(Math.max(ids.length, 1), 100),
            visibility: "all",
        });
    } catch (_) {
        options = [];
    }
    if (!Array.isArray(options) || options.length === 0) {
        try {
            const fetched = await Promise.all(
                ids.map((id) => mastersService.getReferenceOptionById("user.model", id))
            );
            options = fetched.filter(Boolean);
        } catch (_) {
            options = [];
        }
    }

    const emailById = new Map();
    (options || []).forEach((o) => {
        const id = Number(o?.id ?? o?.value);
        if (!Number.isInteger(id) || id <= 0) return;
        emailById.set(id, o.email || o.label || o.name || String(id));
    });

    return rows.map((r) => {
        if (!isUserIdAllowlistConfigKey(r?.config_key)) return r;
        const emails = parseUserIdList(r.config_value).map(
            (id) => emailById.get(id) || `#${id}`
        );
        return { ...r, config_value_display: emails.join(", ") };
    });
};

/** Ensure PDF clause ordering field exists even if API fields predate Sequelize model update */
function ensureTermsSortOrderField(fields) {
    const list = Array.isArray(fields) ? [...fields] : [];
    if (list.some((f) => f.name === "sort_order")) return list;
    const titleIdx = list.findIndex((f) => f.name === "title");
    const synth = {
        name: "sort_order",
        type: "INTEGER",
        allowNull: false,
        primaryKey: false,
        autoIncrement: false,
        defaultValue: 0,
        unique: false,
        isFileUpload: false,
    };
    const insertAt = titleIdx >= 0 ? titleIdx + 1 : list.length;
    list.splice(insertAt, 0, synth);
    return list;
}

export default function MastersPage() {
    // Title lives in the global top bar (breadcrumb).
    usePageHeader({ title: "Masters" });
    const { modulePermissions, currentModuleId } = useAuth();
    const [masters, setMastersList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [master, setMaster] = useState({});
    const [fields, setFields] = useState([]);
    const [loadingFields, setLoadingFields] = useState(false);
    const [termsTypeOptions, setTermsTypeOptions] = useState(() => buildTermsTypeOptions());
    const [showAddModal, setShowAddModal] = useState(false);
    const [showViewModal, setShowViewModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [selectedRecord, setSelectedRecord] = useState(null);
    const [loadingRecord, setLoadingRecord] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [serverError, setServerError] = useState(null);
    const [tableKey, setTableKey] = useState(0); // Key to force table re-render
    const [totalCount, setTotalCount] = useState(0);
    const [masterSearchQuery, setMasterSearchQuery] = useState(""); // Search query for filtering masters
    const [highlightedIndex, setHighlightedIndex] = useState(-1); // Index of highlighted master in filtered list

    const [requiredFields, setRequiredFields] = useState([]); // Store required fields for current master

    // Upload CSV state
    const [uploading, setUploading] = useState(false);
    const [importingLocation, setImportingLocation] = useState(false);
    const locationFileRef = useRef(null);
    const [exporting, setExporting] = useState(false);
    const fileInputRef = useRef(null);

    const masterFilterKeys = useMemo(() => {
        const keys = ["visibility"];
        fields.forEach((f) => {
            if (["id", "password"].includes(f.name) || f.isFileUpload) return;
            keys.push(f.name);
            const type = (f.type || "").toUpperCase();
            if (["INTEGER", "BIGINT", "DECIMAL", "FLOAT", "DOUBLE", "NUMERIC", "DATE", "DATEONLY", "TIMESTAMP"].includes(type)) {
                keys.push(f.name + "_op");
                keys.push(f.name + "_to");
            }
        });
        return keys;
    }, [fields]);
    const listingState = useListingQueryState({ defaultLimit: 20, filterKeys: masterFilterKeys });
    const { page, limit, filters, q, sortBy, sortOrder, setPage, setLimit, setFilter, setQ, setSort } = listingState;

    // Delete / Activate confirmation
    const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
    const [entryStageConfirm, setEntryStageConfirm] = useState(null);
    const [deleteTargetRow, setDeleteTargetRow] = useState(null);
    const [activateConfirmOpen, setActivateConfirmOpen] = useState(false);
    const [activateTargetRow, setActivateTargetRow] = useState(null);
    const deleteReloadRef = useRef(null);
    const activateReloadRef = useRef(null);
    const prevMasterKeyRef = useRef("");
    const setPageRef = useRef(setPage);
    setPageRef.current = setPage;

    useEffect(() => {
        mastersService.mastersList().then((res) => {
            const mastersList = res.result || res.data || [];
            setMastersList(mastersList);
        }).catch(() => setMastersList([])).finally(() => setLoading(false));
    }, []);

    // Filter masters based on search query
    const filteredMasters = useMemo(() => {
        if (!masterSearchQuery.trim()) {
            return masters;
        }
        const query = masterSearchQuery.toLowerCase().trim();
        return masters.filter((master) =>
            master.name?.toLowerCase().includes(query)
            // ||
            // master.model_name?.toLowerCase().includes(query)
        );
    }, [masters, masterSearchQuery]);

    // Reset highlighted index when search query changes or filtered list changes
    useEffect(() => {
        setHighlightedIndex(-1);
    }, [masterSearchQuery, filteredMasters.length]);

    // Reset pagination only when the selected master actually changes.
    // Do not depend on setPage identity — it changes on every URL update and would snap back to page 1.
    useEffect(() => {
        const key = `${master?.id ?? ""}:${master?.model_name ?? ""}`;
        if (!master?.model_name) return;
        if (prevMasterKeyRef.current === key) return;
        prevMasterKeyRef.current = key;
        setPageRef.current(1);
    }, [master?.id, master?.model_name]);

    // Handle keyboard navigation
    const handleKeyDown = (e) => {
        if (filteredMasters.length === 0) return;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setHighlightedIndex((prev) => {
                const nextIndex = prev < filteredMasters.length - 1 ? prev + 1 : 0;
                return nextIndex;
            });
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlightedIndex((prev) => {
                const nextIndex = prev > 0 ? prev - 1 : filteredMasters.length - 1;
                return nextIndex;
            });
        } else if (e.key === 'Enter' && highlightedIndex >= 0 && highlightedIndex < filteredMasters.length) {
            e.preventDefault();
            onClickMaster(filteredMasters[highlightedIndex]);
        } else if (e.key === 'Escape') {
            setMasterSearchQuery('');
            setHighlightedIndex(-1);
        }
    };

    const currentPerm = modulePermissions?.[currentModuleId] || { can_create: false, can_read: false, can_update: false, can_delete: false };
    const canEditMaster = !!master?.allow_edit && !!currentPerm.can_update;

    async function onClickMaster(selectedMaster) {
        const nextKey = `${selectedMaster?.id ?? ""}:${selectedMaster?.model_name ?? ""}`;
        if (prevMasterKeyRef.current !== nextKey) {
            prevMasterKeyRef.current = nextKey;
            setPage(1);
        }
        setMaster(selectedMaster);
        // Set required fields from masters.json
        setRequiredFields(selectedMaster.required_fields || []);
        if (selectedMaster.model_name) {
            setLoadingFields(true);
            try {
                // Fetch first page to get fields structure
                const response = await mastersService.getList(selectedMaster.model_name, { page: 1, limit: 1 });
                const result = response.result || response;
                if (result.fields) {
                    const nextFields =
                        selectedMaster.model_name === TERMS_CONDITIONS_MODEL
                            ? ensureTermsSortOrderField(result.fields)
                            : result.fields;
                    setFields(nextFields);
                }
                if (selectedMaster.model_name === TERMS_CONDITIONS_MODEL) {
                    const all = await mastersService.getList(TERMS_CONDITIONS_MODEL, { page: 1, limit: 500, visibility: "all" });
                    const rows = (all.result || all).data || [];
                    setTermsTypeOptions(buildTermsTypeOptions(rows.map((r) => r.type)));
                }
            } catch (error) {
                console.error('Error fetching fields:', error);
                setFields([]);
            } finally {
                setLoadingFields(false);
            }
        }
    }

    // Dynamically generate columns from fields
    const columns = useMemo(() => {
        const cols = [];

        // Status column with visibility filter (Yes / No / All)
        cols.push({
            field: "_status",
            label: "Status",
            sortable: false,
            filterType: "select",
            filterKey: "visibility",
            filterOptions: VISIBILITY_OPTIONS,
            includeSelectAll: false,
            defaultFilterValue: "active",
            render: (row) => (row.deleted_at ? "Inactive" : "Active"),
        });

        // Add columns from fields (skip id, password, and internal fields)
        const skipFields = ['id', 'password', 'created_at', 'updated_at', 'deleted_at'];
        fields.forEach((field) => {
            if (!skipFields.includes(field.name)) {
                // Check if this is a reference field (foreign key)
                if (field.reference) {
                    // For reference fields, show the display value instead of ID
                    // Remove _id suffix and format the label properly
                    let label = field.name;
                    if (label.endsWith('_id')) {
                        label = label.replace(/_id$/, ''); // Remove _id suffix
                    }
                    // Convert snake_case to Title Case and replace underscores with spaces
                    label = label
                        .split('_')
                        .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
                        .join(' ');

                    cols.push({
                        field: field.name,
                        label: (field.isMultiSelect && field.label) || label,
                        sortable: false,
                        filterType: "text",
                        filterKey: field.name,
                        defaultFilterOperator: "contains",
                        render: (row) => {
                            const displayValue = row[`${field.name}_display`];
                            if (displayValue !== null && displayValue !== undefined) {
                                return String(displayValue);
                            }
                            const value = row[field.name];
                            return value !== null && value !== undefined ? String(value) : '';
                        }
                    });
                } else {
                    // Regular field
                    // Special handling for file upload fields
                    if (field.isFileUpload) {
                        cols.push({
                            field: field.name,
                            label: 'File',
                            render: (row) => {
                                const value = row[field.name];
                                if (!value) return '';
                                const modelName = master?.model_name;
                                if (!modelName) return value;
                                return (
                                    <ThemeButton
                                        size="sm"
                                        variant="outline"
                                        onClick={async () => {
                                            try {
                                                const url = await mastersService.getFileUrl(modelName, row.id);
                                                if (url) window.open(url, '_blank');
                                            } catch (e) {
                                                console.error('Failed to get file URL', e);
                                                toastError(e?.response?.data?.message || "Failed to get file URL");
                                            }
                                        }}
                                    >
                                        View
                                    </ThemeButton>
                                );
                            }
                        });
                    } else {
                        const type = (field.type || 'STRING').toUpperCase();
                        const col = {
                            field: field.name,
                            label:
                                field.label ??
                                MASTER_FIELD_LABEL_OVERRIDES[field.name] ??
                                field.name.charAt(0).toUpperCase() + field.name.slice(1).replace(/_/g, ' '),
                            sortable: false,
                            render: (row) => {
                                const value = row[field.name];
                                if (value === null || value === undefined) return '';
                                if (field.name === "type" && master?.model_name === TERMS_CONDITIONS_MODEL) {
                                    return termsTypeLabel(value);
                                }
                                if (field.name === "item_rule") return itemRuleLabel(value);
                                if (field.name === "source" && LOCATION_MODELS.has(master?.model_name)) {
                                    return LOCATION_SOURCE_LABELS[value] || String(value);
                                }
                                if (
                                    field.name === "config_value" &&
                                    master?.model_name === PLATFORM_CONFIG_MODEL &&
                                    isUserIdAllowlistConfigKey(row.config_key)
                                ) {
                                    const emails =
                                        row.config_value_display != null
                                            ? String(row.config_value_display)
                                            : String(value);
                                    if (!emails) return "";
                                    return (
                                        <span
                                            className="block max-w-[220px] truncate text-xs"
                                            title={emails}
                                        >
                                            {emails}
                                        </span>
                                    );
                                }
                                if (
                                    field.name === "config_value" &&
                                    master?.model_name === PLATFORM_CONFIG_MODEL &&
                                    getEntryStageConfig(row.config_key)
                                ) {
                                    return entryStageValueLabel(row.config_key, value);
                                }
                                if (type === 'BOOLEAN') return value ? 'Yes' : 'No';
                                if (['DATE', 'DATEONLY', 'TIMESTAMP'].includes(type)) return new Date(value).toLocaleDateString();
                                return String(value);
                            }
                        };
                        if (field.name === "type" && master?.model_name === TERMS_CONDITIONS_MODEL) {
                            col.filterType = 'select';
                            col.filterKey = field.name;
                            col.filterOptions = termsTypeOptions;
                        } else if (type === 'BOOLEAN') {
                            col.filterType = 'select';
                            col.filterKey = field.name;
                            col.filterOptions = BOOLEAN_OPTIONS;
                        } else if (['INTEGER', 'BIGINT', 'DECIMAL', 'FLOAT', 'DOUBLE', 'NUMERIC'].includes(type)) {
                            col.filterType = 'number';
                            col.filterKey = field.name;
                            col.operatorKey = field.name + '_op';
                            col.filterKeyTo = field.name + '_to';
                            col.defaultFilterOperator = 'equals';
                        } else if (['DATE', 'DATEONLY', 'TIMESTAMP'].includes(type)) {
                            col.filterType = 'date';
                            col.filterKey = field.name;
                            col.operatorKey = field.name + '_op';
                            col.filterKeyTo = field.name + '_to';
                            col.defaultFilterOperator = 'equals';
                        } else {
                            col.filterType = 'text';
                            col.filterKey = field.name;
                            col.defaultFilterOperator = 'contains';
                        }
                        cols.push(col);
                    }
                }
            }
        });

        // Add actions column
        cols.push({
            field: 'actions',
            label: 'Actions',
            sortable: false,
            render: (row, reload, perms) => (
                <div className="flex gap-1 flex-wrap">
                    {(perms || currentPerm).can_read ? (
                        <ThemeButton
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenViewModal(row.id)}
                        >
                            View
                        </ThemeButton>
                    ) : null}
                    {(!row.deleted_at || LOCATION_MODELS.has(master?.model_name)) && canEditMaster ? (
                        <ThemeButton
                            size="sm"
                            variant="outline"
                            onClick={() => handleOpenEditModal(row.id)}
                        >
                            Edit
                        </ThemeButton>
                    ) : null}
                    {!row.deleted_at && (perms || currentPerm).can_delete ? (
                        <ThemeButton
                            size="sm"
                            variant="destructive"
                            onClick={() => {
                                deleteReloadRef.current = reload;
                                setDeleteTargetRow(row);
                                setDeleteConfirmOpen(true);
                            }}
                        >
                            Delete
                        </ThemeButton>
                    ) : null}
                    {row.deleted_at && (perms || currentPerm).can_update ? (
                        <ThemeButton
                            size="sm"
                            onClick={() => {
                                activateReloadRef.current = reload;
                                setActivateTargetRow(row);
                                setActivateConfirmOpen(true);
                            }}
                        >
                            Activate
                        </ThemeButton>
                    ) : null}
                </div>
            ),
        });

        return cols;
    }, [fields, master, currentPerm, canEditMaster, termsTypeOptions]);

    // Fetcher function for PaginatedTable
    const fetcher = useMemo(() => {
        if (!master.model_name) return null;
        return async (params) => {
            const { page: p, limit: l, q } = params || {};
            const response = await mastersService.getList(master.model_name, {
                page: p,
                limit: l,
                q: q || undefined,
                ...params,
            });
            const result = response.result || response;
            let data = result.data || [];
            if (master.model_name === PLATFORM_CONFIG_MODEL) {
                data = await enrichPlatformConfigApproverEmails(data);
            }
            return {
                data,
                meta: result.meta || { total: 0, page: p, pages: 0, limit: l }
            };
        };
    }, [master.model_name, tableKey]);

    const filterParams = useMemo(
        () => ({ ...filters, visibility: filters?.visibility || "active" }),
        [filters]
    );
    const columnFilterValues = filterParams;
    const handleColumnFilterChange = useCallback(
        (key, value) => setFilter(key, value),
        [setFilter]
    );

    const handleOpenAddModal = () => {
        setShowAddModal(true);
        setServerError(null);
        setSelectedRecord(null);
    };

    const handleCloseAddModal = () => {
        setShowAddModal(false);
        setServerError(null);
        setSelectedRecord(null);
    };

    const handleOpenViewModal = async (id) => {
        if (!master.model_name) return;
        setLoadingRecord(true);
        setServerError(null);
        try {
            const response = await mastersService.getMasterById(id, master.model_name);
            const result = response.result || response;
            setSelectedRecord(result);
            setShowViewModal(true);
        } catch (error) {
            console.error('Error fetching record:', error);
            setServerError('Failed to load record');
        } finally {
            setLoadingRecord(false);
        }
    };

    const handleCloseViewModal = () => {
        setShowViewModal(false);
        setSelectedRecord(null);
        setServerError(null);
    };

    const handleOpenEditModal = async (id) => {
        if (!master.model_name || !canEditMaster) return;
        setLoadingRecord(true);
        setServerError(null);
        try {
            const response = await mastersService.getMasterById(id, master.model_name);
            const result = response.result || response;
            setSelectedRecord(result);
            setShowEditModal(true);
        } catch (error) {
            console.error('Error fetching record for edit:', error);
            setServerError('Failed to load record');
            toastError('Failed to load record');
        } finally {
            setLoadingRecord(false);
        }
    };

    const handleCloseEditModal = () => {
        setShowEditModal(false);
        setSelectedRecord(null);
        setServerError(null);
    };

    /** Commission entry stage: show what saving will add to Unsettled first. Any other row is saved at once. */
    const confirmEntryStage = async (configKey, configValue, save) => {
        if (master.model_name !== PLATFORM_CONFIG_MODEL || !getEntryStageConfig(configKey)) return save();
        setSubmitting(true);
        setServerError(null);
        try {
            const preview = await mastersService.previewCommissionEntryStage(configKey, configValue);
            if (preview?.count > 0 || preview?.waiting > 0) setEntryStageConfirm({ ...preview, save });
            else await save();
        } catch (err) {
            setServerError(err.response?.data?.message || err.message || 'Failed to check running orders');
        } finally {
            setSubmitting(false);
        }
    };

    const savedMessage = (response) => {
        const added = (response?.result ?? response)?.commission_entries_added;
        if (!added?.count) return 'Record updated successfully';
        return `Saved. ${added.count} commission ${added.count === 1 ? 'entry' : 'entries'} added to Unsettled.`;
    };

    const handleSubmit = (payload, file = null) =>
        confirmEntryStage(payload.config_key, payload.config_value, () => createRecord(payload, file));

    const handleUpdateSubmit = (payload, file = null) =>
        confirmEntryStage(selectedRecord?.config_key, payload.config_value, () => updateRecord(payload, file));

    const createRecord = async (payload, file = null) => {
        if (!master.model_name) {
            setServerError('Model is required');
            return;
        }

        setSubmitting(true);
        setServerError(null);

        try {
            const response = await mastersService.createMaster(payload, master.model_name, file);
            if ((response?.result ?? response)?.commission_entries_added) toastSuccess(savedMessage(response));
            handleCloseAddModal();
            setTableKey(prev => prev + 1);
        } catch (err) {
            setServerError(err.response?.data?.message || err.message || 'Failed to save record');
        } finally {
            setSubmitting(false);
        }
    };

    const updateRecord = async (payload, file = null) => {
        if (!master.model_name || !selectedRecord?.id) {
            setServerError('Model and record ID are required');
            return;
        }
        if (!canEditMaster) {
            setServerError('Edit is not allowed for this master');
            return;
        }

        setSubmitting(true);
        setServerError(null);

        try {
            const response = await mastersService.updateMaster(selectedRecord.id, payload, master.model_name, file);
            toastSuccess(savedMessage(response));
            handleCloseEditModal();
            setTableKey((prev) => prev + 1);
        } catch (err) {
            setServerError(err.response?.data?.message || err.message || 'Failed to update record');
        } finally {
            setSubmitting(false);
        }
    };

    const calculateMaxHeight = () => {
        // Optimized: Navbar(56px) + Toolbar(40px) + Page header(~54px) = ~150px (no footer)
        return `calc(100vh - 125px)`;
    };

    const calculatePaginatedTableHeight = () => {
        // Optimized: Navbar(56px) + Toolbar(40px) + Page header(~54px) = ~150px (no footer)
        return `calc(100vh - 180px)`;
    };

    const handleConfirmDelete = async () => {
        if (!deleteTargetRow?.id || !master?.model_name) {
            toastError('Missing record ID or model name');
            setDeleteConfirmOpen(false);
            setDeleteTargetRow(null);
            return;
        }
        try {
            await mastersService.deleteMaster(deleteTargetRow.id, master.model_name);
            toastSuccess('Record deleted successfully');
            setTableKey((prev) => prev + 1);
            if (deleteReloadRef.current) {
                setTimeout(() => deleteReloadRef.current(), 100);
            }
        } catch (error) {
            const msg = error.response?.data?.message || error.response?.data?.error || error.message || 'Failed to delete record';
            toastError(msg);
        } finally {
            setDeleteConfirmOpen(false);
            setDeleteTargetRow(null);
        }
    };

    const handleConfirmActivate = async () => {
        if (!activateTargetRow?.id || !master?.model_name) {
            toastError('Missing record ID or model name');
            setActivateConfirmOpen(false);
            setActivateTargetRow(null);
            return;
        }
        try {
            await mastersService.restoreMaster(activateTargetRow.id, master.model_name);
            toastSuccess('Record activated successfully');
            setTableKey((prev) => prev + 1);
            if (activateReloadRef.current) {
                setTimeout(() => activateReloadRef.current(), 100);
            }
        } catch (error) {
            const msg = error.response?.data?.message || error.response?.data?.error || error.message || 'Failed to activate record';
            toastError(msg);
        } finally {
            setActivateConfirmOpen(false);
            setActivateTargetRow(null);
        }
    };

    if (loading) {
        return (
            <ProtectedRoute>
                <div className="flex justify-center items-center min-h-[400px]">
                    <Loader />
                </div>
            </ProtectedRoute>
        );
    }

    return (
        <ProtectedRoute>
            <div className="flex flex-col h-full">

                <div className="flex gap-0 flex-1 min-h-0">
                    {/* Master List Sidebar */}
                    <aside
                        className="min-w-[200px] border-r border-border pr-4 flex flex-col flex-shrink-0"
                        style={{ maxHeight: calculateMaxHeight() }}
                    >
                        <SearchInput
                            placeholder="Search masters..."
                            value={masterSearchQuery}
                            onChange={(e) => setMasterSearchQuery(e.target.value)}
                            onKeyDown={handleKeyDown}
                            className="mb-2"
                        />
                        <ul className="list-none p-0 m-0 overflow-y-auto flex-1">
                            {filteredMasters.length > 0 ? (
                                filteredMasters.map((m, index) => {
                                    const isSelected = master.id === m.id;
                                    const isHighlighted = highlightedIndex === index;
                                    return (
                                        <li
                                            key={m.id ?? index}
                                            onClick={() => {
                                                onClickMaster(m);
                                                setHighlightedIndex(index);
                                            }}
                                            onMouseEnter={() => setHighlightedIndex(index)}
                                            ref={(el) => {
                                                if (el && isHighlighted) {
                                                    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                                                }
                                            }}
                                            className={`py-2 pl-4 cursor-pointer transition-all text-sm border-l-[3px] ${
                                                isSelected
                                                    ? 'text-primary font-semibold border-l-primary'
                                                    : 'text-muted-foreground border-l-transparent'
                                            } ${isHighlighted ? 'bg-muted/50' : ''} hover:text-primary hover:bg-muted/50`}
                                        >
                                            {m.name}
                                        </li>
                                    );
                                })
                            ) : (
                                <li className="p-2 text-center text-sm text-muted-foreground">
                                    No masters found
                                </li>
                            )}
                        </ul>
                    </aside>

                    {/* Main Content Area */}
                    <div className="flex-1 pl-4 overflow-hidden flex flex-col min-w-0">
                        {master.name ? (
                            <>
                                <div className="flex justify-between items-center mb-2 flex-shrink-0">
                                    <h2 className="text-xl font-semibold">{master.name} Master</h2>
                                    <div className="flex gap-2 flex-wrap items-center">
                                        <ThemeButton
                                            size="sm"
                                            variant="outline"
                                            onClick={async () => {
                                                if (!master.model_name) return;
                                                try {
                                                    const blob = await mastersService.downloadSampleCsv(master.model_name);
                                                    const url = window.URL.createObjectURL(new Blob([blob]));
                                                    const link = document.createElement('a');
                                                    link.href = url;
                                                    const fname = `${master.model_name.replace(/\\.model$/i, '')}-sample.csv`;
                                                    link.setAttribute('download', fname);
                                                    document.body.appendChild(link);
                                                    link.click();
                                                    link.parentNode?.removeChild(link);
                                                    window.URL.revokeObjectURL(url);
                                                    toastSuccess('Sample CSV downloaded');
                                                } catch (e) {
                                                    toastError('Failed to download sample');
                                                }
                                            }}
                                        >
                                            Sample CSV
                                        </ThemeButton>
                                        <ThemeButton
                                            size="sm"
                                            variant="outline"
                                            disabled={exporting || uploading}
                                            loading={exporting}
                                            onClick={async () => {
                                                if (!master.model_name) return;
                                                setExporting(true);
                                                try {
                                                    const exportParams = {
                                                        ...filters,
                                                        visibility: filters?.visibility || 'active',
                                                    };
                                                    if (q) exportParams.q = q;
                                                    if (sortBy) {
                                                        exportParams.sortBy = sortBy;
                                                        exportParams.sortOrder = sortOrder || 'desc';
                                                    }
                                                    const { blob: csvBlob, truncated } = await mastersService.exportMasterCsv(
                                                        master.model_name,
                                                        exportParams
                                                    );
                                                    const url = window.URL.createObjectURL(
                                                        new Blob([csvBlob], { type: 'text/csv;charset=utf-8' })
                                                    );
                                                    const link = document.createElement('a');
                                                    link.href = url;
                                                    const base = `${master.model_name.replace(/\.model$/i, '')}-export.csv`;
                                                    link.setAttribute('download', base);
                                                    document.body.appendChild(link);
                                                    link.click();
                                                    link.parentNode?.removeChild(link);
                                                    window.URL.revokeObjectURL(url);
                                                    toastSuccess(
                                                        truncated
                                                            ? 'Exported CSV (max 25,000 rows — dataset may be larger).'
                                                            : 'CSV exported'
                                                    );
                                                } catch (e) {
                                                    toastError('Failed to export CSV');
                                                } finally {
                                                    setExporting(false);
                                                }
                                            }}
                                        >
                                            {exporting ? 'Exporting...' : 'Export CSV'}
                                        </ThemeButton>
                                        <ThemeButton
                                            size="sm"
                                            variant="outline"
                                            onClick={() => fileInputRef.current?.click()}
                                            disabled={uploading}
                                            loading={uploading}
                                        >
                                            {uploading ? 'Uploading...' : 'Upload CSV'}
                                        </ThemeButton>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept=".csv"
                                            className="hidden"
                                            onChange={async (e) => {
                                                const file = e.target.files?.[0];
                                                if (!file || !master.model_name) return;
                                                setUploading(true);
                                                try {
                                                    const res = await mastersService.uploadMasterCsv(master.model_name, file);
                                                    if (res.csvBlob) {
                                                        const url = window.URL.createObjectURL(new Blob([res.csvBlob], { type: 'text/csv' }));
                                                        const link = document.createElement('a');
                                                        link.href = url;
                                                        link.setAttribute('download', res.filename || `${master.model_name}-upload-result.csv`);
                                                        document.body.appendChild(link);
                                                        link.click();
                                                        link.remove();
                                                        window.URL.revokeObjectURL(url);
                                                    }
                                                    const inserted = res?.summary?.inserted ?? res?.result?.inserted ?? res?.inserted ?? 0;
                                                    const failed = res?.summary?.failed ?? res?.result?.failed ?? res?.failed ?? 0;
                                                    const total = res?.summary?.total ?? res?.result?.total ?? res?.total ?? 0;
                                                    toastSuccess(`Upload complete. Total: ${total}, Inserted: ${inserted}, Failed: ${failed}. Result CSV downloaded.`);
                                                    setTableKey((prev) => prev + 1);
                                                } catch (err) {
                                                    if (err.response?.data instanceof Blob) {
                                                        const text = await err.response.data.text();
                                                        let errorMsg = 'Upload failed';
                                                        try {
                                                            const errorJson = JSON.parse(text);
                                                            errorMsg = errorJson.message || errorJson.error || errorMsg;
                                                        } catch (e) {
                                                            errorMsg = text || errorMsg;
                                                        }
                                                        toastError(errorMsg);
                                                    } else {
                                                        toastError(err?.response?.data?.message || err?.message || 'Upload failed');
                                                    }
                                                } finally {
                                                    setUploading(false);
                                                    if (fileInputRef.current) fileInputRef.current.value = '';
                                                }
                                            }}
                                        />
                                        {LOCATION_MODELS.has(master.model_name) && currentPerm.can_create ? (
                                            <>
                                                <ThemeButton
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={async () => {
                                                        try {
                                                            const blob = await downloadLocationHierarchySample();
                                                            const url = window.URL.createObjectURL(new Blob([blob], { type: 'text/csv' }));
                                                            const link = document.createElement('a');
                                                            link.href = url;
                                                            link.setAttribute('download', 'location-hierarchy-sample.csv');
                                                            document.body.appendChild(link);
                                                            link.click();
                                                            link.remove();
                                                            window.URL.revokeObjectURL(url);
                                                        } catch (e) {
                                                            toastError('Failed to download sample');
                                                        }
                                                    }}
                                                >
                                                    Location file sample
                                                </ThemeButton>
                                                <ThemeButton
                                                    size="sm"
                                                    variant="outline"
                                                    title="Government village file: state, district, taluka, village and pincode with their codes. Loads all levels at once; importing the same file again adds nothing."
                                                    onClick={() => locationFileRef.current?.click()}
                                                    disabled={importingLocation}
                                                    loading={importingLocation}
                                                >
                                                    {importingLocation ? 'Importing...' : 'Import location file'}
                                                </ThemeButton>
                                                <input
                                                    ref={locationFileRef}
                                                    type="file"
                                                    accept=".csv,.gz"
                                                    className="hidden"
                                                    onChange={async (e) => {
                                                        const file = e.target.files?.[0];
                                                        if (!file) return;
                                                        setImportingLocation(true);
                                                        try {
                                                            const res = await uploadLocationHierarchy(file);
                                                            const r = res?.result ?? res ?? {};
                                                            const n = (k) => r?.[k]?.created ?? 0;
                                                            toastSuccess(
                                                                `Location file imported. Rows read: ${r?.rows?.read ?? 0}. New — districts: ${n('districts')}, talukas: ${n('talukas')}, villages: ${n('villages')}, pincodes: ${n('pincodes')}.`
                                                            );
                                                            setTableKey((prev) => prev + 1);
                                                        } catch (err) {
                                                            toastError(err?.response?.data?.message || err?.message || 'Import failed');
                                                        } finally {
                                                            setImportingLocation(false);
                                                            if (locationFileRef.current) locationFileRef.current.value = '';
                                                        }
                                                    }}
                                                />
                                            </>
                                        ) : null}
                                        {currentPerm.can_create ? (
                                            <ThemeButton size="sm" onClick={handleOpenAddModal}>
                                                + Add {master.name}
                                            </ThemeButton>
                                        ) : null}
                                    </div>
                                </div>

                                {loadingFields ? (
                                    <div className="flex justify-center items-center min-h-[200px]">
                                        <Loader />
                                    </div>
                                ) : master.model_name && fetcher ? (
                                    <>
                                        <PaginatedTable
                                            key={tableKey}
                                            moduleKey={master.model_name}
                                            columns={columns}
                                            fetcher={fetcher}
                                            initialLimit={limit}
                                            showPagination={false}
                                            onTotalChange={setTotalCount}
                                            page={page}
                                            limit={limit}
                                            q={q}
                                            onQChange={(val) => setQ(val ?? '', true)}
                                            sortBy={sortBy || undefined}
                                            sortOrder={sortOrder || 'desc'}
                                            onSortChange={(field, ord) =>
                                                setSort(field || '', ord || 'desc')}
                                            onPageChange={(zeroBased) => setPage(zeroBased + 1)}
                                            onRowsPerPageChange={(newLimit) => { setLimit(newLimit); setPage(1); }}
                                            filterParams={filterParams}
                                            columnFilterValues={columnFilterValues}
                                            onColumnFilterChange={handleColumnFilterChange}
                                            height={calculatePaginatedTableHeight()}
                                        />
                                        <PaginationControls
                                            page={page - 1}
                                            rowsPerPage={limit}
                                            totalCount={totalCount}
                                            onPageChange={(zeroBased) => setPage(zeroBased + 1)}
                                            onRowsPerPageChange={(newLimit) => { setLimit(newLimit); setPage(1); }}
                                            rowsPerPageOptions={[20, 50, 100, 200]}
                                        />
                                    </>
                                ) : (
                                    <p className="text-sm text-muted-foreground">Select a master from the list to view data</p>
                                )}
                            </>
                        ) : (
                            <p className="text-sm text-muted-foreground">Select a master from the list to view data</p>
                        )}
                    </div>
                </div>
            </div>

            {/* Add Master Dialog */}
            <Dialog open={showAddModal} onOpenChange={(open) => { if (!open) handleCloseAddModal(); }}>
                <DialogContent className={cn(DIALOG_FORM_MEDIUM, "gap-2 p-4")} showCloseButton={true}>
                    <DialogHeader className="gap-0 pb-1">
                        <DialogTitle>Add {master.name}</DialogTitle>
                    </DialogHeader>
                    <div className="pt-0">
                        <MasterForm
                            fields={fields}
                            onSubmit={handleSubmit}
                            loading={submitting}
                            serverError={serverError}
                            onClearServerError={() => setServerError(null)}
                            masterName={master.name}
                            modelName={master.model_name}
                            onCancel={handleCloseAddModal}
                            requiredFields={requiredFields}
                            termsTypeOptions={termsTypeOptions}
                        />
                    </div>
                </DialogContent>
            </Dialog>

            {/* View Master Dialog */}
            <Dialog open={showViewModal} onOpenChange={(open) => { if (!open) handleCloseViewModal(); }}>
                <DialogContent className={cn(DIALOG_FORM_MEDIUM, "gap-2 p-4")} showCloseButton={true}>
                    <DialogHeader className="gap-0 pb-1">
                        <DialogTitle>View {master.name}</DialogTitle>
                    </DialogHeader>
                    <div className="pt-0">
                        {loadingRecord ? (
                            <div className="flex justify-center items-center min-h-[200px]">
                                <Loader />
                            </div>
                        ) : (
                            <MasterForm
                                fields={fields}
                                defaultValues={selectedRecord}
                                onSubmit={() => {}}
                                loading={false}
                                serverError={serverError}
                                onClearServerError={() => setServerError(null)}
                                masterName={master.name}
                                modelName={master.model_name}
                                onCancel={handleCloseViewModal}
                                viewMode={true}
                                requiredFields={requiredFields}
                                termsTypeOptions={termsTypeOptions}
                            />
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {/* Edit Master Dialog (allow_edit masters only) */}
            <Dialog open={showEditModal} onOpenChange={(open) => { if (!open) handleCloseEditModal(); }}>
                <DialogContent
                    className={cn(DIALOG_FORM_MEDIUM, "gap-2 p-4")}
                    showCloseButton={true}
                    // The stage list opens on focus and would cover the Update button.
                    onOpenAutoFocus={(e) => { if (getEntryStageConfig(selectedRecord?.config_key)) e.preventDefault(); }}
                >
                    <DialogHeader className="gap-0 pb-1">
                        <DialogTitle>Edit {master.name}</DialogTitle>
                    </DialogHeader>
                    <div className="pt-0">
                        {loadingRecord ? (
                            <div className="flex justify-center items-center min-h-[200px]">
                                <Loader />
                            </div>
                        ) : (
                            <MasterForm
                                fields={fields}
                                defaultValues={selectedRecord}
                                onSubmit={handleUpdateSubmit}
                                loading={submitting}
                                serverError={serverError}
                                onClearServerError={() => setServerError(null)}
                                masterName={master.name}
                                modelName={master.model_name}
                                onCancel={handleCloseEditModal}
                                viewMode={false}
                                requiredFields={requiredFields}
                                termsTypeOptions={termsTypeOptions}
                            />
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {/* Commission entry stage: running orders already past the stage. Opens over the edit form, so it has to be the
                same Dialog: that one blocks clicks on an AlertDialog. */}
            <Dialog open={!!entryStageConfirm} onOpenChange={(open) => { if (!open) setEntryStageConfirm(null); }}>
                <DialogContent showCloseButton={false} className="sm:max-w-md">
                    {entryStageConfirm && (
                        <>
                            <DialogHeader>
                                <DialogTitle>
                                    {entryStageConfirm.count > 0 ? 'Add entries for running orders?' : 'Save this stage?'}
                                </DialogTitle>
                                {entryStageConfirm.count > 0 && (
                                    <DialogDescription>
                                        {entryStageConfirm.orders} running {entryStageConfirm.orders === 1 ? 'order has' : 'orders have'} already
                                        passed {orderStageLabel(entryStageConfirm.stage)} without a {entryStageConfirm.role_label} commission entry.
                                        Saving adds {entryStageConfirm.count === 1 ? 'it' : 'them'} to Unsettled now, ₹{formatRupeesInteger(entryStageConfirm.amount)} in
                                        total. Entries that are already in stay as they are.
                                    </DialogDescription>
                                )}
                                {entryStageConfirm.waiting > 0 && (
                                    <DialogDescription>
                                        {entryStageConfirm.waiting} running {entryStageConfirm.waiting === 1 ? 'order is' : 'orders are'} not fully
                                        delivered yet. {entryStageConfirm.waiting === 1 ? 'Its entry is' : 'Their entries are'} added when the
                                        delivery is complete, or at the latest when the order is completed.
                                    </DialogDescription>
                                )}
                            </DialogHeader>
                            <div className="flex justify-end gap-2">
                                <ThemeButton size="sm" variant="outline" disabled={submitting} onClick={() => setEntryStageConfirm(null)}>
                                    Cancel
                                </ThemeButton>
                                <ThemeButton
                                    size="sm"
                                    disabled={submitting}
                                    onClick={async () => {
                                        await entryStageConfirm.save();
                                        setEntryStageConfirm(null);
                                    }}
                                >
                                    {entryStageConfirm.count > 0 ? `Save and add ${entryStageConfirm.count}` : 'Save'}
                                </ThemeButton>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Delete confirmation */}
            <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete {master.name} record?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will deactivate the record. You can activate it again later from Status = No / All.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel size="sm">Cancel</AlertDialogCancel>
                        <AlertDialogAction size="sm" variant="destructive" onClick={handleConfirmDelete}>
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            {/* Activate confirmation */}
            <AlertDialog open={activateConfirmOpen} onOpenChange={setActivateConfirmOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Activate {master.name} record?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will restore the record so it can be used in new operations again.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel size="sm">Cancel</AlertDialogCancel>
                        <AlertDialogAction size="sm" onClick={handleConfirmActivate}>
                            Activate
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </ProtectedRoute>
    );
}
