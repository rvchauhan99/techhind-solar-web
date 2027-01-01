"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import AutocompleteField from "@/components/common/AutocompleteField";
import FormContainer, { FormActions } from "@/components/common/FormContainer";
import FormGrid from "@/components/common/FormGrid";
import FormSection from "@/components/common/FormSection";
import Input from "@/components/common/Input";
import { getReferenceOptionsSearch } from "@/services/mastersService";
import * as expensesService from "@/services/expensesService";
import { toastErrorFromApi } from "@/utils/toast";

export default function ExpenseClaimAddPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [employee, setEmployee] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required");
      return;
    }
    setSaving(true);
    try {
      const claim = await expensesService.createClaim({
        title: title.trim(),
        user_id: employee?.id || undefined,
      });
      router.replace(`/expenses/${claim.id}`);
    } catch (err) {
      toastErrorFromApi(err, "Could not create the claim");
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <AddEditPageShell title="New Expense Claim" listHref="/expenses" listLabel="Expense Claims">
        <form onSubmit={handleSubmit} noValidate>
          <FormContainer>
            <FormSection variant="card" title="Claim" description="Name the claim first. You add each expense and its bill on the next screen.">
              <FormGrid cols={2}>
                <Input
                  name="title"
                  label="Title"
                  placeholder="e.g. Rajkot site visits, 1–7 December"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setError("");
                  }}
                  error={!!error}
                  helperText={error}
                  required
                  disabled={saving}
                />
                <AutocompleteField
                  name="user_id"
                  label="Claim for"
                  placeholder="Myself"
                  value={employee}
                  onChange={(_, v) => setEmployee(v)}
                  asyncLoadOptions={(q) => getReferenceOptionsSearch("user.model", { q, limit: 20, status: "active" })}
                  helperText="Leave empty for your own claim. If you file for a team member, someone else must give the manager approval."
                  disabled={saving}
                />
              </FormGrid>
            </FormSection>
            <FormActions>
              <Button type="submit" size="sm" loading={saving} disabled={saving}>Continue</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => router.back()}>Cancel</Button>
            </FormActions>
          </FormContainer>
        </form>
      </AddEditPageShell>
    </ProtectedRoute>
  );
}
