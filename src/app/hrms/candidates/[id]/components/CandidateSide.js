"use client";

import { useEffect, useState } from "react";
import { IconBrandWhatsapp, IconFileText, IconMail, IconMapPin, IconPencil, IconPhone, IconUserCheck } from "@tabler/icons-react";
import FormSection from "@/components/common/FormSection";
import FormField from "@/components/common/FormField";
import FormGrid from "@/components/common/FormGrid";
import Input from "@/components/common/Input";
import Textarea from "@/components/common/Textarea";
import AutocompleteField from "@/components/common/AutocompleteField";
import { Button } from "@/components/ui/button";
import { toastSuccess, toastErrorFromApi } from "@/utils/toast";
import { getReferenceOptionsSearch } from "@/services/mastersService";
import * as hrmsService from "@/services/hrmsService";
import { formatDateTime, historyLines } from "../../candidateView";

const KEYS = ["first_name", "last_name", "mobile", "email", "address", "state", "city", "reference", "notes"];
const NEEDED = ["first_name", "last_name", "mobile", "email"];
const HISTORY_SHORT = 8;

function ContactForm({ candidate, onDone, onCancel }) {
  const canMove = candidate.pipeline.editable_fields.includes("position_id");
  const [form, setForm] = useState(() => Object.fromEntries(KEYS.map((k) => [k, candidate[k] || ""])));
  const [position, setPosition] = useState(
    candidate.position ? { id: candidate.position.id, value: candidate.position.id, label: candidate.position.title } : null
  );
  const [stateId, setStateId] = useState("");
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  // The record keeps the state's name; its id is needed to list only that state's cities.
  useEffect(() => {
    if (!candidate.state) return;
    getReferenceOptionsSearch("state.model", { q: candidate.state, limit: 10 })
      .then((opts) => {
        const hit = (opts || []).find((o) => String(o.name || o.label || "").toLowerCase() === candidate.state.toLowerCase());
        if (hit?.id != null) setStateId(String(hit.id));
      })
      .catch(() => {});
  }, [candidate.state]);

  const put = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const input = (key, label, props = {}) => (
    <Input
      label={label}
      name={key}
      value={form[key]}
      onChange={(e) => put(key, props.clean ? props.clean(e.target.value) : e.target.value)}
      error={!!errors[key]}
      helperText={errors[key]}
      required={NEEDED.includes(key)}
      type={props.type}
      inputMode={props.inputMode}
    />
  );

  const submit = async (e) => {
    e.preventDefault();
    const errs = Object.fromEntries(NEEDED.filter((k) => !form[k].trim()).map((k) => [k, "Required"]));
    if (!errs.mobile && !/^\d{10}$/.test(form.mobile.trim())) errs.mobile = "Mobile must be 10 digits";
    if (!errs.email && !form.email.includes("@")) errs.email = "Enter a valid email";
    if (canMove && !position) errs.position = "Required";
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await hrmsService.updateCandidate(candidate.id, {
        ...Object.fromEntries(KEYS.map((k) => [k, form[k].trim() || null])),
        ...(canMove ? { position_id: Number(position.id) } : {}),
      });
      toastSuccess("Contact details saved");
      await onDone();
    } catch (err) {
      toastErrorFromApi(err, "Could not save");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <FormGrid cols={1}>
        {canMove ? (
          <AutocompleteField
            label="Open position"
            name="position_id"
            required
            placeholder="Type to search…"
            asyncLoadOptions={(q) => hrmsService.searchHrmsPositions(q)}
            getOptionLabel={(o) => o?.label ?? o?.title ?? ""}
            value={position}
            onChange={(_e, opt) => setPosition(opt || null)}
            error={!!errors.position}
            helperText={errors.position}
          />
        ) : null}
        {input("first_name", "First name")}
        {input("last_name", "Last name")}
        {input("mobile", "Mobile", { clean: (v) => v.replace(/\D/g, "").slice(0, 10), inputMode: "numeric" })}
        {input("email", "Email", { type: "email" })}
        <Textarea label="Address" name="address" value={form.address} onChange={(e) => put("address", e.target.value)} rows={2} />
        <AutocompleteField
          label="State"
          name="state"
          placeholder="Type to search…"
          asyncLoadOptions={(q) => getReferenceOptionsSearch("state.model", { q, limit: 40 })}
          getOptionLabel={(o) => o?.label ?? o?.name ?? ""}
          value={form.state ? { id: stateId || form.state, name: form.state, label: form.state } : null}
          onChange={(_e, opt) => {
            setForm((f) => ({ ...f, state: opt?.name ?? opt?.label ?? "", city: "" }));
            setStateId(opt?.id != null ? String(opt.id) : "");
          }}
        />
        <AutocompleteField
          key={stateId || "city"}
          label="City"
          name="city"
          disabled={!form.state}
          placeholder={form.state ? "Type to search…" : "Choose the state first"}
          asyncLoadOptions={(q) => getReferenceOptionsSearch("city.model", { q, limit: 20, ...(stateId ? { state_id: stateId } : {}) })}
          getOptionLabel={(o) => o?.label ?? o?.name ?? ""}
          value={form.city ? { id: form.city, name: form.city, label: form.city } : null}
          onChange={(_e, opt) => put("city", opt?.name ?? opt?.label ?? "")}
        />
        {input("reference", "Reference")}
        <Textarea label="Notes" name="notes" value={form.notes} onChange={(e) => put("notes", e.target.value)} rows={2} />
      </FormGrid>
      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={busy} disabled={busy}>Save</Button>
        <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function Line({ icon: Icon, children }) {
  return (
    <li className="flex items-start gap-2">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
}

export function ContactCard({ candidate, canEdit, onDone, onWhatsApp }) {
  const [editing, setEditing] = useState(false);
  const open = candidate.pipeline.editable_fields.includes("mobile");
  const place = [candidate.address, candidate.city, candidate.state].filter(Boolean).join(", ");
  return (
    <FormSection
      variant="card"
      title="Contact"
      actions={
        canEdit && open && !editing ? (
          <Button type="button" size="xs" variant="ghost" startIcon={<IconPencil />} onClick={() => setEditing(true)}>
            Edit
          </Button>
        ) : null
      }
    >
      {editing ? (
        <ContactForm
          candidate={candidate}
          onCancel={() => setEditing(false)}
          onDone={async () => {
            await onDone();
            setEditing(false);
          }}
        />
      ) : (
        <>
          <ul className="space-y-2 text-sm">
            <Line icon={IconPhone}>
              <a className="hover:underline" href={`tel:${candidate.mobile}`}>{candidate.mobile || "—"}</a>
            </Line>
            <Line icon={IconMail}>
              <a className="hover:underline" href={`mailto:${candidate.email}`}>{candidate.email || "—"}</a>
            </Line>
            <Line icon={IconMapPin}>{place || "No address yet"}</Line>
            {candidate.reference ? <Line icon={IconUserCheck}>Reference: {candidate.reference}</Line> : null}
          </ul>
          {candidate.notes ? <p className="mt-2 whitespace-pre-wrap break-words text-sm">{candidate.notes}</p> : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" startIcon={<IconBrandWhatsapp />} onClick={onWhatsApp}>
              WhatsApp
            </Button>
            {candidate.resume_url ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                startIcon={<IconFileText />}
                onClick={() => window.open(candidate.resume_url, "_blank", "noopener,noreferrer")}
              >
                Resume
              </Button>
            ) : null}
          </div>
          {open ? <p className="mt-3 text-xs text-muted-foreground">Can be corrected until the candidate joins.</p> : null}
        </>
      )}
    </FormSection>
  );
}

export function HistoryCard({ activities }) {
  const [all, setAll] = useState(false);
  const lines = historyLines(activities);
  const shown = all ? lines : lines.slice(0, HISTORY_SHORT);
  return (
    <FormSection variant="card" title="History">
      {lines.length ? (
        <ol className="space-y-2.5 text-sm">
          {shown.map((a) => (
            <li key={a.id} className="border-l-2 border-[#00823b]/40 pl-3">
              <div className="break-words font-medium">{a.line}</div>
              <div className="text-xs text-muted-foreground">
                {[formatDateTime(a.created_at), a.actor_name].filter(Boolean).join(" · ")}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted-foreground">No history yet.</p>
      )}
      {lines.length > HISTORY_SHORT ? (
        <Button type="button" size="sm" variant="ghost" className="mt-2" onClick={() => setAll((v) => !v)}>
          {all ? "Show less" : `Show all ${lines.length}`}
        </Button>
      ) : null}
    </FormSection>
  );
}
