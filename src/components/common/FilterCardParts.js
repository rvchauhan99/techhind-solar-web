"use client";

import { Button } from "@/components/ui/button";
import { IconFilter, IconRefresh, IconX } from "@tabler/icons-react";

/** Active-filter chips, rendered inline in a filter card's header row (scrolls horizontally). */
export function FilterChips({ chips = [], onRemove, spacer = true }) {
  if (!chips.length) return spacer ? <div className="hidden flex-1 sm:block" /> : null;
  return (
    <div className="flex min-w-0 [scrollbar-width:none] flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
      {chips.map(({ key, label, value, text }) => (
        <button
          key={key}
          type="button"
          onClick={() => onRemove?.(key)}
          title={`Remove ${label} filter`}
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-primary/20 bg-primary/8 px-2 py-0.5 text-[10px] font-medium text-primary/80 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600"
        >
          {label}: <span className="font-semibold">{value ?? text}</span>
          <IconX size={9} />
        </button>
      ))}
    </div>
  );
}

/** Icon-only reset shown in the filter card header while filters are active. */
export function FilterResetIcon({ show, onReset, label = "Reset filters" }) {
  if (!show) return null;
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      onClick={onReset}
      title={label}
      aria-label={label}
      className="size-8 shrink-0 text-slate-500 hover:text-red-600"
    >
      <IconRefresh size={15} />
    </Button>
  );
}

/** Reset / Apply footer inside an expanded Advanced Filters drawer. */
export function FilterDrawerFooter({ onReset, onApply, resetLabel = "Reset", applyLabel = "Apply", applyDisabled, children }) {
  return (
    <div className="mt-2 flex flex-wrap items-center justify-end gap-1.5">
      {children}
      {onReset ? (
        <Button type="button" size="sm" variant="ghost" onClick={onReset} className="h-7 gap-1 px-2 text-xs">
          <IconRefresh size={11} /> {resetLabel}
        </Button>
      ) : null}
      <Button type="button" size="sm" onClick={onApply} disabled={applyDisabled} className="h-7 gap-1 px-2 text-xs">
        <IconFilter size={11} /> {applyLabel}
      </Button>
    </div>
  );
}
