"use client";

import { CircularProgress, Stack, Typography } from "@mui/material";

/**
 * Shared Kanban column status block, rendered after the cards:
 * first-load spinner, empty state (only after loading finished), load-more spinner, failure note.
 * `col` is the per-column state from `useKanbanColumns`.
 */
export default function KanbanColumnFooter({
  col,
  colKey,
  title,
  emptyLabel = "No leads",
  failedLabel = "Could not load leads.",
}) {
  return (
    <>
      {col.loading && (
        <Stack
          alignItems="center"
          spacing={0.5}
          sx={{ py: 3 }}
          role="status"
          aria-label={`Loading ${title || colKey}`}
          data-testid={`kanban-loader-${colKey}`}
        >
          <CircularProgress size={22} />
          <Typography variant="caption" color="text.secondary">
            Loading…
          </Typography>
        </Stack>
      )}

      {!col.loading && !col.failed && col.items.length === 0 && (
        <Typography variant="caption" color="text.secondary" sx={{ fontStyle: "italic" }}>
          {emptyLabel}
        </Typography>
      )}

      {col.loadingMore && (
        <Stack
          direction="row"
          justifyContent="center"
          sx={{ py: 1 }}
          data-testid={`kanban-loading-more-${colKey}`}
        >
          <CircularProgress size={18} />
        </Stack>
      )}

      {col.failed && !col.loading && !col.loadingMore && (
        <Typography
          variant="caption"
          color="error"
          sx={{ display: "block", textAlign: "center", py: 0.5 }}
        >
          {failedLabel}
        </Typography>
      )}
    </>
  );
}
