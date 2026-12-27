"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { IconExternalLink } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import SalaryBreakup from "@/app/hrms/components/salary/SalaryBreakup";
import SalaryNotice from "@/app/hrms/components/salary/SalaryNotice";
import { monthLabel, rupees, salaryTotals } from "@/app/hrms/components/salary/salaryFields";
import { unwrap } from "@/lib/apiUnwrap";
import { getApiErrorMessage } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";

function Total({ label, value, strong = false }) {
  return (
    <div className="min-w-[130px] flex-1 rounded-md border border-border bg-muted/30 px-3 py-2">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={`text-base font-semibold tabular-nums ${strong ? "text-[#00823b]" : ""}`}>{value}</div>
    </div>
  );
}

/** Salary breakup, CTC and take-home on the employee page. */
export default function SalaryTab({ employee }) {
  const router = useRouter();
  const [state, setState] = useState({ loading: true, annexure: null, review: null, error: "" });

  useEffect(() => {
    let cancelled = false;
    hrmsService
      .getEmployeeAnnexure(employee.id)
      .then((res) => {
        const data = unwrap(res) || {};
        if (!cancelled) setState({ loading: false, annexure: data.current || null, review: data.review, error: "" });
      })
      .catch((err) => {
        if (!cancelled) {
          setState({ loading: false, annexure: null, review: null, error: getApiErrorMessage(err, "Salary could not be loaded") });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [employee.id]);

  const { loading, annexure, review, error } = state;
  const totals = salaryTotals(annexure);
  const manual = Object.fromEntries((annexure?.calc?.manual || []).map((f) => [f, annexure[f]]));

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-semibold">Salary annexure</div>
          {employee.salary_effective_month && annexure ? (
            <div className="text-xs text-muted-foreground">From {monthLabel(employee.salary_effective_month)}</div>
          ) : null}
        </div>
        {!error ? (
          <Button size="sm" variant="outline" onClick={() => router.push(`/hrms/employees/${employee.id}/annexure`)}>
            <IconExternalLink className="h-4 w-4" /> {annexure || loading ? "Edit / increment" : "Make annexure"}
          </Button>
        ) : null}
      </div>
      {loading ? <div className="h-64 animate-pulse rounded-md bg-muted/40" /> : null}
      {error ? <SalaryNotice tone="error">{error}</SalaryNotice> : null}
      {!loading && !error && !annexure ? (
        <SalaryNotice tone="warning">No salary annexure yet, so this employee is left out of payroll.</SalaryNotice>
      ) : null}
      {annexure ? (
        <>
          {review?.problem ? <SalaryNotice tone="warning">The saved totals do not add up. Open the annexure to correct them.</SalaryNotice> : null}
          <div className="flex flex-wrap gap-2">
            <Total label="Gross / month" value={rupees(totals.gross)} />
            <Total label="Take-home / month" value={rupees(totals.net)} strong />
            <Total label="CTC / month" value={rupees(totals.ctc)} />
            <Total label="CTC / year" value={rupees(totals.ctc * 12)} />
          </div>
          <SalaryBreakup className="max-w-3xl" amounts={annexure} manual={manual} />
        </>
      ) : null}
    </Card>
  );
}
