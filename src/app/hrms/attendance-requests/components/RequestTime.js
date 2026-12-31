"use client";

import { formatDateTime } from "@/utils/dateTime";

const line = (c) =>
  new Date(c.from).getTime() === new Date(c.to).getTime()
    ? `${formatDateTime(c.to)} confirmed`
    : `${formatDateTime(c.from)} → ${formatDateTime(c.to)}`;

/** Every change of the punch time, oldest first. */
export function TimeHistory({ row }) {
  const changes = row?.time_changes || [];
  if (!changes.length) return null;
  return (
    <div className="space-y-1 rounded-md border bg-muted/40 px-2.5 py-2 text-xs" data-testid="time-history">
      <p className="font-medium">Time changes</p>
      {changes.map((c) => (
        <p key={c.at} className="text-muted-foreground">
          {line(c)} · {c.by_name || "—"}
          {c.note ? ` · ${c.note}` : ""}
        </p>
      ))}
    </div>
  );
}

/** The punch time of a request, and what it was before someone corrected it. */
export default function RequestTime({ row }) {
  const changes = row.time_changes || [];
  const last = changes[changes.length - 1];
  return (
    <div className="space-y-0.5">
      <div className="whitespace-nowrap">{formatDateTime(row.request_at)}</div>
      {row.needs_actual_time ? (
        <div className="text-xs font-medium text-amber-700">Auto time. Actual time not given.</div>
      ) : null}
      {last ? (
        <div className="max-w-[170px] whitespace-normal text-xs text-muted-foreground" title={changes.map(line).join("\n")}>
          Was {formatDateTime(changes[0].from)}
          {last.by_name ? <div>corrected by {last.by_name}</div> : null}
        </div>
      ) : null}
    </div>
  );
}
