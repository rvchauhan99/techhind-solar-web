import { cn } from "@/lib/utils";

const TONES = {
  info: "border-border bg-muted/40 text-foreground",
  warning: "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-100",
  error: "border-destructive/40 bg-destructive/10 text-destructive",
};

/** One short message about the salary, with optional buttons. */
export default function SalaryNotice({ tone = "info", children, actions = null }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex flex-wrap items-center gap-2 rounded-md border px-3 py-2 text-xs", TONES[tone])}
    >
      <div className="min-w-0 flex-1 basis-60">{children}</div>
      {actions}
    </div>
  );
}
