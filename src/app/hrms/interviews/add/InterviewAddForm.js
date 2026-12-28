"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import AutocompleteField from "@/components/common/AutocompleteField";
import FormSection from "@/components/common/FormSection";
import useModulePermission from "@/hooks/useModulePermission";
import { unwrap } from "@/lib/apiUnwrap";
import { toastErrorFromApi } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";
import { ScheduleRound } from "../components/InterviewSteps";

/** Pick a candidate whose interview is due; the round follows from where the candidate is. */
export default function InterviewAddForm() {
  const router = useRouter();
  const wanted = useSearchParams().get("candidate_id");
  const perm = useModulePermission("hrms_interviews");
  const [due, setDue] = useState(null);
  const [candidate, setCandidate] = useState(null);

  useEffect(() => {
    hrmsService
      .getInterviewMeta()
      .then((res) => {
        const rows = unwrap(res)?.candidates || [];
        setDue(rows);
        setCandidate(rows.find((c) => String(c.id) === wanted) || null);
      })
      .catch((err) => {
        toastErrorFromApi(err, "Could not load the candidates");
        setDue([]);
      });
  }, [wanted]);

  const search = async (q) => {
    const text = String(q || "").toLowerCase();
    return (due || []).filter((c) => `${c.label} ${c.mobile}`.toLowerCase().includes(text));
  };

  return (
    <ProtectedRoute>
      <AddEditPageShell title="Schedule interview" listHref="/hrms/interviews" listLabel="Interviews">
        <div className="max-w-3xl space-y-3">
          <FormSection
            variant="card"
            title="Candidate"
            description="Only candidates who have passed HR screening and are waiting for an interview time."
          >
            {due && !due.length ? (
              <p className="text-sm text-muted-foreground">No candidate is waiting for an interview time.</p>
            ) : (
              <AutocompleteField
                key={due ? "ready" : "loading"}
                label="Candidate"
                name="candidate_id"
                required
                disabled={!due}
                placeholder="Type to search…"
                asyncLoadOptions={search}
                getOptionLabel={(o) => o?.label ?? ""}
                value={candidate}
                onChange={(_e, opt) => setCandidate(opt || null)}
              />
            )}
          </FormSection>
          {candidate ? (
            <ScheduleRound
              key={candidate.id}
              candidateId={candidate.id}
              round={candidate.round}
              canEdit={Boolean(perm.can_create)}
              canSkip={Boolean(perm.can_update)}
              onDone={async () => router.push(`/hrms/candidates/${candidate.id}`)}
            />
          ) : null}
        </div>
      </AddEditPageShell>
    </ProtectedRoute>
  );
}
