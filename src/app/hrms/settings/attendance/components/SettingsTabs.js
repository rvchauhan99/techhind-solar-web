"use client";

import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
import FormField from "@/components/common/FormField";
import Input from "@/components/common/Input";
import Select, { MenuItem } from "@/components/common/Select";
import Checkbox from "@/components/common/Checkbox";
import SalaryNotice from "@/app/hrms/components/salary/SalaryNotice";
import RulePanel, { RuleRows, RuleSteps } from "./RulePanel";
import { hours, lateFrom, onTimeUntil, rupees, showTime, weekOffDates } from "../attendanceRules";

const WEEK_DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function Hint({ children }) {
  return <p className="mt-1 text-xs text-muted-foreground">{children}</p>;
}

/** Input with a one-line explanation, replaced by the error when there is one. */
function Box({ s, name, label, hint, ...props }) {
  const error = s.errors[name]?.message;
  return (
    <FormField>
      <Input
        name={name}
        label={label}
        value={s.form[name]}
        onChange={(e) => s.set(name, e.target.value)}
        error={Boolean(error)}
        helperText={error}
        {...props}
      />
      {hint && !error ? <Hint>{hint}</Hint> : null}
    </FormField>
  );
}

const NumberBox = (props) => <Box type="number" min="0" {...props} />;

function Tick({ s, name, label, hint, ...props }) {
  return (
    <div>
      <Checkbox name={name} label={label} checked={Boolean(s.form[name])} onCheckedChange={(v) => s.set(name, v)} {...props} />
      {hint ? <p className="ml-6 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function LeaveTypePicker({ s, name, leaveTypes, isFixed = () => false, fixedNote }) {
  if (!leaveTypes.length) return <p className="text-sm text-muted-foreground">No leave types added yet.</p>;
  const selected = s.form[name].map(Number);
  return (
    <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
      {leaveTypes.map((type) => {
        const id = Number(type.id);
        const fixed = isFixed(type);
        return (
          <Checkbox
            key={id}
            name={`${name}_${id}`}
            label={`${type.title || type.name || `Leave type ${id}`}${fixed ? ` (${fixedNote})` : ""}`}
            checked={fixed || selected.includes(id)}
            disabled={fixed}
            onCheckedChange={(on) => s.set(name, on ? [...selected, id] : selected.filter((x) => x !== id))}
          />
        );
      })}
    </div>
  );
}

function TabLayout({ children, panel }) {
  return (
    <div className="grid items-start gap-2 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <fieldset className="min-w-0 space-y-2">{children}</fieldset>
      <div className="min-w-0">{panel}</div>
    </div>
  );
}

export function ShiftTab({ s }) {
  const { form } = s;
  return (
    <TabLayout
      panel={
        <RulePanel title="How a day is counted" description="With the values on this screen. Hours are without breaks.">
          <RuleRows
            rows={[
              ["Present", `Punch in by ${onTimeUntil(form)} and work ${hours(form.half_day_below_hours)} or more.`],
              ["Late", `Punch in at ${lateFrom(form)} or later.`],
              ["Half day", `Punch in after ${showTime(form.half_day_checkin_after)}, or work less than ${hours(form.half_day_below_hours)}.`],
              ["Absent", `Work less than ${hours(form.absent_below_hours)}, or no punch on a working day.`],
              ["Mis-punch", "Punch out is missing, or the system closed the day."],
            ]}
          />
        </RulePanel>
      }
    >
      <FormSection variant="card" title="Shift and late" description="When the day starts and from when an employee is late">
        <FormGrid cols={3}>
          <Box s={s} name="shift_start" type="time" label="Shift starts at" />
          <NumberBox s={s} name="grace_minutes" label="Grace time (minutes)" step="1" hint="Extra minutes allowed after the start" />
          <FormField>
            <span className="mb-1.5 block text-sm font-medium">Late from</span>
            <output
              aria-live="polite"
              data-testid="late-from"
              className="flex h-10 items-center rounded-md border border-[#00823b]/30 bg-[#00823b]/10 px-3 text-sm font-semibold text-[#00823b]"
            >
              {lateFrom(form)}
            </output>
            <Hint>Worked out from shift start + grace time</Hint>
          </FormField>
        </FormGrid>
      </FormSection>
      <FormSection variant="card" title="Half day and absent" description="By punch in time and by hours worked">
        <FormGrid cols={3}>
          <Box s={s} name="half_day_checkin_after" type="time" label="Half day if punch in is after" />
          <NumberBox s={s} name="half_day_below_hours" label="Half day if less than (hours)" />
          <NumberBox s={s} name="absent_below_hours" label="Absent if less than (hours)" />
        </FormGrid>
      </FormSection>
    </TabLayout>
  );
}

export function LateTab({ s }) {
  const { form } = s;
  const mode = form.late_penalty_mode;
  const rate = Number(form.late_penalty_rate) || 0;
  const cap = Number(form.late_penalty_cap) || 0;
  const minSalary = Number(form.late_penalty_min_salary) || 0;
  const threeDays = cap > 0 ? Math.min(cap, rate * 3) : rate * 3;
  return (
    <TabLayout
      panel={
        <RulePanel title="Example" description="With the values on this screen">
          {mode === "flat" ? (
            <RuleRows
              rows={[
                ["1 late day", rupees(cap > 0 ? Math.min(cap, rate) : rate)],
                ["3 late days", `${rupees(threeDays)}${cap > 0 && rate * 3 > cap ? " (maximum reached)" : ""}`],
                ["Applies to", minSalary > 0 ? `Monthly salary of ${rupees(minSalary)} or more` : "All employees"],
                ["Not for", "Employees with Rules exemption"],
              ]}
            />
          ) : (
            <p className="text-sm text-muted-foreground">Late days are shown in attendance, but nothing is deducted from the salary.</p>
          )}
        </RulePanel>
      }
    >
      <FormSection variant="card" title="Late penalty" description="Deducted from the salary of the month">
        <div className="space-y-2">
          {mode === "per_minute" ? (
            <SalaryNotice tone="warning">
              A penalty per late minute is not deducted in payroll. Select &quot;Fixed amount per late day&quot; to deduct a penalty.
            </SalaryNotice>
          ) : null}
          <FormGrid cols={2}>
            <FormField>
              <Select
                name="late_penalty_mode"
                label="Penalty"
                value={mode}
                clearable={false}
                onChange={(e) => s.set("late_penalty_mode", e.target.value)}
              >
                <MenuItem value="none">No penalty</MenuItem>
                <MenuItem value="flat">Fixed amount per late day</MenuItem>
                {mode === "per_minute" ? <MenuItem value="per_minute">Amount per late minute</MenuItem> : null}
              </Select>
            </FormField>
            {mode === "flat" ? (
              <>
                <NumberBox s={s} name="late_penalty_rate" label="Amount per late day (₹)" />
                <NumberBox s={s} name="late_penalty_cap" label="Maximum per month (₹)" hint="0 = no maximum" />
                <NumberBox s={s} name="late_penalty_min_salary" label="Only for a monthly salary from (₹)" hint="0 = all employees" />
              </>
            ) : null}
          </FormGrid>
        </div>
      </FormSection>
    </TabLayout>
  );
}

export function PayTab({ s, leaveTypes }) {
  const { form } = s;
  const names = leaveTypes
    .filter((t) => form.unpaid_leave_type_ids.map(Number).includes(Number(t.id)))
    .map((t) => t.title || t.name);
  const cut = Number(form.half_day_lwp_factor) || 0;
  return (
    <TabLayout
      panel={
        <RulePanel title="What is deducted" description="LWP = leave without pay">
          <RuleRows
            rows={[
              ["Absent", form.absent_is_lwp ? "1 day's salary" : "Nothing"],
              ["Half day", cut === 0 ? "Nothing" : cut === 1 ? "1 day's salary" : cut === 0.5 ? "Half a day's salary" : `${cut} of a day's salary`],
              ["Unpaid leave", names.length ? names.join(", ") : "No leave type selected"],
              ["Other leave", "Paid, unless HR marks the leave as unpaid"],
            ]}
          />
        </RulePanel>
      }
    >
      <FormSection variant="card" title="Absent and half day" description="How much salary is deducted">
        <FormGrid cols={2}>
          <NumberBox s={s} name="half_day_lwp_factor" label="Deduct for a half day (days)" step="0.01" max="1" hint="0.5 = half a day's salary" />
          <div className="md:pt-7">
            <Tick s={s} name="absent_is_lwp" label="Deduct salary for an absent day" />
          </div>
        </FormGrid>
      </FormSection>
      <FormSection variant="card" title="Unpaid leave types" description="Salary is deducted for the leave types you tick">
        <LeaveTypePicker s={s} name="unpaid_leave_type_ids" leaveTypes={leaveTypes} />
      </FormSection>
      <FormSection variant="card" title="Leave types that remove the late mark" description="With an approved leave of this type, the day is shown as present, not late">
        <LeaveTypePicker
          s={s}
          name="late_waiver_leave_type_ids"
          leaveTypes={leaveTypes}
          isFixed={(t) => Boolean(t.waives_late_mark)}
          fixedNote="set in Leave Types"
        />
      </FormSection>
    </TabLayout>
  );
}

export function CorrectionsTab({ s }) {
  const { form } = s;
  const limit = Number(form.monthly_correction_limit) || 0;
  return (
    <TabLayout
      panel={
        <div className="space-y-2">
          <FormSection variant="card" title="How a correction works">
            <RuleSteps
              steps={[
                "The employee sends the correct time with a reason.",
                "The reporting manager approves it first, then HR. HR can change the time.",
                "Attendance is updated after HR approves.",
              ]}
            />
          </FormSection>
          <FormSection variant="card" title="How the limit is counted">
            <RuleRows
              rows={[
                ["Limit", limit > 0 ? `${limit} ${limit === 1 ? "request" : "requests"} per employee in a month` : "No limit"],
                ...(limit > 0
                  ? [
                      ["Counted", "Every request that is waiting or approved. Punch in and punch out of one day are 2 requests."],
                      ["Not counted", "Rejected requests"],
                      ["Month", "The month of the punch, not the day the request is sent"],
                      ...(form.auto_checkout_enabled ? [["Auto punch-out", "Its request is counted too"]] : []),
                      ["Super Admin", "No limit"],
                    ]
                  : []),
              ]}
            />
          </FormSection>
        </div>
      }
    >
      <FormSection variant="card" title="Correction requests" description="When an employee forgot to punch or the time is wrong">
        <FormGrid cols={2}>
          <NumberBox s={s} name="monthly_correction_limit" label="Requests allowed per month" step="1" hint="For each employee. 0 = no limit" />
          <NumberBox
            s={s}
            name="default_break_minutes"
            label="Break time if break out is missing (minutes)"
            step="1"
            hint="Used when only a break in is corrected"
          />
        </FormGrid>
      </FormSection>
      <FormSection variant="card" title="Do not allow punch in" description="The employee sees a message and cannot punch in">
        <div className="space-y-2">
          <Tick s={s} name="block_punch_on_leave" label="On an approved leave" />
          <Tick
            s={s}
            name="block_punch_on_holiday"
            label="On a company holiday"
            disabled={!form.use_holiday_calendar}
            hint={form.use_holiday_calendar ? null : "Turn on the holiday calendar in the Week off tab to use this."}
          />
        </div>
      </FormSection>
    </TabLayout>
  );
}

export function WeekOffTab({ s }) {
  const { form } = s;
  const now = new Date();
  const dates = weekOffDates(form, now.getFullYear(), now.getMonth());
  const everySaturday = form.weekoff_days.includes("Saturday");
  return (
    <TabLayout
      panel={
        <RulePanel title={`Week off in ${now.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}`} description="With the values on this screen">
          {dates.length ? (
            <div className="flex flex-wrap gap-1.5">
              {dates.map(({ day, name }) => (
                <span key={day} className="rounded-md border border-border bg-muted/40 px-2 py-1 text-xs">
                  <strong>{day}</strong> {name.slice(0, 3)}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">No week off.</p>
          )}
        </RulePanel>
      }
    >
      <FormSection variant="card" title="Weekly off" description="Off in every week">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {WEEK_DAYS.map((day) => (
            <Checkbox
              key={day}
              name={`weekoff_${day}`}
              label={day}
              checked={form.weekoff_days.includes(day)}
              onCheckedChange={(on) =>
                s.set("weekoff_days", WEEK_DAYS.filter((d) => (d === day ? on : form.weekoff_days.includes(d))))
              }
            />
          ))}
        </div>
      </FormSection>
      <FormSection variant="card" title="Saturdays and holidays">
        <FormGrid cols={2}>
          <FormField>
            <Select
              name="saturday_policy"
              label="Saturday off"
              value={everySaturday ? "all" : form.saturday_policy}
              clearable={false}
              disabled={everySaturday}
              onChange={(e) => s.set("saturday_policy", e.target.value)}
            >
              <MenuItem value="none">No Saturday off</MenuItem>
              <MenuItem value="first_third">1st and 3rd Saturday off</MenuItem>
              <MenuItem value="all">All Saturdays off</MenuItem>
            </Select>
            {everySaturday ? <Hint>Saturday is ticked above, so all Saturdays are off</Hint> : null}
          </FormField>
          <div className="md:pt-7">
            <Tick s={s} name="use_holiday_calendar" label="Use the company holiday calendar" />
          </div>
        </FormGrid>
      </FormSection>
    </TabLayout>
  );
}

export function AutoTab({ s }) {
  const { form } = s;
  return (
    <TabLayout
      panel={
        <RulePanel title="If an employee forgets to punch out">
          {form.auto_checkout_enabled ? (
            <RuleSteps
              steps={[
                `The system closes the day at ${showTime(form.auto_checkout_time)} and stops live location.`,
                "The day is shown as Mis-punch, and a correction request goes to the manager and then HR.",
                "Approved: the hours count, and HR can enter the right time. Rejected: the day stays a Mis-punch with no hours.",
              ]}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              The punch stays open and the day is shown as Mis-punch until the employee sends a correction.
            </p>
          )}
        </RulePanel>
      }
    >
      <FormSection variant="card" title="Auto punch-out" description="Closes the day when punch out is missed">
        <FormGrid cols={2}>
          <div className="md:pt-7">
            <Tick s={s} name="auto_checkout_enabled" label="Punch out automatically" />
          </div>
          <Box s={s} name="auto_checkout_time" type="time" label="Punch out at" disabled={!form.auto_checkout_enabled} hint="Indian time" />
        </FormGrid>
      </FormSection>
    </TabLayout>
  );
}

export function VisibilityTab({ s }) {
  return (
    <TabLayout
      panel={
        <RulePanel title="Who sees whose attendance">
          <p className="text-sm text-muted-foreground">
            It depends on the role: My Team or All, set as Listing Criteria in Role Module. This is the same on the web and in the mobile app.
          </p>
        </RulePanel>
      }
    >
      <FormSection variant="card" title="Mobile app">
        <Tick
          s={s}
          name="mobile_manager_team_view"
          label="Show the team's attendance to managers"
          hint="Today's summary and the month of the team, on the My Timesheet screen"
        />
      </FormSection>
    </TabLayout>
  );
}
