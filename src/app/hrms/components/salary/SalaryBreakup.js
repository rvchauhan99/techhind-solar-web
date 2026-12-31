"use client";

import { IconArrowBackUp } from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import { EARNINGS, EMPLOYER_CONTRIBUTION, DEDUCTIONS, num, rupees, salaryTotals } from "./salaryFields";

const GROUPS = [
  { title: "A · Earnings", rows: EARNINGS, total: "Gross salary (A)", key: "gross" },
  { title: "B · Employer contribution", rows: EMPLOYER_CONTRIBUTION, total: "Total (B)", key: "employer" },
  { title: "C · Employee deductions", rows: DEDUCTIONS, total: "Total (C)", key: "deductions" },
];

function AmountInput({ field, label, value, typed, onChange }) {
  return (
    <div className="flex items-center justify-end gap-1">
      {typed ? (
        <>
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:text-amber-200">
            Manual
          </span>
          <button
            type="button"
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            title="Reset to auto"
            aria-label={`Reset ${label} to auto`}
            onClick={() => onChange(field, undefined)}
          >
            <IconArrowBackUp className="size-3.5" />
          </button>
        </>
      ) : null}
      <input
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        name={field}
        aria-label={`${label} per month`}
        className={cn(
          "h-7 w-24 rounded border sm:w-28 border-input bg-background px-2 text-right text-sm tabular-nums",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          typed && "border-amber-500/60"
        )}
        value={value}
        onChange={(e) => onChange(field, e.target.value)}
        onBlur={(e) => e.target.value === "" && onChange(field, undefined)}
        onWheel={(e) => e.currentTarget.blur()}
      />
    </div>
  );
}

/**
 * Salary breakup: earnings, employer contribution, deductions, CTC and take-home.
 *
 * @param {object} amounts  saved annexure or calculated amounts (monthly columns + totals)
 * @param {object} [manual] { field: typed value }; those rows are marked "Manual"
 * @param {(field: string, value: string|undefined) => void} [onChange] makes the month column
 *   editable; undefined = back to the calculated amount
 * @param {object} [hints] { field: how it is worked out } (see ruleHints)
 */
export default function SalaryBreakup({ amounts, manual = {}, onChange, hints = {}, busy = false, className }) {
  const totals = salaryTotals(amounts);
  const money = (v) => (amounts ? rupees(v) : "—");
  return (
    <div
      className={cn("overflow-x-auto rounded-md border border-border", busy && "opacity-60", className)}
      aria-busy={busy}
      data-testid="salary-breakup"
    >
      <table className="w-full min-w-[300px] border-collapse text-sm [&_.text-right]:whitespace-nowrap">
        <thead className="bg-muted/50 text-xs">
          <tr>
            <th className="px-2 sm:px-3 py-2 text-left font-semibold">Component</th>
            <th className="px-2 sm:px-3 py-2 text-right font-semibold">Per month</th>
            <th className="px-2 sm:px-3 py-2 text-right font-semibold">Per year</th>
          </tr>
        </thead>
        {GROUPS.map((group) => (
          <tbody key={group.key} className="border-t border-border">
            <tr>
              <td colSpan={3} className="px-2 sm:px-3 pt-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                {group.title}
              </td>
            </tr>
            {group.rows.map(({ field, label, optional }) => {
              const typed = manual[field] !== undefined;
              if (optional && !onChange && !num(amounts?.[field])) return null;
              const value = typed ? manual[field] : amounts?.[field] == null ? "" : num(amounts[field]);
              return (
                <tr key={field}>
                  <td className="px-2 sm:px-3 py-1">
                    {label}
                    {hints[field] && !typed ? (
                      <span className="block text-[11px] leading-tight text-muted-foreground">{hints[field]}</span>
                    ) : null}
                  </td>
                  <td className="px-2 sm:px-3 py-1 text-right tabular-nums">
                    {onChange ? (
                      <AmountInput field={field} label={label} value={value} typed={typed} onChange={onChange} />
                    ) : (
                      <>
                        {typed ? <span className="mr-2 text-[10px] text-muted-foreground">manual</span> : null}
                        {money(value)}
                      </>
                    )}
                  </td>
                  <td className="px-2 sm:px-3 py-1 text-right tabular-nums text-muted-foreground">{money(num(value) * 12)}</td>
                </tr>
              );
            })}
            <tr className="font-semibold">
              <td className="px-2 sm:px-3 pb-2 pt-1">{group.total}</td>
              <td className="px-2 sm:px-3 pb-2 pt-1 text-right tabular-nums">{money(totals[group.key])}</td>
              <td className="px-2 sm:px-3 pb-2 pt-1 text-right tabular-nums">{money(totals[group.key] * 12)}</td>
            </tr>
          </tbody>
        ))}
        <tbody className="border-t border-border bg-muted/30 font-semibold">
          <tr>
            <td className="px-2 sm:px-3 py-2">CTC (A + B)</td>
            <td className="px-2 sm:px-3 py-2 text-right tabular-nums">{money(totals.ctc)}</td>
            <td className="px-2 sm:px-3 py-2 text-right tabular-nums">{money(totals.ctc * 12)}</td>
          </tr>
          <tr className="text-[#00823b]">
            <td className="px-2 sm:px-3 py-2">Take-home (A − C)</td>
            <td className="px-2 sm:px-3 py-2 text-right tabular-nums" data-testid="take-home">{money(totals.net)}</td>
            <td className="px-2 sm:px-3 py-2 text-right tabular-nums">{money(totals.net * 12)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
