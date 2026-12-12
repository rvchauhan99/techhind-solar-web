"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import ListingPageContainer from "@/components/common/ListingPageContainer";
import AutocompleteField from "@/components/common/AutocompleteField";
import DateField from "@/components/common/DateField";
import FormGrid from "@/components/common/FormGrid";
import Input from "@/components/common/Input";
import Loader from "@/components/common/Loader";
import Select, { MenuItem } from "@/components/common/Select";
import StatusBadge from "@/components/common/StatusBadge";
import useModulePermission from "@/hooks/useModulePermission";
import { getReferenceOptionsSearch } from "@/services/mastersService";
import * as expensesService from "@/services/expensesService";
import { getApiErrorMessage, toastErrorFromApi, toastSuccess } from "@/utils/toast";
import ReasonDialog from "../components/ReasonDialog";
import { describeLimits, formatDate, rupees } from "../components/expenseFormat";

const numOrNull = (v) => (v === "" || v == null ? null : Number(v));
const refOf = (id, label) => (id ? { id, label } : null);

function CategoryDialog({ row, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: row?.name ?? "",
    bill_required_above: row ? row.bill_required_above ?? "" : 0,
    requires_link: String(row?.requires_link ?? false),
    is_active: String(row?.is_active ?? true),
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const save = async () => {
    if (!form.name.trim()) {
      setError("Name is required");
      return;
    }
    setSaving(true);
    const body = {
      name: form.name.trim(),
      bill_required_above: numOrNull(form.bill_required_above),
      requires_link: form.requires_link === "true",
      is_active: form.is_active === "true",
    };
    try {
      await (row ? expensesService.updateCategory(row.id, body) : expensesService.createCategory(body));
      toastSuccess("Category saved");
      onSaved();
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not save"));
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{row ? "Edit category" : "Add category"}</DialogTitle></DialogHeader>
        <FormGrid cols={2}>
          <Input name="name" label="Name" required value={form.name} onChange={set("name")} />
          <Input name="bill_required_above" label="Bill needed above (₹)" type="number" min="0" value={form.bill_required_above} onChange={set("bill_required_above")} helperText="0 = always. Empty = never." />
          <Select name="requires_link" label="Customer needed" clearable={false} value={form.requires_link} onChange={set("requires_link")}>
            <MenuItem value="false">No</MenuItem>
            <MenuItem value="true">Yes</MenuItem>
          </Select>
          <Select name="is_active" label="Status" clearable={false} value={form.is_active} onChange={set("is_active")}>
            <MenuItem value="true">Active</MenuItem>
            <MenuItem value="false">Inactive</MenuItem>
          </Select>
        </FormGrid>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button size="sm" loading={saving} disabled={saving} onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PolicyDialog({ row, categories, onClose, onSaved }) {
  const [form, setForm] = useState({
    category_id: row?.category_id ?? "",
    designation: refOf(row?.designation_id, row?.designation_name),
    department: refOf(row?.department_id, row?.department_name),
    branch: refOf(row?.branch_id, row?.branch_name),
    limit_per_day: row?.limit_per_day ?? "",
    limit_per_claim: row?.limit_per_claim ?? "",
    limit_per_month: row?.limit_per_month ?? "",
    effective_from: row?.effective_from ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()),
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.value }));
  const picker = (key, label, model) => (
    <AutocompleteField
      name={key}
      label={label}
      placeholder="All"
      value={form[key]}
      onChange={(_, v) => setForm((p) => ({ ...p, [key]: v }))}
      asyncLoadOptions={(q) => getReferenceOptionsSearch(model, { q, limit: 20 })}
      usePortal
    />
  );

  const save = async () => {
    setSaving(true);
    const body = {
      category_id: numOrNull(form.category_id),
      designation_id: form.designation?.id ?? null,
      department_id: form.department?.id ?? null,
      branch_id: form.branch?.id ?? null,
      limit_per_day: numOrNull(form.limit_per_day),
      limit_per_claim: numOrNull(form.limit_per_claim),
      limit_per_month: numOrNull(form.limit_per_month),
      effective_from: form.effective_from,
    };
    try {
      await (row ? expensesService.updatePolicy(row.id, body) : expensesService.createPolicy(body));
      toastSuccess("Limit saved");
      onSaved();
    } catch (err) {
      setError(getApiErrorMessage(err, "Could not save"));
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{row ? "Edit limit" : "Add limit"}</DialogTitle></DialogHeader>
        <div className="grid gap-2">
          <FormGrid cols={2}>
            <Select name="category_id" label="Category" required value={form.category_id} onChange={set("category_id")}>
              {categories.filter((x) => x.kind !== "travel_km").map((x) => <MenuItem key={x.id} value={x.id}>{x.name}</MenuItem>)}
            </Select>
            <DateField name="effective_from" label="Applies from" required value={form.effective_from} onChange={set("effective_from")} />
          </FormGrid>
          <FormGrid cols={3}>
            <Input name="limit_per_day" label="Per day (₹)" type="number" min="0" value={form.limit_per_day} onChange={set("limit_per_day")} />
            <Input name="limit_per_claim" label="Per claim (₹)" type="number" min="0" value={form.limit_per_claim} onChange={set("limit_per_claim")} />
            <Input name="limit_per_month" label="Per month (₹)" type="number" min="0" value={form.limit_per_month} onChange={set("limit_per_month")} />
          </FormGrid>
          <FormGrid cols={3}>
            {picker("designation", "Designation", "designation.model")}
            {picker("department", "Department", "department.model")}
            {picker("branch", "Branch", "company_branch.model")}
          </FormGrid>
          <p className="text-xs text-muted-foreground">If several limits match an employee, the most specific one applies: designation first, then department, then branch.</p>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        </div>
        <DialogFooter>
          <Button size="sm" variant="outline" onClick={onClose}>Cancel</Button>
          <Button size="sm" loading={saving} disabled={saving} onClick={save}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, description, addLabel, onAdd, headers, empty, children, isEmpty }) {
  return (
    <section className="rounded-lg border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-2.5">
        <div>
          <h2 className="text-sm font-semibold text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        {onAdd ? <Button size="sm" variant="outline" onClick={onAdd}><IconPlus size={14} /> {addLabel}</Button> : null}
      </div>
      <div className="overflow-x-auto p-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              {headers.map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}
              <th className="px-2 py-1.5"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {isEmpty ? <tr><td colSpan={headers.length + 1} className="px-2 py-4 text-center text-sm text-muted-foreground">{empty}</td></tr> : children}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function billRule(category) {
  if (category.kind === "travel_km") return "Not needed";
  if (category.bill_required_above == null) return "Never needed";
  return category.bill_required_above === 0 ? "Always" : `Above ${rupees(category.bill_required_above)}`;
}

function SettingsContent() {
  const perm = useModulePermission("expense_settings");
  const [categories, setCategories] = useState(null);
  const [policies, setPolicies] = useState([]);
  const [dialog, setDialog] = useState(null); // { type: "category" | "policy", row }
  const [removal, setRemoval] = useState(null); // { type, row }
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [cats, pols] = await Promise.all([expensesService.listCategories(), expensesService.listPolicies()]);
      setCategories(cats?.data || []);
      setPolicies(pols?.data || []);
    } catch (err) {
      toastErrorFromApi(err, "Could not load expense settings");
      setCategories([]);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  if (!categories) return <Loader />;

  const saved = () => {
    setDialog(null);
    load();
  };
  const confirmRemoval = async () => {
    setBusy(true);
    try {
      await (removal.type === "category" ? expensesService.deleteCategory(removal.row.id) : expensesService.deletePolicy(removal.row.id));
      toastSuccess("Deleted");
      setRemoval(null);
      load();
    } catch (err) {
      toastErrorFromApi(err, "Could not delete");
    } finally {
      setBusy(false);
    }
  };
  const actions = (type, row, name) => (
    <td className="whitespace-nowrap px-2 py-1 text-right">
      {perm.can_update ? <Button size="icon" variant="ghost" aria-label={`Edit ${name}`} onClick={() => setDialog({ type, row })}><IconPencil size={16} /></Button> : null}
      {perm.can_delete ? <Button size="icon" variant="ghost" aria-label={`Delete ${name}`} onClick={() => setRemoval({ type, row })}><IconTrash size={16} className="text-destructive" /></Button> : null}
    </td>
  );

  return (
    <div className="grid max-w-5xl grid-cols-1 gap-3">
      <Section
        title="Categories"
        description="What employees can claim for, and when a bill is needed"
        addLabel="Add category"
        onAdd={perm.can_create ? () => setDialog({ type: "category", row: null }) : null}
        headers={["Category", "Bill needed", "Customer needed", "Status"]}
        isEmpty={!categories.length}
        empty="No categories yet."
      >
        {categories.map((x) => (
          <tr key={x.id} className="border-b border-border/60 last:border-0">
            <td className="px-2 py-1.5 font-medium">{x.name}</td>
            <td className="px-2 py-1.5">{billRule(x)}</td>
            <td className="px-2 py-1.5">{x.requires_link ? "Yes" : "No"}</td>
            <td className="px-2 py-1.5"><StatusBadge status={x.is_active ? "active" : "inactive"} /></td>
            {x.kind === "travel_km" ? <td /> : actions("category", x, x.name)}
          </tr>
        ))}
      </Section>

      <Section
        title="Spending limits"
        description="Employees can still claim above a limit, but must give a reason, and approvers see it marked"
        addLabel="Add limit"
        onAdd={perm.can_create ? () => setDialog({ type: "policy", row: null }) : null}
        headers={["Category", "Applies to", "Limit", "From"]}
        isEmpty={!policies.length}
        empty="No limits set. Claims are not checked against any amount."
      >
        {policies.map((x) => (
          <tr key={x.id} className="border-b border-border/60 last:border-0">
            <td className="px-2 py-1.5 font-medium">{x.category_name}</td>
            <td className="px-2 py-1.5">{[x.designation_name, x.department_name, x.branch_name].filter(Boolean).join(", ") || "Everyone"}</td>
            <td className="px-2 py-1.5">{describeLimits(x)}</td>
            <td className="px-2 py-1.5">{formatDate(x.effective_from)}</td>
            {actions("policy", x, `${x.category_name} limit`)}
          </tr>
        ))}
      </Section>

      <p className="text-xs text-muted-foreground">
        Price per km for field trips is set in <Link className="text-[#00823b] underline" href="/field-trips/settings">Trip Settings</Link>.
      </p>

      {dialog?.type === "category" ? <CategoryDialog row={dialog.row} onClose={() => setDialog(null)} onSaved={saved} /> : null}
      {dialog?.type === "policy" ? <PolicyDialog row={dialog.row} categories={categories} onClose={() => setDialog(null)} onSaved={saved} /> : null}
      {removal ? (
        <ReasonDialog
          title={removal.type === "category" ? "Delete this category?" : "Delete this limit?"}
          description={removal.type === "category" ? `${removal.row.name} and its limits will be removed.` : `The ${removal.row.category_name} limit will no longer apply.`}
          confirmLabel="Delete"
          destructive
          showNote={false}
          busy={busy}
          onConfirm={confirmRemoval}
          onClose={() => setRemoval(null)}
        />
      ) : null}
    </div>
  );
}

export default function ExpenseSettingsPage() {
  return (
    <ProtectedRoute>
      <ListingPageContainer title="Expense Settings" subtitle="Expense categories, bill rules and spending limits">
        <SettingsContent />
      </ListingPageContainer>
    </ProtectedRoute>
  );
}
