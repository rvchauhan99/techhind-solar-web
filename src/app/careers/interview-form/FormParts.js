"use client";

import { useRef } from "react";
import { IconCheck, IconFileText, IconUpload } from "@tabler/icons-react";
import Input from "@/components/common/Input";
import Select, { MenuItem } from "@/components/common/Select";
import Textarea from "@/components/common/Textarea";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { MONTHS, RESUME_ACCEPT, STEPS, choicesFor, labelOf, rupees, showValue, visibleFields } from "./interviewForm";

// 16px text below the desktop width: iPhones zoom the page when a smaller field is tapped.
const CONTROL = "h-12 text-base lg:h-11 lg:text-sm";
const SELECT = `${CONTROL} data-[size=default]:h-12 lg:data-[size=default]:h-11`;

function ErrorText({ id, children }) {
  return children ? <p id={id} className="mt-1.5 text-xs text-destructive">{children}</p> : null;
}

function Required({ on }) {
  return on ? <span className="ml-0.5 text-destructive">*</span> : <span className="ml-1 font-normal text-slate-500">(optional)</span>;
}

/** One tap answers: every choice is visible, no dropdown to open. */
function Choices({ name, label, value, onChange, required, error }) {
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="mb-1.5 text-sm font-medium leading-none text-slate-700">
        {label}
        <Required on={required} />
      </legend>
      <div className="flex flex-wrap gap-2">
        {choicesFor(name, value).map(([option, text], i) => (
          <label key={option} className="relative min-w-20 flex-1 sm:flex-none">
            <input
              type="radio"
              id={i === 0 ? name : `${name}-${i}`}
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              aria-invalid={Boolean(error)}
              className="peer absolute inset-0 size-full cursor-pointer opacity-0"
            />
            <span
              className={cn(
                "flex h-12 items-center justify-center whitespace-nowrap rounded-md border bg-white px-4 text-sm text-slate-700 transition-colors lg:h-11",
                "peer-hover:border-primary/60 peer-focus-visible:ring-2 peer-focus-visible:ring-primary/40",
                "peer-checked:border-primary peer-checked:bg-primary/10 peer-checked:font-semibold peer-checked:text-primary",
                error ? "border-destructive" : "border-slate-300"
              )}
            >
              {text}
            </span>
          </label>
        ))}
      </div>
      <ErrorText id={`${name}-error`}>{error}</ErrorText>
    </fieldset>
  );
}

/** Day, month and year apart: for a date of birth this is quicker than going back many years in a calendar. */
function BirthDate({ name, label, value, onChange, required, error }) {
  const [year = "", month = "", day = ""] = value.split("-");
  const set = (part) => {
    const next = { year, month, day, ...part };
    onChange(next.year || next.month || next.day ? `${next.year}-${next.month}-${next.day}` : "");
  };
  const number = (id, text, part, max, autoComplete) => (
    <Input
      name={id}
      aria-label={text}
      placeholder={text}
      value={part === "day" ? day : year}
      onChange={(e) => set({ [part]: e.target.value.replace(/\D/g, "").slice(0, max) })}
      inputMode="numeric"
      autoComplete={autoComplete}
      className={CONTROL}
      error={Boolean(error)}
      aria-invalid={Boolean(error)}
    />
  );
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="mb-1.5 text-sm font-medium leading-none text-slate-700">
        {label}
        <Required on={required} />
      </legend>
      <div className="grid grid-cols-[4.5rem_minmax(0,1fr)_5.5rem] gap-2">
        {number(name, "Day", "day", 2, "bday-day")}
        <Select name={`${name}-month`} value={month} onChange={(e) => set({ month: e.target.value })} className={SELECT} placeholder="Month" clearable={false} error={Boolean(error)}>
          {MONTHS.map(([v, text]) => (
            <MenuItem key={v} value={v}>{text}</MenuItem>
          ))}
        </Select>
        {number(`${name}-year`, "Year", "year", 4, "bday-year")}
      </div>
      <ErrorText id={`${name}-error`}>{error}</ErrorText>
    </fieldset>
  );
}

function ResumePicker({ file, onFile, saved, error }) {
  const ref = useRef(null);
  const has = Boolean(file || saved);
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium leading-none text-slate-700">
        Resume
        <Required on />
      </p>
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files?.[0]) onFile(e.dataTransfer.files[0]);
        }}
        className={cn(
          "flex flex-col gap-3 rounded-md border border-dashed p-4 sm:flex-row sm:items-center",
          error ? "border-destructive" : has ? "border-primary/50 bg-primary/5" : "border-slate-300 bg-slate-50"
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <IconFileText className={cn("size-7 shrink-0", has ? "text-primary" : "text-slate-400")} aria-hidden />
          <div className="min-w-0">
            <p className="break-words text-sm font-medium">
              {file ? file.name : saved ? "We already have your resume" : "Add your resume"}
            </p>
            <p className="text-xs text-slate-500">PDF, DOC or DOCX, up to 2 MB</p>
          </div>
        </div>
        <Button
          type="button"
          id="resume"
          variant="outline"
          className="h-11 w-full sm:w-auto"
          onClick={() => ref.current?.click()}
          startIcon={<IconUpload className="size-4" />}
          aria-describedby={error ? "resume-error" : undefined}
        >
          {has ? "Choose another file" : "Choose file"}
        </Button>
        <input
          ref={ref}
          type="file"
          accept={RESUME_ACCEPT}
          className="hidden"
          aria-label="Resume file"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            e.target.value = "";
            if (picked) onFile(picked);
          }}
        />
      </div>
      <ErrorText id="resume-error">{error}</ErrorText>
    </div>
  );
}

export function Question({ field: [name, rawLabel, o], form, error, setField, resume }) {
  const value = form[name] ?? "";
  const label = labelOf(rawLabel, form);
  const wide = o.wide || ["area", "resume"].includes(o.type);
  const shared = {
    name,
    label: <>{label}<Required on={o.required} /></>,
    value,
    required: false, // our own message is shown, not the browser's
    error: Boolean(error),
    helperText: error,
    "aria-invalid": Boolean(error),
    "aria-required": Boolean(o.required),
    onChange: (e) => setField(name, e.target.value),
  };

  let control;
  if (o.type === "resume") {
    control = <ResumePicker {...resume} error={error} />;
  } else if (o.type === "choice") {
    control = <Choices name={name} label={label} value={value} required={o.required} error={error} onChange={(v) => setField(name, v)} />;
  } else if (o.type === "select") {
    const { "aria-invalid": _invalid, "aria-required": _required, ...props } = shared;
    control = (
      <Select {...props} className={SELECT} placeholder="Select" clearable={false}>
        {choicesFor(name, value).map(([v, text]) => (
          <MenuItem key={v} value={v}>{text}</MenuItem>
        ))}
      </Select>
    );
  } else if (o.type === "date") {
    control = <BirthDate name={name} label={label} value={value} required={o.required} error={error} onChange={(v) => setField(name, v)} />;
  } else if (o.type === "area") {
    control = <Textarea {...shared} className="text-base lg:text-sm" rows={3} maxLength={o.max} autoComplete={o.autoComplete} />;
  } else {
    const digits = o.type === "money" || o.type === "digits";
    control = (
      <>
        <Input
          {...shared}
          type={o.type === "email" ? "email" : "text"}
          className={CONTROL}
          inputMode={o.type === "money" ? "numeric" : o.inputMode}
          autoComplete={o.autoComplete || "off"}
          placeholder={o.placeholder}
          // Digits are cut in onChange, so a pasted "+91 98765 43210" keeps its last 10 digits.
          maxLength={digits ? undefined : o.max}
          onChange={(e) => {
            const raw = e.target.value;
            if (!digits) return setField(name, raw);
            const only = raw.replace(/\D/g, "");
            return setField(name, name === "mobile" ? (only.length > 10 ? only.replace(/^(91|0)/, "") : only).slice(0, 10) : only.slice(0, o.max || 9));
          }}
        />
        {o.type === "money" && value && !error ? <p className="mt-1.5 text-xs text-slate-500">{rupees(value)}</p> : null}
      </>
    );
  }
  return <div className={cn("min-w-0", wide && "sm:col-span-2")}>{control}</div>;
}

/** Steps on the left on a computer. A finished step can be opened again. */
export function StepList({ current, reachable, onOpen }) {
  return (
    <ol className="space-y-1">
      {STEPS.map((step, i) => {
        const done = i < reachable && i !== current;
        return (
          <li key={step.key}>
            <button
              type="button"
              disabled={i > reachable || i === current}
              aria-current={i === current ? "step" : undefined}
              onClick={() => onOpen(i)}
              className={cn(
                "flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
                i === current ? "bg-primary/10 font-semibold text-primary" : i > reachable ? "text-slate-500" : "text-slate-700 hover:bg-slate-100"
              )}
            >
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs",
                  i === current ? "border-primary bg-primary text-white" : done ? "border-primary text-primary" : "border-slate-300"
                )}
              >
                {done ? <IconCheck className="size-3.5" aria-label="Completed" /> : i + 1}
              </span>
              {step.title}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function Review({ form, resumeName, onEdit }) {
  return (
    <div className="divide-y divide-slate-200">
      {STEPS.slice(0, -1).map((step, i) => (
        <section key={step.key} className="py-4 first:pt-0 last:pb-0">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-brand-dark">{step.title}</h3>
            <Button type="button" variant="ghost" className="h-10 text-primary" onClick={() => onEdit(i)} aria-label={`Edit ${step.title}`}>
              Edit
            </Button>
          </div>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {visibleFields(step, form).map(([key, label, o]) => {
              const text = key === "resume" ? resumeName : showValue(key, o.type, form[key]);
              if (!text) return null;
              return (
                <div key={key} className={cn("min-w-0", ["area", "resume", "email"].includes(o.type) && "col-span-2", o.type === "email" && "sm:col-span-1")}>
                  <dt className="text-xs text-slate-500">{labelOf(label, form)}</dt>
                  <dd className="whitespace-pre-wrap break-words text-sm text-slate-800">{text}</dd>
                </div>
              );
            })}
          </dl>
        </section>
      ))}
    </div>
  );
}
