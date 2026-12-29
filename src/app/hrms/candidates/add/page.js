"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import FormSection from "@/components/common/FormSection";
import FormGrid from "@/components/common/FormGrid";
import FormField from "@/components/common/FormField";
import Input from "@/components/common/Input";
import Textarea from "@/components/common/Textarea";
import AutocompleteField from "@/components/common/AutocompleteField";
import MultiFileField from "@/components/common/MultiFileField";
import { preventEnterSubmit } from "@/lib/preventEnterSubmit";
import { unwrap } from "@/lib/apiUnwrap";
import { toastSuccess, toastErrorFromApi, toastInfo, toastWarning } from "@/utils/toast";
import { readResumeDetails } from "@/utils/resumeAutofill";
import * as hrmsService from "@/services/hrmsService";

const RESUME_FIELDS = { first_name: "first name", last_name: "last name", email: "email", mobile: "mobile" };

export default function HrmsCandidateAddPage() {
  const router = useRouter();
  const [resumeFile, setResumeFile] = useState(null);
  const [form, setForm] = useState({
    position_id: "",
    position_label: "",
    first_name: "",
    last_name: "",
    email: "",
    mobile: "",
    reference: "",
    notes: "",
    job_desc_snapshot: "",
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const pickedResume = useRef(null);
  const autofilled = useRef({}); // what the last resume filled in, so another resume can replace it

  const setField = (key, value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((p) => ({ ...p, [key]: undefined }));
  };

  const onResumePick = async ([file]) => {
    setResumeFile(file || null);
    pickedResume.current = file || null;
    setReading(!!file);
    if (!file) return;
    setErrors((p) => ({ ...p, resume: undefined }));

    let found = {};
    try {
      found = await readResumeDetails(file);
    } catch (_) {
      /* damaged or password protected: the user fills the fields */
    }
    if (pickedResume.current !== file) return; // another file was picked meanwhile
    setReading(false);

    // Never touch what the user typed; replace only what an earlier resume filled in
    const before = autofilled.current;
    autofilled.current = found;
    const keys = Object.keys(RESUME_FIELDS);
    setForm((f) => {
      const next = { ...f };
      keys.forEach((k) => {
        if (!f[k].trim() || f[k] === before[k]) next[k] = found[k] || "";
      });
      return next;
    });
    setErrors((p) => ({ ...p, ...Object.fromEntries(keys.filter((k) => found[k]).map((k) => [k, undefined])) }));

    const missing = keys.filter((k) => !found[k]).map((k) => RESUME_FIELDS[k]);
    if (missing.length === keys.length) {
      toastWarning("No details could be read from this resume. Please fill them in.");
    } else if (missing.length) {
      toastInfo(`Details filled from the resume. Not found: ${missing.join(", ")}.`);
    } else {
      toastSuccess("Name, email and mobile filled from the resume. Please check them.");
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.position_id) errs.position_id = "Position is required";
    if (!form.first_name.trim()) errs.first_name = "First name is required";
    if (!form.last_name.trim()) errs.last_name = "Last name is required";
    if (!form.email.trim()) errs.email = "Email is required";
    if (!form.mobile.trim()) errs.mobile = "Mobile is required";
    else if (!/^\d{10}$/.test(form.mobile.trim())) errs.mobile = "Mobile must be 10 digits";
    if (!form.reference.trim()) errs.reference = "Reference is required";
    if (!resumeFile) errs.resume = "Resume is required";
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setSaving(true);
    try {
      const createdRes = await hrmsService.createCandidate({
        position_id: Number(form.position_id),
        first_name: form.first_name.trim(),
        last_name: form.last_name.trim(),
        email: form.email.trim(),
        mobile: form.mobile.trim(),
        reference: form.reference.trim(),
        notes: form.notes.trim() || null,
        job_desc_snapshot: form.job_desc_snapshot.trim() || null,
      });
      const created = unwrap(createdRes) || createdRes;
      const id = created?.id || created?.result?.id;
      if (id && resumeFile) {
        await hrmsService.uploadCandidateResume(id, resumeFile);
      }
      toastSuccess("Candidate created");
      router.push(id ? `/hrms/candidates/${id}` : "/hrms/candidates");
    } catch (err) {
      toastErrorFromApi(err, "Create failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <AddEditPageShell title="Add candidate" listHref="/hrms/candidates" listLabel="Candidates">
        <form onSubmit={onSubmit} onKeyDown={preventEnterSubmit}>
          <FormContainer>
            <FormSection
              variant="card"
              title="Candidate"
              description="The candidate starts at the Application step and gets an email with the interview form."
            >
              <FormGrid>
                <FormField>
                  <AutocompleteField
                    label="Position"
                    name="position_id"
                    required
                    placeholder="Type to search…"
                    asyncLoadOptions={(q) => hrmsService.searchHrmsPositions(q)}
                    resolveOptionById={(pid) => hrmsService.resolveHrmsPosition(pid)}
                    getOptionLabel={(o) => o?.label ?? o?.title ?? ""}
                    value={
                      form.position_id
                        ? { id: form.position_id, value: form.position_id, label: form.position_label || "" }
                        : null
                    }
                    onChange={(_e, opt) => {
                      setField("position_id", opt?.id != null ? String(opt.id) : "");
                      setField("position_label", opt?.label ?? opt?.title ?? "");
                      if (opt?.job_description) setField("job_desc_snapshot", opt.job_description);
                    }}
                    error={!!errors.position_id}
                    helperText={errors.position_id}
                  />
                </FormField>
                <FormField>
                  <Input
                    label="Reference Portal/By"
                    name="reference"
                    value={form.reference}
                    onChange={(e) => setField("reference", e.target.value)}
                    error={!!errors.reference}
                    helperText={errors.reference}
                    required
                  />
                </FormField>
                <FormField>
                  <Input
                    label="First name"
                    name="first_name"
                    value={form.first_name}
                    onChange={(e) => setField("first_name", e.target.value.replace(/[^A-Za-z .'-]/g, ""))}
                    error={!!errors.first_name}
                    helperText={errors.first_name}
                    required
                  />
                </FormField>
                <FormField>
                  <Input
                    label="Last name"
                    name="last_name"
                    value={form.last_name}
                    onChange={(e) => setField("last_name", e.target.value.replace(/[^A-Za-z .'-]/g, ""))}
                    error={!!errors.last_name}
                    helperText={errors.last_name}
                    required
                  />
                </FormField>
                <FormField>
                  <Input
                    label="Email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={(e) => setField("email", e.target.value)}
                    error={!!errors.email}
                    helperText={errors.email}
                    required
                  />
                </FormField>
                <FormField>
                  <Input
                    label="Mobile"
                    name="mobile"
                    value={form.mobile}
                    onChange={(e) => setField("mobile", e.target.value.replace(/\D/g, "").slice(0, 10))}
                    error={!!errors.mobile}
                    helperText={errors.mobile}
                    required
                  />
                </FormField>
                <FormField className="sm:col-span-2">
                  <MultiFileField
                    label="Upload Resume"
                    single
                    required
                    accept=".pdf,.doc,.docx"
                    maxMb={2}
                    files={resumeFile ? [resumeFile] : []}
                    onChange={onResumePick}
                    disabled={saving}
                    error={errors.resume}
                    helperText={reading ? "Reading the resume…" : "PDF, DOC or DOCX, up to 2 MB. Name, email and mobile are filled from it."}
                    labelClassName="mb-1.5 text-sm font-medium"
                  />
                </FormField>
                <FormField className="sm:col-span-2">
                  <Textarea
                    label="Job Description"
                    name="job_desc_snapshot"
                    value={form.job_desc_snapshot}
                    onChange={(e) => setField("job_desc_snapshot", e.target.value)}
                    rows={3}
                  />
                </FormField>
                <FormField className="sm:col-span-2">
                  <Textarea
                    label="Notes"
                    name="notes"
                    value={form.notes}
                    onChange={(e) => setField("notes", e.target.value)}
                    rows={2}
                  />
                </FormField>
              </FormGrid>
            </FormSection>
            <FormActions>
              <Button type="button" variant="outline" onClick={() => router.push("/hrms/candidates")}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save
              </Button>
            </FormActions>
          </FormContainer>
        </form>
      </AddEditPageShell>
    </ProtectedRoute>
  );
}
