"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import { toast } from "sonner";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import inventoryLedgerService from "@/services/inventoryLedgerService";
import mastersService from "@/services/mastersService";
import ListingPageContainer from "@/components/common/ListingPageContainer";
import PaginatedTable from "@/components/common/PaginatedTable";
import PaginationControls from "@/components/common/PaginationControls";
import DetailsSidebar from "@/components/common/DetailsSidebar";
import { useListingQueryState } from "@/hooks/useListingQueryState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatCurrency } from "@/utils/dataTableUtils";

const COLUMN_FILTER_KEYS = [
  "performed_at_from",
  "performed_at_to",
  "performed_at_op",
  "product_name",
  "product_name_op",
  "product_type_id",
  "product_make_id",
  "warehouse_name",
  "warehouse_name_op",
  "transaction_type",
  "movement_type",
  "quantity",
  "quantity_op",
  "quantity_to",
  "opening_quantity",
  "opening_quantity_op",
  "opening_quantity_to",
  "closing_quantity",
  "closing_quantity_op",
  "closing_quantity_to",
  "serial_number",
  "serial_number_op",
  "performed_by_name",
  "performed_by_name_op",
];

const TRANSACTION_TYPE_OPTIONS = [
  { value: "PO_INWARD", label: "PO Inward" },
  { value: "PO_RETURN", label: "PO Return" },
  { value: "TRANSFER_OUT", label: "Transfer Out" },
  { value: "TRANSFER_IN", label: "Transfer In" },
  { value: "STOCK_ADJUSTMENT", label: "Stock Adjustment" },
  { value: "DELIVERY_CHALLAN_OUT", label: "Delivery Challan Out" },
  { value: "DELIVERY_CHALLAN_CANCEL_IN", label: "Challan Cancel In" },
  { value: "DELIVERY_CHALLAN_RETURN_IN", label: "Challan Return In" },
  { value: "B2B_SHIPMENT_OUT", label: "B2B Shipment Out" },
  { value: "B2B_SHIPMENT_CANCEL_IN", label: "B2B Cancel In" },
  { value: "B2B_SHIPMENT_RETURN_IN", label: "B2B Return In" },
  { value: "CUTOVER_OPENING", label: "Cutover Opening" },
  { value: "USED_INVENTORY_IMPORT", label: "Used Inventory Import" },
  { value: "INSTALLATION_FORCE_ADJUST", label: "Installation Force Adjust" },
  { value: "PRODUCTION_ISSUE_OUT", label: "Production Issue Out" },
  { value: "PRODUCTION_SCRAP_OUT", label: "Production Scrap Out" },
  { value: "PRODUCTION_RECEIPT_IN", label: "Production Receipt In" },
  { value: "PRODUCTION_REJECT_IN", label: "Production Reject In" },
  { value: "PRODUCTION_CANCEL_IN", label: "Production Cancel In" },
  { value: "PRODUCTION_CANCEL_OUT", label: "Production Cancel Out" },
  { value: "SERVICE_TICKET_OUT", label: "Service Ticket Out" },
];

const MOVEMENT_TYPE_OPTIONS = [
  { value: "IN", label: "IN" },
  { value: "OUT", label: "OUT" },
  { value: "ADJUST", label: "ADJUST" },
];

export default function InventoryLedgerPage() {
  const listingState = useListingQueryState({
    defaultLimit: 20,
    filterKeys: COLUMN_FILTER_KEYS,
  });
  const { page, limit, q, sortBy, sortOrder, filters, setPage, setLimit, setQ, setFilter, setFilters, setSort } =
    listingState;

  const [tableKey, setTableKey] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [productTypeOptions, setProductTypeOptions] = useState([]);
  const [productMakeOptions, setProductMakeOptions] = useState([]);

  useEffect(() => {
    mastersService
      .getReferenceOptions("product_type.model")
      .then((res) => {
        const data = res?.result || res?.data || res || [];
        const options = Array.isArray(data) ? data.map((t) => ({ value: String(t.id), label: t.label || t.name || String(t.id) })) : [];
        setProductTypeOptions(options);
      })
      .catch(() => setProductTypeOptions([]));
  }, []);

  useEffect(() => {
    const params = {};
    if (filters.product_type_id) {
      params.product_type_id = filters.product_type_id;
    }
    mastersService
      .getReferenceOptions("product_make.model", params)
      .then((res) => {
        const data = res?.result || res?.data || res || [];
        const options = Array.isArray(data) ? data.map((m) => ({ value: String(m.id), label: m.label || m.name || String(m.id), product_type_id: m.product_type_id })) : [];
        setProductMakeOptions(options);
      })
      .catch(() => setProductMakeOptions([]));
  }, [filters.product_type_id]);

  const columnFilterValues = useMemo(() => ({ ...filters }), [filters]);
  const handleColumnFilterChange = useCallback(
    (key, value) => {
      const next = { ...filters, [key]: value };
      if (key === "product_type_id") {
        next.product_make_id = "";
      }
      if (key === "product_make_id" && value) {
        const make = productMakeOptions.find((m) => m.value === String(value));
        if (make?.product_type_id) {
          next.product_type_id = String(make.product_type_id);
        }
      }
      setFilters(next, true, false);
    },
    [filters, setFilters, productMakeOptions]
  );

  const filterParams = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(filters || {}).filter(([, v]) => v != null && String(v).trim() !== "")
      ),
    [filters]
  );

  const handleExport = useCallback(async () => {
    setExporting(true);
    try {
      const exportParams = Object.fromEntries(
        Object.entries(filters || {}).filter(([, v]) => v != null && String(v).trim() !== "")
      );
      const blob = await inventoryLedgerService.exportLedgerEntries(exportParams);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `inventory-ledger-${new Date().toISOString().split("T")[0]}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Export completed");
    } catch (error) {
      console.error("Export error:", error);
      toast.error(error.response?.data?.message || error.message || "Failed to export");
    } finally {
      setExporting(false);
    }
  }, [filters]);

  const handleOpenSidebar = useCallback((row) => {
    setSelectedRecord(row);
    setSidebarOpen(true);
  }, []);

  const handleCloseSidebar = useCallback(() => {
    setSidebarOpen(false);
    setSelectedRecord(null);
  }, []);

  const columns = useMemo(
    () => [
      {
        field: "actions",
        label: "Actions",
        sortable: false,
        isActionColumn: true,
        render: (row) => (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="p-0 h-auto font-normal"
            onClick={() => handleOpenSidebar(row)}
            aria-label="View details"
          >
            View
          </Button>
        ),
      },
      {
        field: "performed_at",
        label: "Date",
        sortable: true,
        filterType: "date",
        filterKey: "performed_at_from",
        filterKeyTo: "performed_at_to",
        operatorKey: "performed_at_op",
        defaultFilterOperator: "inRange",
        render: (row) => (row.performed_at ? formatDate(row.performed_at) : "-"),
      },
      {
        field: "product",
        label: "Product",
        sortable: false,
        filterType: "text",
        filterKey: "product_name",
        defaultFilterOperator: "contains",
        render: (row) => row.product?.product_name || "-",
      },
      {
        field: "product_type_name",
        label: "Product Type",
        sortable: false,
        filterType: "select",
        filterKey: "product_type_id",
        filterOptions: productTypeOptions,
        render: (row) => row.product_type_name || row.product?.productType?.name || "-",
      },
      {
        field: "product_make_name",
        label: "Product Make",
        sortable: false,
        filterType: "select",
        filterKey: "product_make_id",
        filterOptions: productMakeOptions,
        render: (row) => row.product_make_name || row.product?.productMake?.name || "-",
      },
      {
        field: "warehouse",
        label: "Warehouse",
        sortable: false,
        filterType: "text",
        filterKey: "warehouse_name",
        defaultFilterOperator: "contains",
        render: (row) => row.warehouse?.name || "-",
      },
      {
        field: "transaction_type",
        label: "Transaction",
        sortable: true,
        filterType: "select",
        filterKey: "transaction_type",
        filterOptions: TRANSACTION_TYPE_OPTIONS,
        render: (row) => (
          <Badge variant="secondary" className="text-xs">
            {row.transaction_type || "-"}
          </Badge>
        ),
      },
      {
        field: "movement_type",
        label: "Movement",
        sortable: true,
        filterType: "select",
        filterKey: "movement_type",
        filterOptions: MOVEMENT_TYPE_OPTIONS,
        render: (row) => (
          <Badge
            variant={
              row.movement_type === "IN"
                ? "default"
                : row.movement_type === "OUT"
                ? "destructive"
                : "secondary"
            }
            className="text-xs"
          >
            {row.movement_type || "-"}
          </Badge>
        ),
      },
      {
        field: "quantity",
        label: "Quantity",
        sortable: true,
        filterType: "number",
        filterKey: "quantity",
        filterKeyTo: "quantity_to",
        operatorKey: "quantity_op",
        defaultFilterOperator: "equals",
      },
      {
        field: "opening_quantity",
        label: "Opening",
        sortable: true,
        filterType: "number",
        filterKey: "opening_quantity",
        filterKeyTo: "opening_quantity_to",
        operatorKey: "opening_quantity_op",
        defaultFilterOperator: "equals",
      },
      {
        field: "closing_quantity",
        label: "Closing",
        sortable: true,
        filterType: "number",
        filterKey: "closing_quantity",
        filterKeyTo: "closing_quantity_to",
        operatorKey: "closing_quantity_op",
        defaultFilterOperator: "equals",
      },
      {
        field: "serial",
        label: "Serial",
        sortable: false,
        filterType: "text",
        filterKey: "serial_number",
        defaultFilterOperator: "contains",
        render: (row) => row.serial?.serial_number || "-",
      },
      {
        field: "performedBy",
        label: "Performed By",
        sortable: false,
        filterType: "text",
        filterKey: "performed_by_name",
        defaultFilterOperator: "contains",
        render: (row) => row.performedBy?.name || "-",
      },
    ],
    [handleOpenSidebar, productTypeOptions, productMakeOptions]
  );

  const fetcher = useMemo(
    () => async (params) => {
      const p = params || {};
      const response = await inventoryLedgerService.getLedgerEntries({
        page: p.page,
        limit: p.limit,
        product_id: p.product_id || undefined,
        warehouse_id: p.warehouse_id || undefined,
        product_type_id: p.product_type_id || undefined,
        product_make_id: p.product_make_id || undefined,
        product_name: p.product_name || undefined,
        warehouse_name: p.warehouse_name || undefined,
        transaction_type: p.transaction_type || undefined,
        movement_type: p.movement_type || undefined,
        start_date: p.performed_at_from ?? p.start_date ?? undefined,
        end_date: p.performed_at_to ?? p.end_date ?? undefined,
        quantity: p.quantity || undefined,
        quantity_op: p.quantity_op || undefined,
        quantity_to: p.quantity_to || undefined,
        opening_quantity: p.opening_quantity || undefined,
        opening_quantity_op: p.opening_quantity_op || undefined,
        opening_quantity_to: p.opening_quantity_to || undefined,
        closing_quantity: p.closing_quantity || undefined,
        closing_quantity_op: p.closing_quantity_op || undefined,
        closing_quantity_to: p.closing_quantity_to || undefined,
        serial_number: p.serial_number || undefined,
        performed_by_name: p.performed_by_name || undefined,
        sortBy: p.sortBy || "id",
        sortOrder: p.sortOrder || "DESC",
      });
      const result = response?.result || response;
      return {
        data: result?.data || [],
        meta: result?.meta || { total: 0, page: p.page, pages: 0, limit: p.limit },
      };
    },
    [tableKey]
  );

  const sidebarContent = useMemo(() => {
    if (!selectedRecord) return null;
    const r = selectedRecord;
    return (
      <div className="pr-1 space-y-3">
        <p className="font-semibold">{r.product?.product_name ?? "-"}</p>
        <p className="text-xs font-semibold text-muted-foreground">Product Type</p>
        <p className="text-sm">{r.product_type_name ?? r.product?.productType?.name ?? "-"}</p>
        <p className="text-xs font-semibold text-muted-foreground">Product Make</p>
        <p className="text-sm">{r.product_make_name ?? r.product?.productMake?.name ?? "-"}</p>
        <p className="text-xs font-semibold text-muted-foreground">Date</p>
        <p className="text-sm">{r.performed_at ? formatDate(r.performed_at) : "-"}</p>
        <p className="text-xs font-semibold text-muted-foreground">Warehouse</p>
        <p className="text-sm">{r.warehouse?.name ?? "-"}</p>
        <p className="text-xs font-semibold text-muted-foreground">Transaction</p>
        <p className="text-sm">{r.transaction_type ?? "-"}</p>
        <p className="text-xs font-semibold text-muted-foreground">Movement</p>
        <p className="text-sm">{r.movement_type ?? "-"}</p>
        <p className="text-xs font-semibold text-muted-foreground">Quantity</p>
        <p className="text-sm">{r.quantity ?? "-"}</p>
        <p className="text-xs font-semibold text-muted-foreground">Opening</p>
        <p className="text-sm">{r.opening_quantity ?? "-"}</p>
        <p className="text-xs font-semibold text-muted-foreground">Closing</p>
        <p className="text-sm">{r.closing_quantity ?? "-"}</p>
        {r.rate != null && (
          <>
            <p className="text-xs font-semibold text-muted-foreground">Rate</p>
            <p className="text-sm">{formatCurrency(r.rate)}</p>
          </>
        )}
        {r.amount != null && (
          <>
            <p className="text-xs font-semibold text-muted-foreground">Amount</p>
            <p className="text-sm">{formatCurrency(r.amount)}</p>
          </>
        )}
        <p className="text-xs font-semibold text-muted-foreground">Serial</p>
        <p className="text-sm">{r.serial?.serial_number ?? "-"}</p>
        <p className="text-xs font-semibold text-muted-foreground">Performed By</p>
        <p className="text-sm">{r.performedBy?.name ?? "-"}</p>
      </div>
    );
  }, [selectedRecord]);

  return (
    <ProtectedRoute>
      <ListingPageContainer
        title="Inventory Ledger"
        exportButtonLabel="Export"
        onExportClick={handleExport}
        exportDisabled={exporting}
      >
        <div className="flex flex-col flex-1 min-h-0 gap-2">
          <p className="text-sm text-muted-foreground">Complete audit trail of all inventory movements</p>
          <PaginatedTable
            key={tableKey}
            columns={columns}
            fetcher={fetcher}
            showSearch={false}
            showPagination={false}
            height="calc(100vh - 200px)"
            onTotalChange={setTotalCount}
            columnFilterValues={columnFilterValues}
            onColumnFilterChange={handleColumnFilterChange}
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

        <DetailsSidebar open={sidebarOpen} onClose={handleCloseSidebar} title="Ledger Entry Details">
          {sidebarContent}
        </DetailsSidebar>
      </ListingPageContainer>
    </ProtectedRoute>
  );
}
