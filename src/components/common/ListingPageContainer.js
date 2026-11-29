"use client";

import Container from "@/components/container";
import { Button } from "@/components/ui/button";
import { IconPlus, IconDownload } from "@tabler/icons-react";
import FilterBar from "@/components/common/FilterBar";
import { usePageHeader } from "@/components/layout/nav/NavContext";

/**
 * Common shell for listing pages: header (title + Add), optional FilterBar, main content slot.
 * Page owns sidebar state and content; render DetailsSidebar in the page when using view-on-click.
 *
 * @param {string} title - Page title (shown in the top bar when the page is not a menu screen)
 * @param {string} [recordTitle] - Record context shown as an extra breadcrumb (e.g. "Trip #12")
 * @param {string} [addButtonLabel] - Label for primary Add button
 * @param {function(): void} [onAddClick] - Called when Add is clicked
 * @param {string} [exportButtonLabel] - Label for Export button
 * @param {function(): void} [onExportClick] - Called when Export is clicked
 * @param {boolean} [exportDisabled] - Disable Export button (e.g. during export)
 * @param {string} [sampleCsvButtonLabel] - Label for Sample CSV button
 * @param {function(): void} [onSampleCsvClick] - Called when Sample CSV is clicked
 * @param {string} [importButtonLabel] - Label for Import button
 * @param {function(): void} [onImportClick] - Called when Import is clicked
 * @param {string} [secondaryButtonLabel] - Label for secondary action button (e.g. "PDF Templates")
 * @param {function(): void} [onSecondaryClick] - Called when secondary button is clicked
 * @param {Array} [filterConfig] - When provided, FilterBar is rendered; array of { key, label, type, options? }
 * @param {Object} [filterValues] - Values for FilterBar (keyed by filter key)
 * @param {function(string, string): void} [onFilterChange] - (key, value) for FilterBar
 * @param {function(): void} [onClearFilters] - Optional clear filters callback
 * @param {boolean} [showFilterLabels] - Render visible labels above FilterBar controls
 * @param {boolean} [fullWidth] - When true, remove max-width constraint so content uses full screen width
 * @param {React.ReactNode} children - Main content (e.g. PaginatedTable or table + pagination)
 */
export default function ListingPageContainer({
  title,
  recordTitle,
  subtitle,
  backHref,
  backLabel,
  actions,
  fullWidth = false,
  addButtonLabel,
  onAddClick,
  exportButtonLabel,
  onExportClick,
  exportDisabled = false,
  exportLoading = false,
  sampleCsvButtonLabel,
  onSampleCsvClick,
  importButtonLabel,
  onImportClick,
  secondaryButtonLabel,
  onSecondaryClick,
  filterConfig,
  filterValues = {},
  onFilterChange,
  onClearFilters,
  showFilterLabels = false,
  children,
}) {
  // Title + description live in the global top bar (breadcrumb); the page keeps only its actions.
  // `recordTitle` adds record context as an extra crumb (e.g. "Trip #12").
  usePageHeader({ title, crumb: recordTitle, subtitle, backHref, backLabel });
  const hasActions =
    actions != null ||
    (onAddClick && addButtonLabel) ||
    (onSecondaryClick && secondaryButtonLabel) ||
    (onExportClick && exportButtonLabel) ||
    (onSampleCsvClick && sampleCsvButtonLabel) ||
    (onImportClick && importButtonLabel);

  const hasFilterBar = Boolean(filterConfig && filterConfig.length > 0 && onFilterChange);

  const actionButtons = hasActions ? (
        <div className="flex flex-wrap items-center justify-end gap-1.5" data-testid="page-actions">
          {actions != null ? (
            <>
              {actions}
              {onAddClick && addButtonLabel ? (
                <Button onClick={onAddClick} size="sm" className="gap-1">
                  <IconPlus className="size-4" />
                  {addButtonLabel}
                </Button>
              ) : null}
            </>
          ) : (
            <>
              {onSecondaryClick && secondaryButtonLabel && (
                <Button onClick={onSecondaryClick} size="sm" variant="outline" className="gap-1">
                  {secondaryButtonLabel}
                </Button>
              )}
              {onExportClick && exportButtonLabel && (
                <Button
                  onClick={onExportClick}
                  size="sm"
                  variant="outline"
                  className="gap-1"
                  disabled={exportDisabled}
                  loading={exportLoading}
                >
                  <IconDownload className="size-4" />
                  {exportButtonLabel}
                </Button>
              )}
              {onSampleCsvClick && sampleCsvButtonLabel && (
                <Button onClick={onSampleCsvClick} size="sm" variant="outline" className="gap-1">
                  {sampleCsvButtonLabel}
                </Button>
              )}
              {onImportClick && importButtonLabel && (
                <Button onClick={onImportClick} size="sm" variant="outline" className="gap-1">
                  {importButtonLabel}
                </Button>
              )}
              {onAddClick && addButtonLabel && (
                <Button onClick={onAddClick} size="sm" className="gap-1">
                  <IconPlus className="size-4" />
                  {addButtonLabel}
                </Button>
              )}
            </>
          )}
        </div>
  ) : null;

  return (
    <Container className={`flex flex-col gap-1 py-1 h-full min-h-0 ${fullWidth ? "w-full max-w-none" : "max-w-[1536px] mx-auto"}`}>
      {actionButtons && !hasFilterBar ? (
        <div className="flex flex-shrink-0 flex-wrap justify-end items-center gap-2">{actionButtons}</div>
      ) : null}

      {hasFilterBar && (
        <FilterBar
          filterConfig={filterConfig}
          values={filterValues}
          onChange={onFilterChange}
          onClear={onClearFilters}
          showLabels={showFilterLabels}
          actions={actionButtons}
        />
      )}

      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
    </Container>
  );
}
