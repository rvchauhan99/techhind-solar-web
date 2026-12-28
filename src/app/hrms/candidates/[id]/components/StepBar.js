"use client";

import { IconCheck, IconLock, IconX } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

const LOOKS = {
  done: { box: "border-[#00823b]/30 bg-[#00823b]/10 text-[#00823b]", note: "Done", Icon: IconCheck },
  current: { box: "border-[#1b365d] bg-[#1b365d] text-white", note: "Now", Icon: null },
  rejected: { box: "border-red-600 bg-red-600 text-white", note: "Rejected here", Icon: IconX },
  locked: { box: "border-border bg-card text-muted-foreground", note: "Locked", Icon: IconLock },
};

/** The six steps. Done steps open read-only; a locked step says what has to be completed first. */
export default function StepBar({ steps, round2Skipped, selected, onHold, onPick, notice }) {
  return (
    <div>
      <nav aria-label="Hiring steps" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {steps.map((step, i) => {
          const look = LOOKS[step.state];
          return (
            <button
              key={step.key}
              type="button"
              onClick={() => onPick(step)}
              aria-current={step.state === "current" ? "step" : undefined}
              className={cn(
                "flex items-center gap-2 rounded-lg border px-3 py-2 text-left shadow-sm transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                look.box,
                selected === step.key && step.state === "done" && "ring-2 ring-[#00823b]"
              )}
            >
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full border border-current text-xs font-semibold">
                {look.Icon ? <look.Icon className="size-3.5" aria-hidden /> : i + 1}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{step.label}</span>
                <span className="block text-xs">
                  {step.state === "current" && onHold
                    ? "On hold"
                    : step.key === "interview" && step.state === "done" && round2Skipped
                      ? "Done · Round 2 skipped"
                      : look.note}
                </span>
              </span>
            </button>
          );
        })}
      </nav>
      <p role="status" className={cn("text-sm font-medium text-[#a33d00]", notice && "mt-2")}>
        {notice}
      </p>
    </div>
  );
}
