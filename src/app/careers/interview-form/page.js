"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { IconAlertCircle, IconCircleCheck, IconLinkOff } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import {
  getPublicInterviewForm,
  submitPublicInterviewForm,
  uploadPublicInterviewResume,
} from "@/services/publicHrmsService";
import { STEPS, draft, firstOpenStep, fromCandidate, resumeProblem, stepErrors, toPayload, visibleFields } from "./interviewForm";
import { Question, Review, StepList } from "./FormParts";

const OFFLINE = "Could not reach the server. Check your internet connection and try again.";
/** A refusal (4xx) says what to correct. Anything else is not the candidate's fault. */
const messageOf = (err) => (err?.status >= 400 && err.status < 500 && err.message ? err.message : OFFLINE);

function Notice({ icon: Icon, tone = "text-primary", title, children }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8" role="status">
        <Icon className={`mx-auto mb-3 size-12 ${tone}`} aria-hidden />
        <h1 className="text-xl font-semibold text-brand-dark">{title}</h1>
        <div className="mt-2 space-y-4 text-sm text-slate-600">{children}</div>
      </div>
    </main>
  );
}

function Loading() {
  return (
    <main className="mx-auto max-w-5xl p-4 lg:py-10" aria-busy="true" aria-label="Loading the form">
      <div className="h-6 w-48 animate-pulse rounded bg-slate-200" />
      <div className="mt-6 grid gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 sm:p-6">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-md bg-slate-100" />
        ))}
      </div>
    </main>
  );
}

function InterviewForm() {
  const search = useSearchParams();
  const token = search.get("token") || "";
  const [status, setStatus] = useState("loading"); // loading | ready | done | invalid | failed
  const [job, setJob] = useState({});
  const [form, setForm] = useState({});
  const [savedResume, setSavedResume] = useState(false);
  const [resumeFile, setResumeFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const uploaded = useRef(null); // the file the server already has, so a second try does not send it again
  const heading = useRef(null);
  const top = useRef(null);

  const load = useCallback(async () => {
    if (!token) {
      setStatus("invalid");
      return;
    }
    setStatus("loading");
    try {
      const res = await getPublicInterviewForm(token);
      const row = res?.result || res?.data || {};
      setJob({ position: row.position_title || "", description: row.job_description || "", company: row.company_name || "" });
      setSavedResume(Boolean(row.resume_url));
      setForm({ ...fromCandidate(row), ...draft.read(token) });
      setStatus(row.is_form_filled ? "done" : "ready");
    } catch (err) {
      setStatus(err?.status === 404 ? "invalid" : "failed");
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (status === "ready") draft.save(token, form);
  }, [status, token, form]);

  // The step is in the address, so the Back button of the phone goes one step back and not out of the form.
  const state = { hasResume: Boolean(resumeFile || savedResume) };
  const reachable = status === "ready" ? firstOpenStep(form, state) : 0;
  const current = Math.min(Math.max((Number(search.get("step")) || 1) - 1, 0), reachable);
  const step = STEPS[current];
  const isReview = current === STEPS.length - 1;

  const shownStep = useRef(null);
  useEffect(() => {
    if (status !== "ready") return;
    if (shownStep.current !== null && shownStep.current !== current) {
      top.current?.scrollIntoView({ block: "start" });
      heading.current?.focus({ preventScroll: true });
    }
    shownStep.current = current;
  }, [status, current]);

  const openStep = (index) => {
    const query = new URLSearchParams(search.toString());
    query.set("step", String(index + 1));
    window.history.pushState(null, "", `?${query}`);
  };

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const pickResume = (file) => {
    const problem = resumeProblem(file);
    if (!problem) setResumeFile(file);
    setErrors((e) => ({ ...e, resume: problem || undefined }));
  };

  const next = () => {
    const found = stepErrors(step, form, state);
    setErrors(found);
    const first = visibleFields(step, form).find(([key]) => found[key])?.[0];
    if (!first) {
      openStep(current + 1);
      return;
    }
    const el = document.getElementById(first);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  const submit = async () => {
    setSubmitting(true);
    setSubmitError("");
    try {
      if (resumeFile && uploaded.current !== resumeFile) {
        await uploadPublicInterviewResume(token, resumeFile);
        uploaded.current = resumeFile;
      }
      // The upload has already saved the resume. Its link expires, so it must not be sent back as the resume.
      await submitPublicInterviewForm(token, toPayload(form));
      draft.clear(token);
      setStatus("done");
    } catch (err) {
      const message = messageOf(err);
      const field = /this (email|mobile) already exists/i.exec(message)?.[1]?.toLowerCase();
      if (field) {
        setErrors({ [field]: `This ${field === "email" ? "email" : "mobile number"} is already used in another application` });
        openStep(0);
      } else {
        setSubmitError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (status === "loading") return <Loading />;
  if (status === "invalid") {
    return (
      <Notice icon={IconLinkOff} tone="text-slate-400" title="This link does not work">
        <p>Open the full link from your email or WhatsApp message. If it still does not open, ask the HR team for a new one.</p>
      </Notice>
    );
  }
  if (status === "failed") {
    return (
      <Notice icon={IconAlertCircle} tone="text-destructive" title="The form did not load">
        <p>{OFFLINE}</p>
        <Button type="button" className="h-11 w-full" onClick={load}>Try again</Button>
      </Notice>
    );
  }
  if (status === "done") {
    return (
      <Notice icon={IconCircleCheck} title="Thank you, your form is submitted">
        <p>
          We have received your details{job.position ? <> for <strong className="text-slate-800">{job.position}</strong></> : null}. The HR team will contact you.
        </p>
      </Notice>
    );
  }

  const description = job.description ? (
    <details className="group text-sm">
      <summary className="cursor-pointer py-1 font-medium text-primary">About this position</summary>
      <p className="mt-1 max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-slate-600">{job.description}</p>
    </details>
  ) : null;

  return (
    <div className="mx-auto max-w-5xl lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-8 lg:px-6 lg:py-10">
      <header className="px-4 pb-3 pt-5 lg:sticky lg:top-10 lg:p-0">
        {job.company ? <p className="break-words text-sm font-medium text-slate-600">{job.company}</p> : null}
        <h1 className="break-words text-2xl font-semibold text-brand-dark">{job.position || "Interview form"}</h1>
        {job.position ? <p className="mt-0.5 text-sm text-slate-600">Interview form</p> : null}
        {description ? <div className="mt-2">{description}</div> : null}
        <nav className="mt-6 hidden lg:block" aria-label="Form steps">
          <StepList current={current} reachable={reachable} onOpen={openStep} />
        </nav>
      </header>

      <main ref={top} className="min-w-0 lg:scroll-mt-10">
        <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="truncate font-semibold text-brand-dark">{step.title}</span>
            <span className="shrink-0 text-slate-600">Step {current + 1} of {STEPS.length}</span>
          </div>
          <div className="mt-2 flex gap-1" aria-hidden>
            {STEPS.map((s, i) => (
              <span key={s.key} className={`h-1.5 flex-1 rounded-full ${i <= current ? "bg-primary" : "bg-slate-200"}`} />
            ))}
          </div>
        </div>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (submitting) return;
            if (isReview) submit();
            else next();
          }}
          className="bg-white lg:rounded-xl lg:border lg:border-slate-200 lg:shadow-sm"
        >
          <div className="p-4 sm:p-6">
            <h2 ref={heading} tabIndex={-1} className="sr-only text-lg font-semibold text-brand-dark outline-none lg:not-sr-only">{step.title}</h2>
            <p className="mb-5 mt-0.5 text-sm text-slate-600">{step.help}</p>
            {isReview ? (
              <Review form={form} resumeName={resumeFile?.name || (savedResume ? "Already with us" : "")} onEdit={openStep} />
            ) : (
              <div className="grid gap-x-5 gap-y-5 sm:grid-cols-2">
                {visibleFields(step, form).map((field) => (
                  <Question
                    key={field[0]}
                    field={field}
                    form={form}
                    error={errors[field[0]]}
                    setField={setField}
                    resume={{ file: resumeFile, saved: savedResume, onFile: pickResume }}
                  />
                ))}
              </div>
            )}
            {isReview && submitError ? (
              <p role="alert" className="mt-5 flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                <IconAlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {submitError}
              </p>
            ) : null}
          </div>
          <div className="sticky bottom-0 flex gap-3 border-t border-slate-200 bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 lg:static lg:justify-between lg:rounded-b-xl">
            {current > 0 ? (
              <Button type="button" variant="outline" className="h-12 flex-1 text-base lg:h-11 lg:flex-none lg:px-6 lg:text-sm" disabled={submitting} onClick={() => openStep(current - 1)}>
                Back
              </Button>
            ) : null}
            <Button type="submit" className="h-12 flex-[2] text-base lg:ml-auto lg:h-11 lg:flex-none lg:px-8 lg:text-sm" loading={submitting}>
              {isReview ? (submitting ? "Submitting" : "Submit form") : "Continue"}
            </Button>
          </div>
        </form>
      </main>
    </div>
  );
}

export default function InterviewFormPage() {
  return (
    <Suspense fallback={<Loading />}>
      <InterviewForm />
    </Suspense>
  );
}
