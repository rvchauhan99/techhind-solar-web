"use client";

import { useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import Input from "@/components/common/Input";
import { formatDateTime } from "@/utils/dateTime";
import { unwrap } from "@/lib/apiUnwrap";
import { toastErrorFromApi, toastSuccess, toastWarning } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";
import { TimeHistory } from "./RequestTime";
import { checkTime, fromParts, isAuto, startParts, typeLabel } from "./punchTime";

/** Approve, reject or only correct the time of one attendance request. */
function RequestForm({ row, action, level, onClose, onDone }) {
  const correcting = action === "correct";
  const auto = isAuto(row);
  const asksTime =
    correcting || (action === "approve" && row.request_type === "check_out" && (auto || level === 2));
  const reasonNeeded = correcting && row.correct_time_as === "employee";

  const [parts, setParts] = useState(() => startParts(row));
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const at = asksTime ? fromParts(parts) : null;
  const result = checkTime(row, at);
  const unchanged = correcting && !row.needs_actual_time && at?.getTime() === fromParts(startParts(row))?.getTime();
  const blocked = (asksTime && (!at || Boolean(result.error) || unchanged)) || (reasonNeeded && !note.trim());

  const save = async () => {
    setSaving(true);
    try {
      const body = { note: note.trim() || undefined };
      // An untouched time is not sent, so its seconds stay as they were.
      if (at && at.getTime() !== fromParts(startParts(row))?.getTime()) body.corrected_at = at.toISOString();
      const res = correcting
        ? await hrmsService.correctAttendanceRequestTime(row.id, body)
        : await hrmsService.decideAttendanceRequest(row.id, { level, decision: action, ...body });
      toastSuccess(correcting ? "Time corrected" : `Request ${action === "approve" ? "approved" : "rejected"} (L${level})`);
      if (unwrap(res)?.payslip_made) {
        toastWarning("The payslip of this month is already made. Calculate payroll again to include this change.");
      }
      onDone();
    } catch (err) {
      toastErrorFromApi(err, "Action failed");
    } finally {
      setSaving(false);
    }
  };

  const title = correcting ? "Correct time" : `${action === "approve" ? "Approve" : "Reject"} request (L${level})`;
  const timeLabel = row.request_type === "check_out" ? "punch-out" : typeLabel(row).toLowerCase();
  const first = row.time_changes?.[0];
  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{title}</AlertDialogTitle>
        <AlertDialogDescription>
          {row.user?.name || row.employee?.emp_code} — {typeLabel(row)}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div className="space-y-3 overflow-y-auto py-1">
        {auto ? (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
            <p>Punch in: {formatDateTime(row.attendance?.check_in_at)}</p>
            <p>Auto punch-out: {formatDateTime(first ? first.from : row.request_at)}</p>
          </div>
        ) : null}
        {asksTime ? (
          <div>
            <div className="grid grid-cols-2 gap-2">
              <Input
                type="date" name="corrected_date" label={`Actual ${timeLabel} date`} required value={parts.date}
                onChange={(e) => setParts((p) => ({ ...p, date: e.target.value }))}
              />
              <Input
                type="time" name="corrected_time" label="Actual time" required value={parts.time}
                onChange={(e) => setParts((p) => ({ ...p, time: e.target.value }))}
              />
            </div>
            {result.error ? <p className="mt-1 text-xs text-destructive">{result.error}</p> : null}
            {result.text ? <p className="mt-1 text-xs text-muted-foreground">{result.text}</p> : null}
            {!at ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {row.needs_actual_time
                  ? "Type when the employee really left. For a night shift choose the next date."
                  : "Type the date and time."}
              </p>
            ) : null}
          </div>
        ) : null}
        <TimeHistory row={row} />
        <Input
          label={reasonNeeded ? "Reason" : "Note (optional)"} name="note" required={reasonNeeded} value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={saving} onClick={onClose}>Cancel</AlertDialogCancel>
        <AlertDialogAction
          size="sm" variant={action === "reject" ? "destructive" : "default"} loading={saving} disabled={saving || blocked}
          onClick={save}
        >
          {correcting ? "Save time" : action === "approve" ? "Approve" : "Reject"}
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}

export default function RequestDialog({ target, onClose, onDone }) {
  return (
    <AlertDialog open={Boolean(target)} onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        {target ? (
          <RequestForm key={`${target.row.id}-${target.action}-${target.level}`} {...target} onClose={onClose} onDone={onDone} />
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}
