"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import { FormActions } from "@/components/common/FormContainer";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import SalaryNotice from "@/app/hrms/components/salary/SalaryNotice";
import useModulePermission from "@/hooks/useModulePermission";
import { unwrap } from "@/lib/apiUnwrap";
import { toastSuccess, toastError, toastErrorFromApi } from "@/utils/toast";
import * as hrmsService from "@/services/hrmsService";
import { FALLBACK_DEFAULTS, findErrors, toForm, toPayload } from "./attendanceRules";
import {
  AutoTab,
  CorrectionsTab,
  LateTab,
  PayTab,
  ShiftTab,
  VisibilityTab,
  WeekOffTab,
} from "./components/SettingsTabs";

const TABS = [
  { id: "shift", label: "Shift & cutoffs", Content: ShiftTab },
  { id: "late", label: "Late penalty", Content: LateTab },
  { id: "pay", label: "Pay & LWP", Content: PayTab },
  { id: "rules", label: "Punch & corrections", Content: CorrectionsTab },
  { id: "weekoff", label: "Week off", Content: WeekOffTab },
  { id: "auto", label: "Auto punch-out", Content: AutoTab },
  { id: "visibility", label: "Visibility", Content: VisibilityTab },
];

export default function HrmsAttendanceSettingsPage() {
  const perm = useModulePermission("hrms_attendance_settings");
  const [tab, setTab] = useState("shift");
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState(null);
  const [defaults, setDefaults] = useState(FALLBACK_DEFAULTS);
  const [leaveTypes, setLeaveTypes] = useState([]);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const show = (settings) => {
    const next = toForm(settings);
    setSaved(next);
    setForm(next);
  };

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [settingsRes, metaRes, typesRes] = await Promise.all([
        hrmsService.getAttendanceSettings(),
        hrmsService.getAttendanceSettingsMeta().catch(() => null),
        hrmsService.listLeaveTypes({ limit: 100 }).catch(() => null),
      ]);
      const types = unwrap(typesRes)?.data || unwrap(typesRes);
      setLeaveTypes(Array.isArray(types) ? types : []);
      setDefaults(unwrap(metaRes)?.defaults || FALLBACK_DEFAULTS);
      show(unwrap(settingsRes));
    } catch (err) {
      setFailed(true);
      toastErrorFromApi(err, "Failed to load attendance settings");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const errors = useMemo(() => (form ? findErrors(form) : {}), [form]);
  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);
  // Only a clear "no" closes the screen: a permission check that failed to load must not. The server checks again on save.
  const viewOnly = perm.can_update === false;
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const onSave = async (e) => {
    e.preventDefault();
    if (viewOnly || saving) return;
    const first = Object.values(errors)[0];
    if (first) {
      setTab(first.tab);
      toastError("Correct the marked fields, then save again");
      return;
    }
    setSaving(true);
    try {
      show(unwrap(await hrmsService.updateAttendanceSettings(toPayload(form))));
      toastSuccess("Attendance settings saved");
    } catch (err) {
      toastErrorFromApi(err, "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const { Content } = TABS.find((t) => t.id === tab);

  return (
    <ProtectedRoute>
      <AddEditPageShell title="Attendance Settings" listHref="/hrms" listLabel="HRMS">
        {failed ? (
          <SalaryNotice
            tone="error"
            actions={
              <Button type="button" size="sm" variant="outline" onClick={load}>
                Try again
              </Button>
            }
          >
            Attendance settings could not be loaded.
          </SalaryNotice>
        ) : !form ? (
          <div className="h-80 animate-pulse rounded-md bg-muted/40" />
        ) : (
          <form onSubmit={onSave} noValidate className="flex flex-1 flex-col gap-2">
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList aria-label="Attendance settings">
                {TABS.map((t) => (
                  <TabsTrigger key={t.id} value={t.id} className="data-active:hover:bg-[#00823b] data-active:hover:text-white">
                    {t.label}
                    {Object.values(errors).some((e) => e.tab === t.id) ? (
                      <span role="img" aria-label="needs correction" className="ml-1.5 size-2 rounded-full bg-destructive" />
                    ) : null}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>

            {viewOnly ? <SalaryNotice>You can view these settings, but your role cannot change them.</SalaryNotice> : null}

            <fieldset disabled={viewOnly} className="min-w-0">
              <Content s={{ form, set, errors }} leaveTypes={leaveTypes} />
            </fieldset>

            {viewOnly ? null : (
              // Always on the screen; the space on the right is for the floating notification button.
              <FormActions className="sticky -bottom-2 z-10 mt-auto flex-wrap items-center border-t border-border bg-card/95 pr-20 backdrop-blur">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={saving}
                  title="Fills in the standard values of all tabs. They apply after you save."
                  onClick={() => setForm(toForm(defaults))}
                >
                  Reset to defaults
                </Button>
                <span role="status" className="mr-auto text-xs font-medium text-amber-700">
                  {dirty ? "Changes not saved yet" : ""}
                </span>
                {dirty ? (
                  <Button type="button" size="sm" variant="outline" disabled={saving} onClick={() => setForm(saved)}>
                    Undo changes
                  </Button>
                ) : null}
                <Button type="submit" size="sm" loading={saving} disabled={saving}>
                  Save settings
                </Button>
              </FormActions>
            )}
          </form>
        )}
      </AddEditPageShell>
    </ProtectedRoute>
  );
}
