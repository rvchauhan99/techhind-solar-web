"use client";

import { useEffect, useState } from "react";
import { IconCalendarEvent } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { unwrap } from "@/lib/apiUnwrap";
import { getApiErrorMessage, toastSuccess } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";

const NAMES = { 1: "January to December", 4: "April to March" };
const showDay = (d) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

/** The company's leave year: shows the choice in force and lets HR change it. */
export default function LeaveYearSetting({ canUpdate }) {
  const [years, setYears] = useState(null);
  const [choice, setChoice] = useState(null); // start month picked in the dialog; null = closed
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    hrmsService
      .getLeaveYears()
      .then((res) => setYears(unwrap(res)))
      .catch((err) => setError(getApiErrorMessage(err, "Leave year could not be loaded")));
  }, []);

  if (!years) return error ? <p className="mb-1.5 text-sm text-destructive">{error}</p> : null;

  const inForce = years.options.find((o) => o.start_month === years.start_month);
  const picked = years.options.find((o) => o.start_month === choice);
  const save = async () => {
    setSaving(true);
    setError("");
    try {
      setYears(unwrap(await hrmsService.updateLeaveYear({ start_month: choice })));
      toastSuccess(`Leave year is now ${NAMES[choice]}`);
      setChoice(null);
    } catch (err) {
      setError(getApiErrorMessage(err, "Leave year could not be changed"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mb-1.5 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-border bg-card px-3 py-2 text-sm">
      <span className="flex items-center gap-2 font-semibold text-foreground">
        <IconCalendarEvent className="size-4" /> Leave year: {NAMES[years.start_month]}
      </span>
      <span className="text-muted-foreground">
        This year {inForce.current.label} · Next year {inForce.next.label}
      </span>
      {canUpdate ? (
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => { setError(""); setChoice(years.start_month); }}>
          Change
        </Button>
      ) : null}

      <Dialog open={choice != null} onOpenChange={(o) => !o && setChoice(null)}>
        <DialogContent>
          <DialogTitle>Leave year</DialogTitle>
          <div className="space-y-2">
            {years.options.map((o) => (
              <label
                key={o.start_month}
                className={`flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2 ${choice === o.start_month ? "border-primary" : "border-border"}`}
              >
                <input
                  type="radio"
                  name="leave_year"
                  className="mt-1"
                  checked={choice === o.start_month}
                  onChange={() => setChoice(o.start_month)}
                  disabled={saving}
                />
                <span>
                  <span className="block text-sm font-medium text-foreground">{NAMES[o.start_month]}</span>
                  <span className="block text-xs text-muted-foreground">
                    This year {o.current.label}, next year {o.next.label}
                  </span>
                </span>
              </label>
            ))}
          </div>
          {picked ? (
            <p className="text-xs text-muted-foreground">
              New days are credited from {showDay(picked.next.start)}. Unused days of this year end on{" "}
              {showDay(picked.current.end)}, unless you carry them forward. Days already credited and leave already
              taken stay as they are.
            </p>
          ) : null}
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <DialogFooter>
            <Button size="sm" variant="outline" onClick={() => setChoice(null)} disabled={saving}>Cancel</Button>
            <Button size="sm" loading={saving} disabled={choice === years.start_month} onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
