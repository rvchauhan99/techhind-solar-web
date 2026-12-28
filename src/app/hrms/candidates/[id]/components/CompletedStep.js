"use client";

import Link from "next/link";
import FormSection from "@/components/common/FormSection";
import ActionBy from "@/components/common/ActionBy";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  APPLICATION_ROWS,
  DECISION_ROWS,
  SCREENING_ROWS,
  filledRows,
  formatDateTime,
  formatDate,
  formatMoney,
  capital,
} from "../../candidateView";
import OfferLetterLinks from "./OfferLetterLinks";

const LINK = buttonVariants({ variant: "outline", size: "sm" });
const RESULT_LOOK = { pass: ["Passed", "success"], fail: ["Failed", "destructive"], hold: ["On hold", "accent"] };

function Rows({ rows }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">No details were saved in this step.</p>;
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows.map((r) => (
        <div key={r.label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{r.label}</dt>
          <dd className="whitespace-pre-wrap break-words text-sm font-medium text-foreground">{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function InterviewRecords({ schedules }) {
  if (!schedules?.length) return <p className="text-sm text-muted-foreground">No interviews yet.</p>;
  const rows = [...schedules].sort((a, b) => a.round - b.round || a.id - b.id);
  return (
    <ul className="space-y-2">
      {rows.map((s) => {
        const [label, variant] =
          s.status === "cancelled" ? ["Cancelled", "secondary"] : RESULT_LOOK[s.result] || ["Scheduled", "navy"];
        const score = s.scorecard?.overall_score;
        return (
          <li key={s.id} className="rounded-md border border-border px-3 py-2 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{Number(s.round) === 3 ? "Final evaluation" : `Round ${s.round}`}</span>
              <Badge variant={variant}>{label}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {[formatDateTime(s.scheduled_at), capital(s.mode), s.panel].filter(Boolean).join(" · ")}
              {score != null ? ` · Score ${Number(score).toFixed(1)} of 5` : ""}
            </p>
            {s.status === "cancelled" ? (
              <ActionBy label="Cancelled by" by={s.updated_by_name} at={s.updated_at} className="flex flex-wrap gap-x-2" />
            ) : (
              <ActionBy label="Result by" by={s.evaluated_by_name} at={s.evaluated_at} className="flex flex-wrap gap-x-2" />
            )}
            {s.feedback ? <p className="mt-1 whitespace-pre-wrap break-words">{s.feedback}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}

function SkippedRound({ candidate }) {
  return (
    <div className="rounded-md border border-border px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">Round 2</span>
        <Badge variant="accent">Skipped</Badge>
      </div>
      <ActionBy label="Skipped by" by={candidate.round2_skipped_by_name} at={candidate.round2_skipped_at} className="flex flex-wrap gap-x-2" />
      {candidate.round2_skip_reason ? <p className="mt-1 whitespace-pre-wrap break-words">{candidate.round2_skip_reason}</p> : null}
    </div>
  );
}

/** A finished step: everything readable, nothing editable. */
export default function CompletedStep({ step, candidate, onBack, backLabel }) {
  const offerRows = [
    { label: "Offered salary per month", value: candidate.salary ? formatMoney(candidate.salary) : "—" },
    { label: "Joining date", value: formatDate(candidate.joining_date) },
  ];
  return (
    <FormSection variant="card" title={step.label} description="Completed and locked">
      {step.key === "application" ? <Rows rows={filledRows(candidate, APPLICATION_ROWS)} /> : null}
      {step.key === "screening" ? <Rows rows={filledRows(candidate, SCREENING_ROWS)} /> : null}
      {step.key === "interview" ? (
        <div className="space-y-2">
          <InterviewRecords schedules={candidate.interview_schedules} />
          {candidate.round2_skipped_at ? <SkippedRound candidate={candidate} /> : null}
        </div>
      ) : null}
      {step.key === "decision" ? <Rows rows={filledRows(candidate, DECISION_ROWS)} /> : null}
      {step.key === "offer" ? <Rows rows={offerRows} /> : null}
      {step.key === "joining" ? (
        <Rows rows={(candidate.onboarding_checklist || []).map((t) => ({ label: t.label, value: t.done ? "Done" : "Not done" }))} />
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-3">
        <Button type="button" size="sm" onClick={onBack}>
          {backLabel}
        </Button>
        {step.key === "application" && candidate.resume_url ? (
          <a className={LINK} href={candidate.resume_url} target="_blank" rel="noopener noreferrer">
            Open resume
          </a>
        ) : null}
        {step.key === "offer" ? <OfferLetterLinks candidate={candidate} /> : null}
        {step.key === "joining" && candidate.employee_id ? (
          <Link className={LINK} href={`/hrms/employees/${candidate.employee_id}`}>
            Open employee
          </Link>
        ) : null}
      </div>
    </FormSection>
  );
}
