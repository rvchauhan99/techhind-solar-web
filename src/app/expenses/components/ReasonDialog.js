"use client";

import { useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import Textarea from "@/components/common/Textarea";

/** Confirm an action with a note. Mount it only while open (state resets on mount). */
export default function ReasonDialog({ title, description, confirmLabel, destructive = false, noteRequired = false, showNote = true, busy = false, onConfirm, onClose }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const handleConfirm = (e) => {
    e.preventDefault(); // stay open until the request finishes
    if (noteRequired && !note.trim()) {
      setError("Enter a reason");
      return;
    }
    onConfirm(note.trim());
  };

  return (
    <AlertDialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {showNote ? (
          <Textarea
            name="note"
            label={noteRequired ? "Reason" : "Note (optional)"}
            required={noteRequired}
            rows={3}
            value={note}
            onChange={(e) => {
              setNote(e.target.value);
              setError("");
            }}
            error={!!error}
            helperText={error}
          />
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Back</AlertDialogCancel>
          <AlertDialogAction size="sm" variant={destructive ? "destructive" : "default"} loading={busy} onClick={handleConfirm}>
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
