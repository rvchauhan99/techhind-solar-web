"use client";

import { useEffect, useState } from "react";
import FormGrid from "@/components/common/FormGrid";
import FormField from "@/components/common/FormField";
import Input from "@/components/common/Input";
import Select, { MenuItem } from "@/components/common/Select";
import Textarea from "@/components/common/Textarea";
import DateTimeField from "@/components/common/DateTimeField";
import AutocompleteField from "@/components/common/AutocompleteField";
import { Button } from "@/components/ui/button";
import { toastSuccess, toastWarning, toastErrorFromApi } from "@/utils/toast";
import { unwrap } from "@/lib/apiUnwrap";
import * as hrmsService from "@/services/hrmsService";
import { getGoogleStatus } from "@/services/companyService";
import StepPanel from "../../candidates/components/StepPanel";
import ReasonDialog from "../../candidates/components/ReasonDialog";
import { capital, formatDateTime } from "../../candidates/candidateView";

const MODES = [
  ["in_person", "In person"],
  ["video", "Video"],
  ["phone", "Phone"],
];
const CRITERIA = ["Communication", "Technical", "Culture Fit", "Problem Solving"];
const SCORES = [
  ["5", "5 - Excellent"],
  ["4", "4 - Good"],
  ["3", "3 - Average"],
  ["2", "2 - Weak"],
  ["1", "1 - Poor"],
];

/** The change is saved, but something around it (Meet link, an email) did not work. */
const showWarning = (res) => {
  const warning = unwrap(res)?.warning;
  if (warning) toastWarning(warning);
};

/** Schedule a round, or change the time of `schedule` when it is given. `canSkip`: round 2 may be skipped. */
export function ScheduleRound({ candidateId, round, schedule = null, defaultLink = "", onHold, canEdit, canSkip, onDone, onCancel }) {
  const [form, setForm] = useState({
    scheduled_at: schedule?.scheduled_at || "",
    mode: schedule?.mode || "in_person",
    duration_minutes: String(schedule?.duration_minutes || 60),
    meet_link: schedule?.meet_link || defaultLink || "",
    location: schedule?.location || "",
    notes: schedule?.notes || "",
  });
  const [google, setGoogle] = useState(false);
  const [panel, setPanel] = useState([]);
  const [oldPanel, setOldPanel] = useState(schedule?.panel || "");
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    let alive = true;
    getGoogleStatus()
      .then((res) => alive && setGoogle(Boolean(unwrap(res)?.connected)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // Show the saved interviewers by name; very old interviews only have the typed text.
  useEffect(() => {
    let alive = true;
    const ids = (schedule?.panel_member_ids || []).map(Number).filter((n) => n > 0);
    if (!ids.length) return undefined;
    Promise.all(ids.map((id) => hrmsService.resolveHrmsEmployee(id).catch(() => ({ id, label: `#${id}` })))).then((rows) => {
      if (!alive) return;
      setPanel(rows.filter(Boolean));
      setOldPanel("");
    });
    return () => {
      alive = false;
    };
  }, [schedule]);

  const mins = Number(form.duration_minutes);
  const missing = !form.scheduled_at
    ? "Choose the date and time"
    : !panel.length && !oldPanel
      ? "Choose the interviewer"
      : !Number.isInteger(mins) || mins < 15 || mins > 480
        ? "Duration must be 15 to 480 minutes"
        : "";

  const save = async () => {
    setBusy(true);
    try {
      const body = {
        ...form,
        duration_minutes: mins,
        meet_link: form.mode === "video" ? form.meet_link.trim() : "",
        location: form.mode === "in_person" ? form.location.trim() : "",
        notes: form.notes.trim() || null,
        panel: panel.length ? panel.map((p) => p.label || p.name).join(", ") : oldPanel,
        panel_member_ids: panel.length ? panel.map((p) => Number(p.id)) : null,
      };
      const res = schedule
        ? await hrmsService.updateInterview(schedule.id, body)
        : await hrmsService.createInterview({ ...body, candidate_id: Number(candidateId), round });
      toastSuccess(schedule ? "Interview changed" : `Round ${round} scheduled`);
      showWarning(res);
      await onDone();
    } catch (err) {
      toastErrorFromApi(err, "Could not save the interview");
    } finally {
      setBusy(false);
    }
  };

  const skip = async (reason) => {
    setBusy(true);
    try {
      await hrmsService.skipInterviewRound2(candidateId, reason);
      toastSuccess("Round 2 skipped");
      setAsk(null);
      await onDone();
    } catch (err) {
      toastErrorFromApi(err, "Could not skip round 2");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <StepPanel
        title={schedule ? `Change interview round ${round}` : `Schedule interview round ${round}`}
        help="Choose the time and the interviewer. You can send the invitation after saving."
        button={schedule ? "Save changes" : `Schedule round ${round}`}
        onNext={save}
        busy={busy}
        missing={missing}
        onHold={onHold}
        canEdit={canEdit}
        extra={
          onCancel ? (
            <Button type="button" variant="outline" size="lg" onClick={onCancel}>
              Back
            </Button>
          ) : canSkip && Number(round) === 2 && !schedule ? (
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={busy}
              onClick={() =>
                setAsk({
                  title: "Skip interview round 2?",
                  text: "The candidate goes straight to Final decision. The record shows that round 2 was skipped. This cannot be undone.",
                  button: "Skip round 2",
                  run: skip,
                })
              }
            >
              Skip round 2
            </Button>
          ) : null
        }
      >
        <FormGrid cols={2}>
          <FormField>
            <DateTimeField label="Date and time" name="scheduled_at" value={form.scheduled_at} onChange={set("scheduled_at")} required />
          </FormField>
          <FormField>
            <AutocompleteField
              label="Interviewer"
              name="panel"
              multiple
              required
              placeholder={oldPanel || "Type a name…"}
              asyncLoadOptions={(q) => hrmsService.searchHrmsEmployees(q)}
              getOptionLabel={(o) => o?.label ?? o?.name ?? ""}
              value={panel}
              onChange={(_e, list) => setPanel(Array.isArray(list) ? list : [])}
            />
          </FormField>
          <FormField>
            <Select label="Mode" name="mode" clearable={false} value={form.mode} onChange={set("mode")}>
              {MODES.map(([value, label]) => (
                <MenuItem key={value} value={value}>{label}</MenuItem>
              ))}
            </Select>
          </FormField>
          <FormField>
            <Input label="Duration (minutes)" name="duration_minutes" type="number" value={form.duration_minutes} onChange={set("duration_minutes")} />
          </FormField>
          {form.mode === "video" ? (
            <FormField className="md:col-span-2">
              <Input label="Meeting link" name="meet_link" value={form.meet_link} onChange={set("meet_link")} placeholder="https://…" />
              <p className="mt-1 text-xs text-muted-foreground">
                {google
                  ? "Leave empty: a Google Meet link is created when you save."
                  : "Paste the link, or set up Google in Company Profile → Email Settings to get one automatically."}
              </p>
            </FormField>
          ) : null}
          {form.mode === "in_person" ? (
            <FormField className="md:col-span-2">
              <Input label="Interview address" name="location" value={form.location} onChange={set("location")} placeholder="Leave empty for the company address" />
            </FormField>
          ) : null}
          <FormField className="md:col-span-2">
            <Textarea label="Notes for the interviewer" name="notes" value={form.notes} onChange={set("notes")} rows={2} />
          </FormField>
        </FormGrid>
      </StepPanel>
      <ReasonDialog ask={ask} busy={busy} onClose={() => setAsk(null)} />
    </>
  );
}

/** Whether the candidate and the interviewers know about the interview, and the Send button. */
function Invitation({ schedule, disabled, onDone }) {
  const [busy, setBusy] = useState(false);
  const sent = schedule.invitation;
  const past = new Date(schedule.scheduled_at) <= new Date();

  const send = async () => {
    setBusy(true);
    try {
      const res = await hrmsService.sendInterviewInvitation(schedule.id);
      toastSuccess("Invitation sent");
      showWarning(res);
      await onDone();
    } catch (err) {
      toastErrorFromApi(err, "Could not send the invitation");
    } finally {
      setBusy(false);
    }
  };

  const text = !sent
    ? past
      ? "Invitation was not sent."
      : "Invitation not sent yet. Send the date, time and details to the candidate and the interviewers."
    : sent.changed
      ? "The interview changed after the invitation was sent. Send the new details."
      : `Invitation sent on ${formatDateTime(sent.sent_at)} to ${sent.recipients.join(", ")}.`;
  const waiting = !past && (!sent || sent.changed);
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm ${
        waiting ? "border-amber-300 bg-amber-50 text-amber-900" : "border-border bg-muted/40"
      }`}
    >
      <span className="min-w-0 flex-1 break-words">{text}</span>
      {past ? null : (
        <Button type="button" size="sm" variant={waiting ? "default" : "outline"} loading={busy} disabled={disabled || busy} onClick={send}>
          {!sent ? "Send invitation" : sent.changed ? "Send updated invitation" : "Send again"}
        </Button>
      )}
    </div>
  );
}

/** Save the result of a scheduled round: passed, hold or not passed. */
export function RoundResult({ schedule, onHold, canEdit, onDone }) {
  const round = Number(schedule.round);
  const [scores, setScores] = useState(() =>
    Object.fromEntries((schedule.scorecard?.criteria || []).filter((c) => c.score > 0).map((c) => [c.name, String(c.score)]))
  );
  const [feedback, setFeedback] = useState(schedule.feedback || "");
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState(null);
  const [editing, setEditing] = useState(false);

  const run = async (work, message, fallback) => {
    setBusy(true);
    try {
      await work();
      toastSuccess(message);
      setAsk(null);
      await onDone();
    } catch (err) {
      toastErrorFromApi(err, fallback);
    } finally {
      setBusy(false);
    }
  };
  const save = (result, text = feedback, message = `Round ${round} passed`) =>
    run(
      () =>
        hrmsService.evaluateInterview(schedule.id, {
          result,
          feedback: text.trim() || null,
          scorecard: Object.keys(scores).length
            ? {
                criteria: CRITERIA.filter((c) => scores[c]).map((name) => ({ name, score: Number(scores[name]), max: 5 })),
                overall_result: result,
              }
            : null,
        }),
      message,
      "Could not save the result"
    );

  if (editing) {
    return (
      <ScheduleRound
        candidateId={schedule.candidate_id}
        round={round}
        schedule={schedule}
        onHold={onHold}
        canEdit={canEdit}
        onCancel={() => setEditing(false)}
        onDone={async () => {
          await onDone();
          setEditing(false);
        }}
      />
    );
  }

  const left = CRITERIA.filter((c) => !scores[c]).length;
  const scheduled = schedule.status === "scheduled";
  return (
    <>
      <StepPanel
        title={round === 3 ? "How was the final evaluation?" : `How was interview round ${round}?`}
        help={[formatDateTime(schedule.scheduled_at), capital(schedule.mode), schedule.panel].filter(Boolean).join(" · ")}
        button={round === 3 ? "Passed" : `Round ${round} passed`}
        onNext={() => save("pass")}
        busy={busy}
        missing={left ? `Give ${left} more ${left === 1 ? "score" : "scores"} to pass the round` : ""}
        onHold={onHold}
        canEdit={canEdit}
        extra={
          <>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={busy}
              onClick={() =>
                setAsk({
                  title: "Put on hold after this interview?",
                  text: "The candidate waits here. Press Resume later and save the final result.",
                  button: "Put on hold",
                  reason: feedback,
                  run: (reason) => save("hold", reason, "Candidate is on hold"),
                })
              }
            >
              Decide later
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="border-red-600 text-red-700 hover:bg-red-50"
              disabled={busy}
              onClick={() =>
                setAsk({
                  title: "Interview not passed?",
                  text: "The candidate will be rejected and the record becomes read-only.",
                  button: "Reject candidate",
                  danger: true,
                  required: true,
                  reason: feedback,
                  run: (reason) => save("fail", reason, "Candidate rejected"),
                })
              }
            >
              Not passed
            </Button>
          </>
        }
      >
        {scheduled && canEdit ? <Invitation schedule={schedule} disabled={busy || onHold} onDone={onDone} /> : null}
        {schedule.meet_link || (scheduled && canEdit) ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            {schedule.meet_link ? (
              <a href={schedule.meet_link} target="_blank" rel="noopener noreferrer" className="font-medium text-[#00823b] hover:underline">
                Open meeting link
              </a>
            ) : null}
            {scheduled ? (
              <>
                <Button type="button" size="sm" variant="outline" onClick={() => setEditing(true)}>
                  Change time
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setAsk({
                      title: "Cancel this interview?",
                      text: `The candidate stays in the Interview step, and you can schedule the round again.${
                        schedule.invitation ? " Everyone who got the invitation is informed by email." : ""
                      }`,
                      button: "Cancel interview",
                      danger: true,
                      noReason: true,
                      run: () => run(async () => showWarning(await hrmsService.cancelInterview(schedule.id)), "Interview cancelled", "Could not cancel"),
                    })
                  }
                >
                  Cancel interview
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
        <FormGrid cols={2}>
          {CRITERIA.map((name) => (
            <FormField key={name}>
              <Select
                label={name}
                name={`score_${name}`}
                value={scores[name] || ""}
                onChange={(e) => setScores((s) => ({ ...s, [name]: e.target.value }))}
                required
              >
                <MenuItem value="">Select</MenuItem>
                {SCORES.map(([value, label]) => (
                  <MenuItem key={value} value={value}>{label}</MenuItem>
                ))}
              </Select>
            </FormField>
          ))}
          <FormField className="md:col-span-2">
            <Textarea label="Feedback" name="feedback" value={feedback} onChange={(e) => setFeedback(e.target.value)} rows={3} />
          </FormField>
        </FormGrid>
      </StepPanel>
      <ReasonDialog ask={ask} busy={busy} onClose={() => setAsk(null)} />
    </>
  );
}
