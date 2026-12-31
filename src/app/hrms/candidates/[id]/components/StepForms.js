"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
import FormField from "@/components/common/FormField";
import Input from "@/components/common/Input";
import Select, { MenuItem } from "@/components/common/Select";
import Textarea from "@/components/common/Textarea";
import DateField from "@/components/common/DateField";
import Checkbox from "@/components/common/Checkbox";
import AutocompleteField from "@/components/common/AutocompleteField";
import { Button, buttonVariants } from "@/components/ui/button";
import { toastSuccess, toastErrorFromApi, toastInfo } from "@/utils/toast";
import { getReferenceOptionsSearch } from "@/services/mastersService";
import * as hrmsService from "@/services/hrmsService";
import StepPanel from "../../components/StepPanel";
import { FIELD_EXPERIENCE, JOIN_TIMELINES, formatDate, formatMoney } from "../../candidateView";
import OfferLetterLinks, { DownloadLetterButton } from "./OfferLetterLinks";

const LINK = buttonVariants({ variant: "outline", size: "sm" });
const YES_NO = [["yes", "Yes"], ["no", "No"]];
const TEST_RESULTS = [["pass", "Passed"], ["fail", "Failed"], ["hold", "On hold"]];
const EXPLAINED = ["policy_understanding", "probation_understanding", "notice_understanding", "time_rules_understanding"];

/** Form values of some candidate fields, plus the body to send (blank = empty). */
function useFields(candidate, keys) {
  const [values, setValues] = useState(() => Object.fromEntries(keys.map((k) => [k, candidate[k] == null ? "" : String(candidate[k])])));
  const set = (key, clean) => (e) => {
    const value = clean ? clean(e.target.value) : e.target.value;
    setValues((v) => ({ ...v, [key]: value }));
  };
  const body = () => Object.fromEntries(keys.map((k) => [k, String(values[k] ?? "").trim() || null]));
  return { values, set, body };
}

/** Run one save, show the message, then reload the candidate. */
function useSave(onDone) {
  const [busy, setBusy] = useState("");
  const save = async (name, work, message, { failed = "Could not save" } = {}) => {
    setBusy(name);
    try {
      const res = await work();
      toastSuccess(message);
      await onDone();
      return res;
    } catch (err) {
      toastErrorFromApi(err, failed);
      return null;
    } finally {
      setBusy("");
    }
  };
  return { busy, save };
}

const digits = (v) => v.replace(/\D/g, "");
const money = (v) => v.replace(/[^\d.]/g, "");

function Choice({ f, name, label, options, required }) {
  return (
    <FormField>
      <Select label={label} name={name} value={f.values[name]} onChange={f.set(name)} required={required}>
        <MenuItem value="">Select</MenuItem>
        {options.map(([value, text]) => (
          <MenuItem key={value} value={value}>{text}</MenuItem>
        ))}
      </Select>
    </FormField>
  );
}

function Text({ f, name, label, clean, area, wide, ...props }) {
  const Field = area ? Textarea : Input;
  return (
    <FormField className={wide ? "md:col-span-2" : undefined}>
      <Field label={label} name={name} value={f.values[name]} onChange={f.set(name, clean)} {...(area ? { rows: 2 } : {})} {...props} />
    </FormField>
  );
}

// ---------------------------------------------------------------- 1 Application
export function ApplicationStep({ candidate, onHold, canEdit, onDone }) {
  const f = useFields(candidate, ["experience", "education", "current_designation", "date_of_birth", "gender", "marital_status"]);
  const [checks, setChecks] = useState({ resume: false, contact: false });
  const { busy, save } = useSave(onDone);
  const fileRef = useRef(null);
  const hasResume = Boolean(candidate.resume_url);
  const left = [checks.resume, checks.contact].filter((x) => !x).length;
  const send = (status) => hrmsService.patchCandidateEval(candidate.id, { section: "personal", ...f.body(), ...(status ? { status } : {}) });

  const upload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toastInfo("Resume must be 2MB or smaller");
      return;
    }
    save("resume", () => hrmsService.uploadCandidateResume(candidate.id, file), "Resume uploaded", { failed: "Resume upload failed" });
  };

  return (
    <StepPanel
      title="Check the application"
      help="Read the resume and confirm the basic details."
      button="Application is OK"
      busy={busy === "next"}
      onNext={() => save("next", () => send("pass"), "Application checked")}
      missing={left ? `${left} ${left === 1 ? "item" : "items"} left to tick` : ""}
      onHold={onHold}
      canEdit={canEdit}
      extra={<SaveForLater busy={busy === "later"} onClick={() => save("later", () => send(), "Saved")} />}
    >
      <div className="flex flex-wrap items-center gap-2">
        {hasResume ? (
          <a className={LINK} href={candidate.resume_url} target="_blank" rel="noopener noreferrer">
            Open resume
          </a>
        ) : null}
        {canEdit ? (
          <>
            <Button type="button" size="sm" variant={hasResume ? "ghost" : "outline"} loading={busy === "resume"} disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
              {hasResume ? "Replace resume" : "Upload resume"}
            </Button>
            <span className="text-xs text-muted-foreground">PDF, DOC or DOCX, up to 2 MB</span>
          </>
        ) : null}
        <input ref={fileRef} type="file" accept=".pdf,.doc,.docx,application/pdf" className="hidden" onChange={upload} />
      </div>
      <FormGrid cols={2}>
        <Text f={f} name="experience" label="Work experience" area />
        <Text f={f} name="education" label="Education" area />
        <Text f={f} name="current_designation" label="Current designation" />
        <FormField>
          <DateField label="Date of birth" name="date_of_birth" maxDate="today" value={f.values.date_of_birth.slice(0, 10)} onChange={f.set("date_of_birth")} />
        </FormField>
        <Choice f={f} name="gender" label="Gender" options={[["male", "Male"], ["female", "Female"], ["other", "Other"]]} />
        <Choice f={f} name="marital_status" label="Marital status" options={[["married", "Married"], ["unmarried", "Unmarried"]]} />
      </FormGrid>
      <div className="space-y-2">
        <Checkbox
          name="check_resume"
          label={hasResume ? "Resume checked" : "No resume received, details confirmed on the phone"}
          checked={checks.resume}
          onCheckedChange={(on) => setChecks((c) => ({ ...c, resume: on }))}
        />
        <Checkbox
          name="check_contact"
          label="Mobile and email confirmed"
          checked={checks.contact}
          onCheckedChange={(on) => setChecks((c) => ({ ...c, contact: on }))}
        />
      </div>
    </StepPanel>
  );
}

function SaveForLater({ busy, onClick }) {
  return (
    <Button type="button" variant="outline" size="lg" loading={busy} disabled={busy} onClick={onClick}>
      Save for later
    </Button>
  );
}

// ---------------------------------------------------------------- 2 HR screening
const SCREENING_KEYS = [
  "current_ctc", "expected_ctc", "in_hand_salary", "notice_period_days", "why_this_job", "join_timeline", "same_field",
  "experience_in_field", "solar_experience", "job_responsibilities", "currently_working", "previous_job_status", "gap_months",
  "days_left", "relocation", "ready_for_travel", "own_vehicle", "describe_yourself", "manager_feedback",
];

export function ScreeningStep({ candidate, onHold, canEdit, onDone }) {
  const f = useFields(candidate, SCREENING_KEYS);
  const { busy, save } = useSave(onDone);
  const send = (status) => hrmsService.patchCandidateEval(candidate.id, { section: "hr", ...f.body(), ...(status ? { status } : {}) });
  const missing = !(Number(f.values.expected_ctc) > 0)
    ? "Fill in the expected CTC per year"
    : f.values.notice_period_days === ""
      ? "Fill in the notice period (0 if none)"
      : "";
  return (
    <StepPanel
      title="Complete the HR screening call"
      help="Fill in what the candidate says on the call. Answers from the interview form are already here."
      button="Screening passed"
      busy={busy === "next"}
      onNext={() => save("next", () => send("pass"), "HR screening passed")}
      missing={missing}
      onHold={onHold}
      canEdit={canEdit}
      extra={<SaveForLater busy={busy === "later"} onClick={() => save("later", () => send(), "Saved")} />}
    >
      <FormGrid cols={2}>
        <Text f={f} name="current_ctc" label="Current CTC per year" clean={money} inputMode="decimal" />
        <Text f={f} name="expected_ctc" label="Expected CTC per year" clean={money} inputMode="decimal" required />
        <Text f={f} name="notice_period_days" label="Notice period (days)" clean={digits} inputMode="numeric" required />
        <Choice f={f} name="join_timeline" label="Can join in" options={Object.entries(JOIN_TIMELINES)} />
        <Text f={f} name="why_this_job" label="Reason for change" area wide />
        <Text f={f} name="manager_feedback" label="HR remarks" area wide />
      </FormGrid>
      <FormSection variant="card" title="More questions (optional)" collapsible defaultOpen={false}>
        <FormGrid cols={2}>
          <Text f={f} name="in_hand_salary" label="Monthly in-hand salary" clean={money} inputMode="decimal" />
          <Choice f={f} name="same_field" label="Works in the same field" options={YES_NO} />
          <Choice f={f} name="experience_in_field" label="Experience in this field" options={Object.entries(FIELD_EXPERIENCE)} />
          <Choice f={f} name="solar_experience" label="Solar experience" options={YES_NO} />
          <Choice f={f} name="currently_working" label="Currently working" options={YES_NO} />
          <Text f={f} name="previous_job_status" label="Previous job status" />
          <Text f={f} name="days_left" label="Days left in current job" clean={digits} inputMode="numeric" />
          <Text f={f} name="gap_months" label="Gap (months)" clean={digits} inputMode="numeric" />
          <Text f={f} name="relocation" label="Ready to relocate" />
          <Choice f={f} name="ready_for_travel" label="Ready to travel" options={YES_NO} />
          <Choice f={f} name="own_vehicle" label="Own vehicle" options={YES_NO} />
          <Text f={f} name="job_responsibilities" label="Current work" area wide />
          <Text f={f} name="describe_yourself" label="About the candidate" area wide />
        </FormGrid>
      </FormSection>
    </StepPanel>
  );
}

// ---------------------------------------------------------------- 4 Final decision
export function DecisionStep({ candidate, onHold, canEdit, onDone }) {
  const f = useFields(candidate, ["salary", "joining_date"]);
  const t = useFields(candidate, [
    "aptitude_status", "aptitude_mark", "aptitude_upload_url", "practical_status", "practical_comments_others", "practical_upload_url",
  ]);
  const [explained, setExplained] = useState(EXPLAINED.every((k) => candidate[k] === "yes"));
  const { busy, save } = useSave(onDone);
  const missing = !(Number(f.values.salary) > 0)
    ? "Fill in the offered salary"
    : !f.values.joining_date
      ? "Choose the joining date"
      : !explained
        ? "1 item left to tick"
        : "";
  const pass = () =>
    hrmsService.patchCandidateEval(candidate.id, {
      section: "final",
      status: "pass",
      ...f.body(),
      ...Object.fromEntries(EXPLAINED.map((k) => [k, "yes"])),
    });
  const saveTests = async () => {
    for (const section of ["aptitude", "practical"]) {
      const { [`${section}_status`]: status, ...answers } = Object.fromEntries(
        Object.entries(t.body()).filter(([k]) => k.startsWith(section))
      );
      if (status) await hrmsService.patchCandidateEval(candidate.id, { section, status, ...answers });
    }
  };
  return (
    <StepPanel
      title="Take the final decision"
      help="These details go into the offer letter. They lock once the offer is sent."
      button="Select candidate"
      busy={busy === "next"}
      onNext={() => save("next", pass, "Candidate selected")}
      missing={missing}
      onHold={onHold}
      canEdit={canEdit}
    >
      <FormGrid cols={2}>
        <Text f={f} name="salary" label="Offered gross salary per month" clean={money} inputMode="decimal" required helperText="Becomes the employee's salary when the candidate joins" />
        <FormField>
          <DateField label="Joining date" name="joining_date" value={f.values.joining_date.slice(0, 10)} onChange={f.set("joining_date")} required />
        </FormField>
      </FormGrid>
      <Checkbox
        name="explained"
        label="Company policy, probation, notice period and working time rules explained to the candidate"
        checked={explained}
        onCheckedChange={setExplained}
      />
      <FormSection variant="card" title="Aptitude or practical test (optional)" collapsible defaultOpen={Boolean(t.values.aptitude_status || t.values.practical_status)}>
        <FormGrid cols={3}>
          <Choice f={t} name="aptitude_status" label="Aptitude test" options={TEST_RESULTS} />
          <Text f={t} name="aptitude_mark" label="Marks" clean={money} inputMode="decimal" />
          <Text f={t} name="aptitude_upload_url" label="Paper link" />
          <Choice f={t} name="practical_status" label="Practical test" options={TEST_RESULTS} />
          <Text f={t} name="practical_comments_others" label="Remarks" />
          <Text f={t} name="practical_upload_url" label="File link" />
        </FormGrid>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="mt-3"
          loading={busy === "tests"}
          disabled={Boolean(busy) || !(t.values.aptitude_status || t.values.practical_status)}
          onClick={() => save("tests", saveTests, "Test result saved")}
        >
          Save test result
        </Button>
      </FormSection>
    </StepPanel>
  );
}

// ---------------------------------------------------------------- 5 Offer
/** `revise`: the offer was already sent, so the salary or date changes and the letter goes out again. */
export function SendOfferStep({ candidate, revise = false, onHold, canEdit, onDone, onCancel }) {
  const f = useFields(candidate, ["salary", "joining_date"]);
  const [editing, setEditing] = useState(revise || !candidate.salary || !candidate.joining_date);
  const [email, setEmail] = useState(Boolean(candidate.email));
  const [link, setLink] = useState("");
  const { busy, save } = useSave(onDone);
  const missing = !(Number(f.values.salary) > 0)
    ? "Fill in the offered salary"
    : !f.values.joining_date
      ? "Choose the joining date"
      : !candidate.address
        ? "The letter needs the candidate's address. Add it under Contact."
        : "";
  const body = { ...f.body(), ...(revise ? { revise: true } : {}) };
  const sent = revise ? "Revised offer sent" : "Offer letter sent";
  const linkReady = /^https?:\/\/\S+$/i.test(link.trim()) && Number(f.values.salary) > 0 && f.values.joining_date;
  return (
    <StepPanel
      title={revise ? "Revise the offer" : "Send the offer letter"}
      help={
        revise
          ? "Change the salary or joining date and send again. The candidate must accept the new offer."
          : "The letter uses the salary and joining date from the final decision."
      }
      button={revise ? "Send revised offer" : "Send offer letter"}
      busy={busy === "next"}
      onNext={() =>
        save("next", () => hrmsService.generateCandidateOfferLetter(candidate.id, { letter_type: "offer_letter", send_email: email, ...body }), sent, {
          failed: "Offer letter was not sent",
        })
      }
      missing={missing}
      onHold={onHold}
      canEdit={canEdit}
      extra={
        <>
          <DownloadLetterButton
            candidate={candidate}
            size="lg"
            disabled={Boolean(missing || busy)}
            getPdf={() => hrmsService.previewCandidateOfferLetter(candidate.id, { letter_type: "offer_letter", ...f.body() })}
          />
          {onCancel ? (
            <Button type="button" variant="outline" size="lg" onClick={onCancel}>Back</Button>
          ) : editing ? null : (
            <Button type="button" variant="outline" size="lg" onClick={() => setEditing(true)}>Change salary or date</Button>
          )}
        </>
      }
    >
      {editing ? (
        <FormGrid cols={2}>
          <Text f={f} name="salary" label="Offered gross salary per month" clean={money} inputMode="decimal" required />
          <FormField>
            <DateField label="Joining date" name="joining_date" value={f.values.joining_date.slice(0, 10)} onChange={f.set("joining_date")} required />
          </FormField>
        </FormGrid>
      ) : (
        <OfferSummary candidate={candidate} />
      )}
      {candidate.email ? (
        <Checkbox name="email_offer" label={`Email the letter to ${candidate.email}`} checked={email} onCheckedChange={setEmail} />
      ) : null}
      <p className="text-xs text-muted-foreground">
        {email
          ? "Download only saves the letter on this computer. It is emailed when you press the main button."
          : "No email will be sent. Download the letter, give it to the candidate, then press the main button to go to the next step."}
      </p>
      <FormSection variant="card" title="Letter already made outside the system?" collapsible defaultOpen={false}>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[220px] flex-1">
            <Input label="Offer letter link" name="offer_link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://…" />
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            loading={busy === "link"}
            disabled={Boolean(busy) || !linkReady}
            onClick={() => save("link", () => hrmsService.patchCandidateOfferLetter(candidate.id, { offer_letter_url: link.trim(), ...body }), sent)}
          >
            Use this link
          </Button>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">No email is sent. Share this letter with the candidate yourself.</p>
      </FormSection>
    </StepPanel>
  );
}

function OfferSummary({ candidate }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      <div>
        <dt className="text-xs text-muted-foreground">Offered gross salary per month</dt>
        <dd className="text-sm font-medium">{candidate.salary ? formatMoney(candidate.salary) : "—"}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Joining date</dt>
        <dd className="text-sm font-medium">{formatDate(candidate.joining_date)}</dd>
      </div>
    </dl>
  );
}

export function OfferAnswerStep({ candidate, onHold, canEdit, onDone, onDeclined }) {
  const [revising, setRevising] = useState(false);
  const { busy, save } = useSave(onDone);
  if (revising) {
    return (
      <SendOfferStep
        candidate={candidate}
        revise
        onHold={onHold}
        canEdit={canEdit}
        onCancel={() => setRevising(false)}
        onDone={async () => {
          await onDone();
          setRevising(false);
        }}
      />
    );
  }
  return (
    <StepPanel
      title="Waiting for the candidate to accept"
      help="Record the answer when the candidate replies. Joining opens only after the offer is accepted."
      button="Offer accepted"
      busy={busy === "next"}
      onNext={() => save("next", () => hrmsService.acceptCandidateOffer(candidate.id), "Offer accepted")}
      onHold={onHold}
      canEdit={canEdit}
      extra={
        <>
          <Button type="button" variant="outline" size="lg" onClick={() => setRevising(true)}>Revise offer</Button>
          <Button type="button" variant="outline" size="lg" className="border-red-600 text-red-700 hover:bg-red-50" onClick={onDeclined}>
            Offer declined
          </Button>
        </>
      }
    >
      <OfferSummary candidate={candidate} />
      <div className="flex flex-wrap gap-2">
        <OfferLetterLinks candidate={candidate} />
      </div>
    </StepPanel>
  );
}

// ---------------------------------------------------------------- 6 Joining
export function JoiningStep({ candidate, onHold, canEdit, onDone }) {
  const [list, setList] = useState(candidate.onboarding_checklist || []);
  const [form, setForm] = useState({
    department: null,
    designation: null,
    role: null,
    branches: [],
    joining_date: (candidate.joining_date || "").slice(0, 10),
  });
  const [revising, setRevising] = useState(false);
  const { busy, save } = useSave(onDone);
  const put = (patch) => setForm((v) => ({ ...v, ...patch }));
  const left = list.filter((item) => !item.done).length;
  const missing = useMemo(() => {
    if (left) return `${left} ${left === 1 ? "item" : "items"} left to tick`;
    if (!form.department) return "Choose the department";
    if (!form.designation) return "Choose the designation";
    if (!form.branches.length) return "Choose the branch";
    return form.joining_date ? "" : "Choose the joining date";
  }, [left, form]);

  const tick = async (item, done) => {
    const before = list;
    setList(list.map((x) => (x.key === item.key ? { ...x, done } : x)));
    try {
      await hrmsService.patchCandidateOnboardingChecklist(candidate.id, { key: item.key, done });
    } catch (err) {
      setList(before);
      toastErrorFromApi(err, "Checklist was not saved");
    }
  };

  if (revising) {
    return (
      <SendOfferStep
        candidate={candidate}
        revise
        onHold={onHold}
        canEdit={canEdit}
        onCancel={() => setRevising(false)}
        onDone={onDone}
      />
    );
  }

  return (
    <StepPanel
      title="Complete the joining checklist"
      help="When every item is ticked, the employee and login can be created."
      button="Create employee"
      busy={busy === "next"}
      onNext={() =>
        save(
          "next",
          () =>
            hrmsService.onboardCandidate(candidate.id, {
              department_id: Number(form.department.id),
              designation_id: Number(form.designation.id),
              joining_date: form.joining_date,
              branch_ids: form.branches.map((b) => Number(b.id)),
              ...(form.role ? { role_id: Number(form.role.id) } : {}),
            }),
          "Employee created",
          { failed: "Employee was not created" }
        )
      }
      missing={missing}
      onHold={onHold}
      canEdit={canEdit}
      extra={
        <Button type="button" variant="outline" size="lg" onClick={() => setRevising(true)}>Revise offer</Button>
      }
    >
      <OfferSummary candidate={candidate} />
      <div className="space-y-2">
        {list.map((item) => (
          <Checkbox key={item.key} name={`check_${item.key}`} label={item.label} checked={item.done} onCheckedChange={(on) => tick(item, on)} />
        ))}
      </div>
      {left ? null : (
        <FormGrid cols={2}>
          <FormField>
            <AutocompleteField
              label="Department"
              name="department_id"
              required
              placeholder="Type to search…"
              asyncLoadOptions={(q) => hrmsService.searchHrmsDepartments(q)}
              getOptionLabel={(o) => o?.label ?? o?.title ?? ""}
              value={form.department}
              onChange={(_e, opt) => put({ department: opt || null, designation: null })}
            />
          </FormField>
          <FormField>
            <AutocompleteField
              key={form.department?.id || "none"}
              label="Designation"
              name="designation_id"
              required
              disabled={!form.department}
              placeholder={form.department ? "Type to search…" : "Choose the department first"}
              asyncLoadOptions={(q) => hrmsService.searchHrmsDesignations(q, { department_id: form.department?.id })}
              getOptionLabel={(o) => o?.label ?? o?.title ?? ""}
              value={form.designation}
              onChange={(_e, opt) => put({ designation: opt || null })}
            />
          </FormField>
          <FormField>
            <AutocompleteField
              label="Branch"
              name="branch_ids"
              multiple
              required
              placeholder="Type to search…"
              asyncLoadOptions={(q) => getReferenceOptionsSearch("company_branch.model", { q, limit: 20, ignore_selected_branch: 1 })}
              getOptionLabel={(o) => o?.label ?? o?.name ?? o?.branch_name ?? ""}
              value={form.branches}
              onChange={(_e, opts) => put({ branches: Array.isArray(opts) ? opts : [] })}
            />
          </FormField>
          <FormField>
            <AutocompleteField
              label="Login role (optional)"
              name="role_id"
              placeholder="Type to search…"
              asyncLoadOptions={(q) => hrmsService.searchHrmsRoles(q)}
              getOptionLabel={(o) => o?.label ?? o?.name ?? ""}
              value={form.role}
              onChange={(_e, opt) => put({ role: opt || null })}
            />
          </FormField>
          <FormField>
            <DateField label="Joining date" name="joining_date" value={form.joining_date} onChange={(e) => put({ joining_date: e.target.value })} required />
          </FormField>
        </FormGrid>
      )}
    </StepPanel>
  );
}

// ---------------------------------------------------------------- closed records
export function ClosedPanel({ candidate, name, canReopen, onReopen }) {
  const rejected = Number(candidate.stage) === 0;
  return (
    <FormSection variant="card" title={rejected ? "Candidate rejected" : `${name} has joined`}>
      <p className="text-sm">
        {rejected
          ? `Reason: ${candidate.rejected_reason || "not recorded"}`
          : "The employee and login are created. The candidate record is read-only."}
      </p>
      {rejected ? (
        <p className="mt-1 text-sm text-muted-foreground">The record is read-only. Only a SuperAdmin can reopen it, with a reason.</p>
      ) : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {rejected && canReopen ? (
          <Button type="button" onClick={onReopen}>Reopen candidate</Button>
        ) : null}
        {!rejected && candidate.employee_id ? (
          <Link className={buttonVariants({})} href={`/hrms/employees/${candidate.employee_id}`}>Open employee</Link>
        ) : null}
      </div>
    </FormSection>
  );
}
