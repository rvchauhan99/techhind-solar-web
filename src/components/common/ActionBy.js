"use client";

import StatusBadge from "@/components/common/StatusBadge";
import { cn } from "@/lib/utils";
import { formatDateTime } from "@/utils/dateTime";

/** Who did something and when, with the note they wrote. Renders nothing when neither is known. */
export default function ActionBy({ by, at, note, label = "by", className }) {
  if (!by && !at) return null;
  return (
    <div className={cn("text-xs text-muted-foreground", className)}>
      {by ? (
        <div>
          {label} <span className="font-medium text-foreground">{by}</span>
        </div>
      ) : null}
      {at ? <div className="whitespace-nowrap">{formatDateTime(at)}</div> : null}
      {note ? (
        <div className="line-clamp-2 max-w-[220px] whitespace-normal italic" title={note}>
          {note}
        </div>
      ) : null}
    </div>
  );
}

/** Who can give the HR approval of a waiting request. `names` is only sent while it waits for HR. */
export function HrManagerNames({ names }) {
  if (!names) return null;
  return names.length ? (
    <div className="max-w-[220px] whitespace-normal text-xs text-muted-foreground">
      HR Manager: <span className="font-medium text-foreground">{names.join(", ")}</span>
    </div>
  ) : (
    <div className="max-w-[220px] whitespace-normal text-xs text-destructive">
      No HR Manager linked to this employee&apos;s branch. Add one in Company Profile.
    </div>
  );
}

/** One approval level of a request (level1_* or level2_*): status, approver, time and note. */
export function ApprovalLevel({ row, level }) {
  const status = row[`level${level}_status`];
  // Cancelled, or approved directly at the last level: this level will never be decided.
  const notNeeded = status === "pending" && !String(row.status).startsWith("pending");
  if (!status || notNeeded) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className="space-y-0.5">
      <StatusBadge status={status} />
      <ActionBy
        by={row[`level${level}_by_name`]}
        at={row[`level${level}_at`]}
        note={row[`level${level}_note`]}
      />
      {level === 2 ? <HrManagerNames names={row.hr_manager_names} /> : null}
    </div>
  );
}

/** Overall status of a leave, with who cancelled it or that attendance reversed it. */
export function LeaveStatus({ row }) {
  const by = row.closed_by_name || (row.status === "reverted" ? "System" : null);
  return (
    <div className="space-y-0.5">
      <StatusBadge status={row.status} />
      <ActionBy by={by} at={row.closed_at || row.reverted_at} note={row.closed_note} />
    </div>
  );
}
