"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import FormSection from "@/components/common/FormSection";
import { buttonVariants } from "@/components/ui/button";
import useModulePermission from "@/hooks/useModulePermission";
import { unwrap } from "@/lib/apiUnwrap";
import { toastErrorFromApi } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";
import { InterviewRecords } from "../../../candidates/[id]/components/CompletedStep";
import { RoundResult } from "../../components/InterviewSteps";

/** One interview: save the result or change the time while it is open, read-only afterwards. */
export default function HrmsInterviewPage() {
  const { id } = useParams();
  const router = useRouter();
  const perm = useModulePermission("hrms_interviews");
  const [row, setRow] = useState(null);

  const load = useCallback(async () => setRow(unwrap(await hrmsService.getInterview(id))), [id]);

  useEffect(() => {
    load().catch((err) => {
      toastErrorFromApi(err, "Failed to load interview");
      router.push("/hrms/interviews");
    });
  }, [load, router]);

  const open = row && (row.status === "scheduled" || (row.status === "completed" && row.result === "hold"));

  return (
    <ProtectedRoute>
      <AddEditPageShell title="Interview" listHref="/hrms/interviews" listLabel="Interviews">
        {!row ? (
          <div className="h-10 animate-pulse rounded-md bg-muted" />
        ) : (
          <div className="max-w-3xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="text-lg font-semibold text-[#1b365d]">{row.candidate_name || "Candidate"}</h1>
                <p className="text-sm text-muted-foreground">{row.position_title || "No position"}</p>
              </div>
              <Link className={buttonVariants({ variant: "outline", size: "sm" })} href={`/hrms/candidates/${row.candidate_id}`}>
                Open candidate
              </Link>
            </div>
            {open ? (
              <RoundResult schedule={row} onHold={Boolean(row.candidate?.hold_at)} canEdit={Boolean(perm.can_update)} onDone={load} />
            ) : (
              <FormSection variant="card" title="Interview record" description="Closed and read-only">
                <InterviewRecords schedules={[row]} />
              </FormSection>
            )}
          </div>
        )}
      </AddEditPageShell>
    </ProtectedRoute>
  );
}
