"use client";

import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { IconEye, IconLink, IconPencil, IconTrash } from "@tabler/icons-react";
import BillOfMaterialForm from "@/app/bill-of-material/components/BillOfMaterialForm";
import DetailsSidebar from "@/components/common/DetailsSidebar";
import ListingPageContainer from "@/components/common/ListingPageContainer";
import PaginatedTable from "@/components/common/PaginatedTable";
import PaginationControls from "@/components/common/PaginationControls";
import ProtectedRoute from "@/components/common/ProtectedRoute";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/hooks/useAuth";
import { useListingQueryState } from "@/hooks/useListingQueryState";
import { cn } from "@/lib/utils";
import itemKitService from "@/services/itemKitService";
import { DIALOG_FORM_XL } from "@/utils/formConstants";
import ItemKitUpdateDialog from "./components/ItemKitUpdateDialog";

const COLUMN_FILTER_KEYS = ["code", "code_op", "name", "name_op", "description", "description_op", "visibility"];

const VISIBILITY_OPTIONS = [
  { value: "active", label: "Yes" },
  { value: "inactive", label: "No" },
  { value: "all", label: "All" },
];

const NO_PERMISSIONS = { can_create: false, can_read: false, can_update: false, can_delete: false };

const errorText = (error, fallback) => error?.response?.data?.message || error?.message || fallback;

/** The Bill of Material form works with bom_* fields. */
const toFormValues = (itemKit) => ({
  id: itemKit.id,
  bom_code: itemKit.code,
  bom_name: itemKit.name,
  bom_description: itemKit.description,
  bom_detail: itemKit.items,
});
const toPayload = (values) => ({
  code: values.bom_code,
  name: values.bom_name,
  description: values.bom_description,
  items: values.bom_detail,
});

const textColumn = (field, label, sortable) => ({
  field,
  label,
  sortable,
  filterType: "text",
  filterKey: field,
  defaultFilterOperator: "contains",
});

export default function ItemKitPage() {
  const { modulePermissions, currentModuleId } = useAuth();
  const currentPerm = modulePermissions?.[currentModuleId] || NO_PERMISSIONS;
  const { page, limit, q, sortBy, sortOrder, filters, setPage, setLimit, setQ, setFilter, setSort } = useListingQueryState({
    defaultLimit: 20,
    filterKeys: COLUMN_FILTER_KEYS,
  });

  const [tableKey, setTableKey] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [exporting, setExporting] = useState(false);
  /** Form values of the open form; {} for a new Item Kit, null when closed. */
  const [formValues, setFormValues] = useState(null);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState(null);
  /** Linked BOMs to choose from: { id, payload, rows, hasNewItems }. */
  const [impact, setImpact] = useState(null);
  const [viewed, setViewed] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const filterParams = useMemo(
    () => Object.fromEntries(Object.entries(filters || {}).filter(([, v]) => v != null && String(v).trim() !== "")),
    [filters]
  );

  const closeForm = () => {
    setFormValues(null);
    setServerError(null);
  };

  const handleOpen = useCallback(async (id, show) => {
    try {
      show(await itemKitService.getItemKitById(id));
    } catch (error) {
      toast.error(errorText(error, "Failed to load Item Kit"));
    }
  }, []);

  const save = async (id, payload, bomIds) => {
    setSaving(true);
    setServerError(null);
    try {
      if (id) await itemKitService.updateItemKit(id, { ...payload, apply_to_bom_ids: bomIds });
      else await itemKitService.createItemKit(payload);
      const updated = bomIds?.length ? ` and ${bomIds.length} Bill${bomIds.length > 1 ? "s" : ""} of Material updated` : "";
      toast.success(id ? `Item Kit saved${updated}` : "Item Kit created");
      setImpact(null);
      closeForm();
      setTableKey((prev) => prev + 1);
    } catch (error) {
      const message = errorText(error, "Failed to save Item Kit");
      setImpact(null);
      if (formValues) setServerError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (values) => {
    const payload = toPayload(values);
    const id = formValues?.id;
    if (!id) {
      await save(null, payload);
      return;
    }
    setSaving(true);
    setServerError(null);
    let preview;
    try {
      preview = await itemKitService.previewItemKitUpdate({ id, items: payload.items });
    } catch (error) {
      setServerError(errorText(error, "Failed to check the linked Bills of Material"));
      return;
    } finally {
      setSaving(false);
    }
    if (preview.items_changed && preview.boms.some((row) => row.status !== "unchanged")) {
      setImpact({ id, payload, rows: preview.boms, hasNewItems: true });
      return;
    }
    await save(id, payload, []);
  };

  const handleOpenLinked = useCallback(
    (row) =>
      handleOpen(row.id, async (itemKit) => {
        const preview = await itemKitService.previewItemKitUpdate({ id: row.id });
        const { code, name, description, items } = itemKit;
        setImpact({ id: row.id, payload: { code, name, description, items }, rows: preview.boms, hasNewItems: false });
      }),
    [handleOpen]
  );

  const handleExport = async () => {
    setExporting(true);
    try {
      const blob = await itemKitService.exportItemKits({ ...filterParams, visibility: filters.visibility || "active" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `item-kit-${new Date().toISOString().split("T")[0]}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Export completed");
    } catch (error) {
      toast.error(errorText(error, "Failed to export"));
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await itemKitService.deleteItemKit(toDelete.id);
      toast.success("Item Kit deleted");
      setTableKey((prev) => prev + 1);
    } catch (error) {
      toast.error(errorText(error, "Failed to delete"));
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  };

  const columns = useMemo(
    () => [
      {
        field: "_status",
        label: "Status",
        sortable: false,
        filterType: "select",
        filterKey: "visibility",
        filterOptions: VISIBILITY_OPTIONS,
        render: (row) => (row.deleted_at ? "Inactive" : "Active"),
      },
      textColumn("code", "Code", true),
      textColumn("name", "Name", true),
      textColumn("description", "Description", false),
      { field: "number_of_products", label: "Number of Products", sortable: false },
      {
        field: "linked_boms",
        label: "Linked BOMs",
        sortable: false,
        render: (row) => (
          <span className="flex items-center gap-1">
            {row.linked_boms}
            {row.outdated_boms > 0 && <Badge variant="accent">{row.outdated_boms} not updated</Badge>}
          </span>
        ),
      },
      {
        field: "actions",
        label: "Actions",
        sortable: false,
        isActionColumn: true,
        render: (row) => {
          const action = (label, Icon, onClick, className) => (
            <Button size="icon" variant="ghost" className={cn("size-8", className)} onClick={onClick} title={label} aria-label={label}>
              <Icon className="size-4" />
            </Button>
          );
          return (
            <div className="flex gap-2">
              {!row.deleted_at && action("View", IconEye, () => handleOpen(row.id, setViewed))}
              {!row.deleted_at && currentPerm.can_update && (
                <>
                  {action("Edit", IconPencil, () => handleOpen(row.id, (itemKit) => setFormValues(toFormValues(itemKit))))}
                  {row.linked_boms > 0 && action("Linked BOMs", IconLink, () => handleOpenLinked(row))}
                </>
              )}
              {!row.deleted_at &&
                currentPerm.can_delete &&
                action("Delete", IconTrash, () => setToDelete(row), "text-destructive hover:text-destructive")}
            </div>
          );
        },
      },
    ],
    [handleOpen, handleOpenLinked, currentPerm]
  );

  const fetcher = useMemo(
    () => async (params) => {
      const response = await itemKitService.getItemKits({
        ...params,
        q: params?.q || undefined,
        sortBy: params?.sortBy || "id",
        sortOrder: params?.sortOrder || "DESC",
        visibility: params?.visibility || "active",
      });
      const result = response?.result || response;
      return { data: result?.data || [], meta: result?.meta || { total: 0, page: params?.page, pages: 0, limit: params?.limit } };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new fetcher reloads the table
    [tableKey]
  );

  return (
    <ProtectedRoute>
      <ListingPageContainer
        title="Item Kit"
        addButtonLabel={currentPerm.can_create ? "Add Item Kit" : undefined}
        onAddClick={currentPerm.can_create ? () => setFormValues({}) : undefined}
        exportButtonLabel="Export"
        onExportClick={handleExport}
        exportDisabled={exporting}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <PaginatedTable
            key={tableKey}
            columns={columns}
            fetcher={fetcher}
            showSearch={false}
            showPagination={false}
            height="calc(100vh - 200px)"
            onTotalChange={setTotalCount}
            columnFilterValues={filters}
            onColumnFilterChange={setFilter}
            filterParams={{ q: undefined, ...filterParams }}
            page={page}
            limit={limit}
            q={q}
            sortBy={sortBy || "id"}
            sortOrder={sortOrder || "DESC"}
            onPageChange={(zeroBased) => setPage(zeroBased + 1)}
            onRowsPerPageChange={setLimit}
            onQChange={setQ}
            onSortChange={setSort}
          />
          <PaginationControls
            page={page - 1}
            rowsPerPage={limit}
            totalCount={totalCount}
            onPageChange={(zeroBased) => setPage(zeroBased + 1)}
            onRowsPerPageChange={setLimit}
            rowsPerPageOptions={[20, 50, 100, 200]}
          />
        </div>

        <DetailsSidebar open={!!viewed} onClose={() => setViewed(null)} title="Item Kit Details">
          {viewed && (
            <div className="space-y-3 pr-1 text-sm">
              <p className="font-semibold">{[viewed.code, viewed.name].filter(Boolean).join(" - ")}</p>
              {viewed.description && <p>{viewed.description}</p>}
              <p className="text-xs font-semibold text-muted-foreground">Items ({viewed.items.length})</p>
              {viewed.items.map((item) => (
                <div key={item.line_key} className="rounded border border-border p-2">
                  <p className="font-medium">
                    {item.product_name} · Qty {item.quantity}
                  </p>
                  {item.substitute_products.length > 0 && (
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Substitutes: {item.substitute_products.map((p) => p.product_name).join(", ")}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </DetailsSidebar>

        <Dialog open={!!formValues} onOpenChange={(open) => !open && closeForm()}>
          <DialogContent className={cn(DIALOG_FORM_XL, "h-[90vh]")} showCloseButton>
            <DialogHeader className="shrink-0">
              <DialogTitle className="text-base font-semibold">{formValues?.id ? "Edit Item Kit" : "Add Item Kit"}</DialogTitle>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
              {formValues && (
                <BillOfMaterialForm
                  isItemKit
                  defaultValues={formValues}
                  onSubmit={handleSubmit}
                  loading={saving}
                  serverError={serverError}
                  onClearServerError={() => setServerError(null)}
                  onCancel={closeForm}
                />
              )}
            </div>
          </DialogContent>
        </Dialog>

        {impact && (
          <ItemKitUpdateDialog
            name={impact.payload.name}
            rows={impact.rows}
            hasNewItems={impact.hasNewItems}
            isSaving={saving}
            onConfirm={(bomIds) => save(impact.id, impact.payload, bomIds)}
            onClose={() => setImpact(null)}
          />
        )}

        <AlertDialog open={!!toDelete} onOpenChange={(open) => !open && setToDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Item Kit</AlertDialogTitle>
              <AlertDialogDescription>
                Are you sure you want to delete {toDelete?.name}? This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
              <AlertDialogAction variant="destructive" onClick={handleDelete} disabled={deleting} loading={deleting}>
                Delete
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </ListingPageContainer>
    </ProtectedRoute>
  );
}
