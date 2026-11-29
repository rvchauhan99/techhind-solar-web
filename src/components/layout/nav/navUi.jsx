"use client";

/** Small shared pieces of the dual-rail navigation (look follows idea-A-dual-rail-context-panel.html). */
import { cn } from "@/lib/utils";

/** Area icon tile tinted with the area hue (light + dark). */
export function AreaTile({ hue = 215, size = "md", className, children }) {
  const dims = size === "sm" ? "h-[26px] w-[26px] rounded-[7px]" : size === "lg" ? "h-[38px] w-[38px] rounded-[11px]" : "h-[30px] w-[30px] rounded-[9px]";
  return (
    <span
      style={{ "--h": hue }}
      className={cn(
        "grid shrink-0 place-items-center bg-[hsl(var(--h)_80%_93%)] text-[hsl(var(--h)_60%_36%)] dark:bg-[hsl(var(--h)_40%_20%)] dark:text-[hsl(var(--h)_80%_72%)]",
        dims,
        className
      )}
    >
      {children}
    </span>
  );
}

/** Green "needs action" count pill. */
export function CountBadge({ n, className }) {
  if (!n) return null;
  return (
    <span className={cn("shrink-0 rounded-full bg-[#00823b] px-[7px] text-[10.5px] leading-4 font-bold text-white tabular-nums", className)}>
      {n > 999 ? "999+" : n}
    </span>
  );
}

export function Kbd({ children }) {
  return (
    <kbd className="border-border bg-muted text-muted-foreground rounded-[5px] border border-b-2 px-[5px] py-px font-mono text-[10.5px] font-semibold">
      {children}
    </kbd>
  );
}
