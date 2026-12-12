"use client";

import * as React from "react";
import { DayPicker, useDayPicker } from "react-day-picker";
import { IconChevronDown, IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import { cn } from "@/lib/utils";

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_LONG = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

/** Default selectable years when the caller gives no limit (covers dates of birth). */
const DEFAULT_FROM_YEAR = 1900;
const DEFAULT_YEARS_AHEAD = 10;

function firstOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function clampMonth(date, startMonth, endMonth) {
  const m = firstOfMonth(date);
  if (startMonth && m < startMonth) return startMonth;
  if (endMonth && m > endMonth) return endMonth;
  return m;
}

/** Shared between Calendar and its caption; caption remounts on every month change, so state lives here. */
const CalendarViewContext = React.createContext(null);

const navButtonClass =
  "inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

function YearGrid({ startMonth, endMonth, displayYear, selectedYear, onPick }) {
  const containerRef = React.useRef(null);
  const activeRef = React.useRef(null);
  const startYear = startMonth.getFullYear();
  const endYear = endMonth.getFullYear();
  const currentYear = new Date().getFullYear();

  const years = React.useMemo(() => {
    const list = [];
    for (let y = startYear; y <= endYear; y += 1) list.push(y);
    return list;
  }, [startYear, endYear]);

  React.useLayoutEffect(() => {
    const container = containerRef.current;
    const el = activeRef.current;
    if (!container || !el) return;
    container.scrollTop = el.offsetTop - container.clientHeight / 2 + el.clientHeight / 2;
  }, []);

  return (
    <div ref={containerRef} className="h-full overflow-y-auto overscroll-contain pr-0.5">
      <div className="grid grid-cols-4 gap-1 p-1">
        {years.map((year) => {
          const isDisplay = year === displayYear;
          const isSelected = year === selectedYear;
          return (
            <button
              key={year}
              ref={isDisplay ? activeRef : undefined}
              type="button"
              onClick={() => onPick(year)}
              className={cn(
                "h-8 rounded-md text-xs tabular-nums hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
                year === currentYear && "font-semibold text-primary",
                isDisplay && "ring-1 ring-primary/50",
                isSelected && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
              )}
            >
              {year}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MonthGrid({ startMonth, endMonth, displayYear, displayMonthIndex, selectedDate, onPick }) {
  const now = new Date();
  return (
    <div className="grid h-full grid-cols-3 content-start gap-1.5 pt-1">
      {MONTH_SHORT.map((label, index) => {
        const candidate = new Date(displayYear, index, 1);
        const disabled = candidate < startMonth || candidate > endMonth;
        const isSelected =
          selectedDate &&
          selectedDate.getFullYear() === displayYear &&
          selectedDate.getMonth() === index;
        const isCurrent = now.getFullYear() === displayYear && now.getMonth() === index;
        return (
          <button
            key={label}
            type="button"
            disabled={disabled}
            onClick={() => onPick(index)}
            className={cn(
              "h-10 rounded-md text-xs hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30",
              isCurrent && "font-semibold text-primary",
              index === displayMonthIndex && "ring-1 ring-primary/50",
              isSelected && "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground"
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

function CalendarCaption({ calendarMonth }) {
  const ctx = React.useContext(CalendarViewContext);
  const { goToMonth, previousMonth, nextMonth, selected } = useDayPicker();
  const { view, setView, startMonth, endMonth } = ctx;

  const displayMonth = calendarMonth.date;
  const displayYear = displayMonth.getFullYear();
  const displayMonthIndex = displayMonth.getMonth();
  const selectedDate = selected instanceof Date ? selected : undefined;

  const go = (date) => goToMonth(clampMonth(date, startMonth, endMonth));

  const headerLabel =
    view === "years"
      ? `${startMonth.getFullYear()} – ${endMonth.getFullYear()}`
      : view === "months"
        ? String(displayYear)
        : `${MONTH_LONG[displayMonthIndex]} ${displayYear}`;

  const onHeaderClick = () => {
    if (view === "days") setView("years");
    else if (view === "months") setView("years");
    else setView("days");
  };

  const canPrevYear = new Date(displayYear - 1, 11, 1) >= startMonth;
  const canNextYear = new Date(displayYear + 1, 0, 1) <= endMonth;

  return (
    <>
      <div className="flex w-full items-center justify-between gap-1 px-0.5 pb-1">
        <button
          type="button"
          onClick={onHeaderClick}
          aria-label={view === "years" ? "Back to days" : "Choose year"}
          className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          {headerLabel}
          <IconChevronDown
            size={14}
            className={cn("text-muted-foreground transition-transform", view !== "days" && "rotate-180")}
          />
        </button>
        {view !== "years" && (
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              aria-label={view === "months" ? "Previous year" : "Previous month"}
              className={navButtonClass}
              disabled={view === "months" ? !canPrevYear : !previousMonth}
              onClick={() =>
                view === "months"
                  ? go(new Date(displayYear - 1, displayMonthIndex, 1))
                  : previousMonth && go(previousMonth)
              }
            >
              <IconChevronLeft size={16} />
            </button>
            <button
              type="button"
              aria-label={view === "months" ? "Next year" : "Next month"}
              className={navButtonClass}
              disabled={view === "months" ? !canNextYear : !nextMonth}
              onClick={() =>
                view === "months"
                  ? go(new Date(displayYear + 1, displayMonthIndex, 1))
                  : nextMonth && go(nextMonth)
              }
            >
              <IconChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      {view !== "days" && (
        <div className="absolute inset-x-0 bottom-0 top-8 z-10 bg-background">
          {view === "years" ? (
            <YearGrid
              startMonth={startMonth}
              endMonth={endMonth}
              displayYear={displayYear}
              selectedYear={selectedDate?.getFullYear()}
              onPick={(year) => {
                go(new Date(year, displayMonthIndex, 1));
                setView("months");
              }}
            />
          ) : (
            <MonthGrid
              startMonth={startMonth}
              endMonth={endMonth}
              displayYear={displayYear}
              displayMonthIndex={displayMonthIndex}
              selectedDate={selectedDate}
              onPick={(monthIndex) => {
                go(new Date(displayYear, monthIndex, 1));
                setView("days");
              }}
            />
          )}
        </div>
      )}
    </>
  );
}

const captionComponents = { MonthCaption: CalendarCaption };

/**
 * Calendar for single-date selection. Used inside DateField popover.
 * Click the "Month Year" header to jump Year → Month → Day.
 *
 * Limits:
 * - fromDate / toDate: days before / after are disabled and navigation stops there.
 * - fromYear / toYear: selectable year range (default 1900 → current year + 10).
 */
function Calendar({
  className,
  classNames,
  showOutsideDays = true,
  fixedWeeks = true,
  fromDate,
  toDate,
  fromYear,
  toYear,
  startMonth: startMonthProp,
  endMonth: endMonthProp,
  disabled,
  ...props
}) {
  const [view, setView] = React.useState("days");

  const startMonth = React.useMemo(() => {
    if (startMonthProp) return firstOfMonth(startMonthProp);
    const yearStart = new Date(fromYear ?? DEFAULT_FROM_YEAR, 0, 1);
    if (fromDate) {
      const m = firstOfMonth(fromDate);
      return m > yearStart ? m : yearStart;
    }
    return yearStart;
  }, [startMonthProp, fromYear, fromDate]);

  const endMonth = React.useMemo(() => {
    if (endMonthProp) return firstOfMonth(endMonthProp);
    const yearEnd = new Date(toYear ?? new Date().getFullYear() + DEFAULT_YEARS_AHEAD, 11, 1);
    if (toDate) {
      const m = firstOfMonth(toDate);
      return m < yearEnd ? m : yearEnd;
    }
    return yearEnd;
  }, [endMonthProp, toYear, toDate]);

  const disabledMatchers = React.useMemo(() => {
    const list = [];
    if (Array.isArray(disabled)) list.push(...disabled);
    else if (disabled != null) list.push(disabled);
    if (fromDate) list.push({ before: fromDate });
    if (toDate) list.push({ after: toDate });
    return list.length ? list : undefined;
  }, [disabled, fromDate, toDate]);

  const ctxValue = React.useMemo(
    () => ({ view, setView, startMonth, endMonth }),
    [view, startMonth, endMonth]
  );

  return (
    <CalendarViewContext.Provider value={ctxValue}>
      <DayPicker
        showOutsideDays={showOutsideDays}
        fixedWeeks={fixedWeeks}
        startMonth={startMonth}
        endMonth={endMonth}
        disabled={disabledMatchers}
        className={cn("rounded-md border border-border bg-background p-2", className)}
        classNames={{
          months: "flex flex-col sm:flex-row gap-2",
          month: "relative flex flex-col",
          month_caption: "flex",
          caption_label: "hidden",
          nav: "hidden",
          month_grid: "w-full border-collapse",
          weekdays: "flex",
          weekday: "w-8 text-[0.7rem] font-normal text-muted-foreground",
          week: "mt-0.5 flex w-full",
          day: "relative p-0 text-center text-xs",
          day_button:
            "h-8 w-8 rounded-md p-0 font-normal tabular-nums hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:hover:bg-transparent",
          selected:
            "[&>button]:bg-primary [&>button]:text-primary-foreground [&>button]:font-medium [&>button:hover]:bg-primary [&>button:hover]:text-primary-foreground",
          today: "[&>button]:font-semibold [&>button]:ring-1 [&>button]:ring-primary/40",
          outside: "text-muted-foreground opacity-50",
          disabled: "text-muted-foreground opacity-30",
          ...classNames,
        }}
        components={captionComponents}
        {...props}
      />
    </CalendarViewContext.Provider>
  );
}

Calendar.displayName = "Calendar";

export { Calendar };
