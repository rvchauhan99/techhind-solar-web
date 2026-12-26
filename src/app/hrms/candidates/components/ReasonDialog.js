"use client";

import { useEffect, useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import Textarea from "@/components/common/Textarea";

/**
 * Confirm an action, usually with a reason (hold, reject, reopen).
 * `ask` = { title, text, button, danger, required, noReason, reason, run } or null when closed.
 */
export default function ReasonDialog({ ask, busy, onClose }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setReason(ask?.reason || "");
    setError("");
  }, [ask]);

  const submit = () => {
    if (ask.required && !reason.trim()) setError("Write a reason");
    else ask.run(reason.trim());
  };

  return (
    <AlertDialog open={!!ask} onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{ask?.title}</AlertDialogTitle>
          <AlertDialogDescription>{ask?.text}</AlertDialogDescription>
        </AlertDialogHeader>
        {ask?.noReason ? null : <Textarea
          label={ask?.required ? "Reason" : "Reason (optional)"}
          name="reason"
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            setError("");
          }}
          rows={3}
          error={!!error}
          helperText={error}
          required={!!ask?.required}
        />}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Back</AlertDialogCancel>
          <Button variant={ask?.danger ? "destructive" : "default"} loading={busy} onClick={submit}>
            {ask?.button}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
