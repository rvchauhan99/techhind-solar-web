"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import Loader from "@/components/common/Loader";
import { daysText } from "@/app/hrms/leave-types/leaveRules";
import { unwrap } from "@/lib/apiUnwrap";
import { getApiErrorMessage, toastSuccess } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";

/** Shows what would move from the last finished leave year, then saves it. */
export default function CarryForwardDialog({ onClose, onSaved }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    hrmsService
      .carryForwardLeave({ preview: true })
      .then((res) => !cancelled && setPreview(unwrap(res)))
      .catch((err) => !cancelled && setError(getApiErrorMessage(err, "Could not work out the days")));
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const res = unwrap(await hrmsService.carryForwardLeave({ from_fy_year: preview.from_fy_year }));
      toastSuccess(`${daysText(res.days)} carried forward for ${res.employees} employees`);
      onSaved();
    } catch (err) {
      setError(getApiErrorMessage(err, "Carry forward failed"));
      setSaving(false);
    }
  };

  const hasTypes = preview?.leave_types.length > 0;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogTitle>Carry forward unused leave</DialogTitle>
        {!preview && !error ? <div className="flex min-h-[120px] items-center justify-center"><Loader /></div> : null}
        {preview && !hasTypes ? (
          <p className="text-sm text-muted-foreground">
            No leave type carries forward. Turn on &quot;Carry unused days to the next year&quot; in Leave Types first.
          </p>
        ) : null}
        {hasTypes ? (
          <>
            <p className="text-sm text-muted-foreground">
              Unused days of {preview.from.label} move to {preview.to.label}:{" "}
              <strong className="text-foreground">
                {daysText(preview.days)} for {preview.employees} employees
              </strong>
              . Check that last year&apos;s leave is all entered here before saving. You can run this again; days are corrected, not added twice.
            </p>
            <div className="max-h-[50vh] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
                    <th className="py-2 pr-3">Employee</th>
                    <th className="py-2 pr-3">Leave type</th>
                    <th className="py-2 text-right">Days</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.data.length === 0 ? (
                    <tr><td colSpan={3} className="py-3 text-muted-foreground">No unused days to carry.</td></tr>
                  ) : null}
                  {preview.data.map((row) => (
                    <tr key={`${row.employee_id}-${row.leave_type}`} className="border-b border-border/60">
                      <td className="py-1.5 pr-3">{row.name} <span className="text-xs text-muted-foreground">{row.emp_code}</span></td>
                      <td className="py-1.5 pr-3">{row.leave_type}</td>
                      <td className="py-1.5 text-right tabular-nums">{row.days}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button size="sm" variant="outline" onClick={onClose}>Close</Button>
          {hasTypes ? <Button size="sm" loading={saving} onClick={save}>Carry forward</Button> : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
