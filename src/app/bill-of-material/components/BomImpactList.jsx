"use client";

import Checkbox from "@/components/common/Checkbox";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

const MAX_PROJECTS = 3;

function describeChange(change) {
  switch (change.type) {
    case "replace":
      return `${change.from} → ${change.product} (Qty ${change.quantity})`;
    case "quantity":
      return `${change.product}: Qty ${change.from} → ${change.quantity}`;
    case "add":
      return `Add ${change.product} (Qty ${change.quantity})`;
    case "remove":
      return `Remove ${change.product}`;
    default:
      return `${change.product}: description or substitutes`;
  }
}

function ProjectNames({ projects }) {
  if (!projects.length) return <span className="text-muted-foreground">No project</span>;
  const more = projects.length - MAX_PROJECTS;
  return (
    <div title={projects.map((p) => p.label).join("\n")}>
      {projects.slice(0, MAX_PROJECTS).map((p) => (
        <span key={p.id} className="block">
          {p.label}
        </span>
      ))}
      {more > 0 && <span className="block text-muted-foreground">+{more} more</span>}
    </div>
  );
}

/** Ids that can be ticked. */
export const selectableIds = (rows) => rows.filter((row) => row.status === "update").map((row) => row.id);

/**
 * Bills of Material a change will touch, each with a tick. A row that cannot be changed shows the reason instead.
 *
 * @param {{ rows: Array, selected: number[], onChange: (ids: number[]) => void, disabled?: boolean,
 *   changeText?: (row: object) => string }} props `changeText` replaces the list of changes of a row.
 */
export default function BomImpactList({ rows, selected, onChange, disabled = false, changeText = null }) {
  const allIds = selectableIds(rows);
  const allSelected = allIds.length > 0 && selected.length === allIds.length;
  const toggle = (id, checked) => onChange(checked ? [...selected, id] : selected.filter((x) => x !== id));

  return (
    <div className="overflow-x-auto rounded-lg border border-border [scrollbar-width:thin]">
      <table className="w-full border-collapse text-sm">
        <thead className="border-b border-border bg-muted/30 text-left">
          <tr>
            <th className="w-10 p-2">
              <Checkbox
                name="bom_impact_all"
                aria-label="Select all"
                checked={allSelected}
                indeterminate={selected.length > 0 && !allSelected}
                onCheckedChange={(checked) => onChange(checked ? allIds : [])}
                disabled={disabled || !allIds.length}
              />
            </th>
            <th className="p-2 font-medium">Bill of Material</th>
            <th className="p-2 font-medium">Projects</th>
            <th className="p-2 font-medium">What changes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const canSelect = row.status === "update";
            return (
              <tr key={row.id} className={cn("border-b border-border last:border-0", !canSelect && "bg-muted/20")}>
                <td className="p-2 align-top">
                  <Checkbox
                    name={`bom_impact_${row.id}`}
                    aria-label={`Select ${row.name}`}
                    checked={selected.includes(row.id)}
                    onCheckedChange={(checked) => toggle(row.id, checked)}
                    disabled={disabled || !canSelect}
                  />
                </td>
                <td className="p-2 align-top">
                  <span className="font-medium">{row.name}</span>
                  {row.code && <span className="block text-xs text-muted-foreground">{row.code}</span>}
                  {row.was_outdated && canSelect && (
                    <Badge variant="accent" className="mt-1">
                      Not updated earlier
                    </Badge>
                  )}
                </td>
                <td className="p-2 align-top text-xs">
                  <ProjectNames projects={row.projects} />
                </td>
                <td className="p-2 align-top text-xs">
                  {row.status === "blocked" && <span className="text-destructive">{row.reason}</span>}
                  {row.status === "unchanged" && !row.notes.length && (
                    <span className="text-muted-foreground">No change</span>
                  )}
                  {canSelect &&
                    (changeText ? (
                      changeText(row)
                    ) : (
                      row.changes.map((change, i) => (
                        <span key={i} className="block">
                          {describeChange(change)}
                        </span>
                      ))
                    ))}
                  {row.notes.map((note) => (
                    <span key={note} className="block text-muted-foreground">
                      {note}
                    </span>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
