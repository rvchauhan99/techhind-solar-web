"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { IconPlayerPause, IconPlayerPlay, IconX } from "@tabler/icons-react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import useModulePermission from "@/hooks/useModulePermission";
import { isSuperAdminRole } from "@/lib/platformRoleAccess";
import { unwrap } from "@/lib/apiUnwrap";
import { toastSuccess, toastErrorFromApi } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";
import { ScheduleRound, RoundResult } from "../../interviews/components/InterviewSteps";
import ReasonDialog from "../components/ReasonDialog";
import { fullName, waitingText } from "../candidateView";
import { openWhatsApp } from "../whatsapp";
import StepBar from "./components/StepBar";
import CompletedStep from "./components/CompletedStep";
import { ContactCard, HistoryCard } from "./components/CandidateSide";
import {
  ApplicationStep,
  ClosedPanel,
  DecisionStep,
  JoiningStep,
  OfferAnswerStep,
  ScreeningStep,
  SendOfferStep,
} from "./components/StepForms";

/** The work of the current step. `key` changes with the step, so every form starts fresh. */
function CurrentStep({ candidate, perm, interviewPerm, onDone, onDeclined }) {
  const { next_action: next, status } = candidate.pipeline;
  const onHold = status === "on_hold";
  const common = { candidate, onHold, canEdit: Boolean(perm.can_update), onDone };
  const stage = Number(candidate.stage);
  const schedules = candidate.interview_schedules || [];
  const round = stage === 5 ? 2 : 1;
  const open = schedules.find(
    (s) => Number(s.round) === round && (s.status === "scheduled" || (s.status === "completed" && s.result === "hold"))
  );
  if (stage >= 3 && stage <= 5) {
    return open ? (
      <RoundResult key={`result-${open.id}`} schedule={open} onHold={onHold} canEdit={Boolean(interviewPerm.can_update)} onDone={onDone} />
    ) : (
      <ScheduleRound
        key={`round-${round}`}
        candidateId={candidate.id}
        round={round}
        defaultLink={candidate.meet_link}
        onHold={onHold}
        canEdit={Boolean(interviewPerm.can_create)}
        canSkip={Boolean(interviewPerm.can_update)}
        onDone={onDone}
      />
    );
  }
  switch (stage) {
    case 1:
      return <ApplicationStep key="1" {...common} />;
    case 2:
      return <ScreeningStep key="2" {...common} />;
    case 6:
      return <DecisionStep key="6" {...common} />;
    case 7:
      return <SendOfferStep key="7" {...common} />;
    case 8:
      return <OfferAnswerStep key="8" {...common} onDeclined={onDeclined} />;
    case 9:
      return <JoiningStep key="9" {...common} />;
    default:
      return <p>{next?.label}</p>;
  }
}

export default function HrmsCandidatePage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const perm = useModulePermission("hrms_candidates");
  const interviewPerm = useModulePermission("hrms_interviews");
  const [candidate, setCandidate] = useState(null);
  const [activities, setActivities] = useState([]);
  const [viewing, setViewing] = useState(null);
  const [notice, setNotice] = useState("");
  const [ask, setAsk] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [row, log] = await Promise.all([
      hrmsService.getCandidate(id),
      hrmsService.listCandidateActivities(id, { limit: 200 }).catch(() => null),
    ]);
    setCandidate(unwrap(row));
    setActivities(unwrap(log)?.data || []);
    setNotice("");
  }, [id]);

  useEffect(() => {
    load().catch((err) => {
      toastErrorFromApi(err, "Failed to load candidate");
      router.push("/hrms/candidates");
    });
  }, [load, router]);

  const change = async (body, message) => {
    setBusy(true);
    try {
      await hrmsService.patchCandidateStage(id, body);
      toastSuccess(message);
      setAsk(null);
      setViewing(null);
      await load();
    } catch (err) {
      toastErrorFromApi(err, "Could not save");
    } finally {
      setBusy(false);
    }
  };

  const askReject = (reason = "") =>
    setAsk({
      title: `Reject ${fullName(candidate)}?`,
      text: "The record becomes read-only. Only a SuperAdmin can reopen it.",
      button: "Reject candidate",
      danger: true,
      required: true,
      reason,
      run: (text) => change({ reject: true, reason: text }, "Candidate rejected"),
    });

  const pipeline = candidate?.pipeline;
  const isOpen = pipeline?.status === "open" || pipeline?.status === "on_hold";
  const onHold = pipeline?.status === "on_hold";
  const past = pipeline?.steps.find((s) => s.key === viewing && s.state === "done");

  const pick = (step) => {
    setNotice("");
    if (step.state === "done") setViewing(step.key);
    else if (step.state === "locked") {
      setNotice(
        pipeline.status === "rejected" ? "This candidate is rejected." : `${step.label} is locked. ${step.lock_reason}.`
      );
    } else setViewing(null);
  };

  return (
    <ProtectedRoute>
      <AddEditPageShell title={candidate ? fullName(candidate) : "Candidate"} listHref="/hrms/candidates" listLabel="Candidate Pipeline">
        {!candidate ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-10 animate-pulse rounded-md bg-muted" />
            ))}
          </div>
        ) : (
          <div className="space-y-3 pb-4">
            {/* Buttons stay beside the name: toasts open in the top right corner and would cover them. */}
            <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="min-w-0">
                <h1 className="break-words text-lg font-semibold text-[#1b365d]">{fullName(candidate)}</h1>
                <p className="text-sm text-muted-foreground">
                  {candidate.position_title || "No position"}
                  {pipeline.waiting_days != null ? ` · In this step: ${waitingText(pipeline.waiting_days).toLowerCase()}` : ""}
                </p>
              </div>
              {isOpen && perm.can_update ? (
                <div className="flex gap-2">
                  {onHold ? (
                    <Button type="button" startIcon={<IconPlayerPlay />} loading={busy} disabled={busy} onClick={() => change({ hold: false }, "Resumed")}>
                      Resume
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      startIcon={<IconPlayerPause />}
                      onClick={() =>
                        setAsk({
                          title: `Put ${fullName(candidate)} on hold?`,
                          text: "Nothing moves until someone presses Resume.",
                          button: "Put on hold",
                          run: (reason) => change({ hold: true, reason }, "Candidate is on hold"),
                        })
                      }
                    >
                      Hold
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    className="border-red-600 text-red-700 hover:bg-red-50"
                    startIcon={<IconX />}
                    onClick={() => askReject()}
                  >
                    Reject
                  </Button>
                </div>
              ) : null}
            </header>

            <StepBar steps={pipeline.steps} round2Skipped={Boolean(candidate.round2_skipped_at)} selected={past?.key} onHold={onHold} onPick={pick} notice={notice} />

            {onHold ? (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-[#f37021]/40 bg-[#f37021]/5 px-3 py-2 text-sm">
                <Badge variant="accent">On hold</Badge>
                <span className="break-words">{candidate.hold_reason || "No reason written."}</span>
              </div>
            ) : null}

            <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
              <main className="min-w-0">
                {past ? (
                  <CompletedStep
                    step={past}
                    candidate={candidate}
                    onBack={() => setViewing(null)}
                    backLabel={isOpen ? "Go to current step" : "Back"}
                  />
                ) : isOpen ? (
                  <CurrentStep
                    candidate={candidate}
                    perm={perm}
                    interviewPerm={interviewPerm}
                    onDone={load}
                    onDeclined={() => askReject("Offer declined by the candidate")}
                  />
                ) : (
                  <ClosedPanel
                    candidate={candidate}
                    name={fullName(candidate)}
                    canReopen={isSuperAdminRole(user)}
                    onReopen={() =>
                      setAsk({
                        title: `Reopen ${fullName(candidate)}?`,
                        text: `The candidate returns to the ${pipeline.step_label} step.`,
                        button: "Reopen candidate",
                        required: true,
                        run: (reason) => change({ reopen: true, reason }, "Candidate reopened"),
                      })
                    }
                  />
                )}
              </main>
              <aside className="min-w-0 space-y-3">
                <ContactCard
                  candidate={candidate}
                  canEdit={Boolean(perm.can_update)}
                  onDone={load}
                  onWhatsApp={() => openWhatsApp(candidate)}
                />
                <HistoryCard activities={activities} />
              </aside>
            </div>
          </div>
        )}
        <ReasonDialog ask={ask} busy={busy} onClose={() => setAsk(null)} />
      </AddEditPageShell>
    </ProtectedRoute>
  );
}
