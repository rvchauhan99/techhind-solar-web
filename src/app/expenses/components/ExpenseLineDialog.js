"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import AutocompleteField from "@/components/common/AutocompleteField";
import DateField from "@/components/common/DateField";
import FormGrid from "@/components/common/FormGrid";
import Input from "@/components/common/Input";
import MultiFileField from "@/components/common/MultiFileField";
import Select, { MenuItem } from "@/components/common/Select";
import Textarea from "@/components/common/Textarea";
import { getReferenceOptionsSearch } from "@/services/mastersService";
import * as expensesService from "@/services/expensesService";
import { getApiErrorMessage, toastSuccess } from "@/utils/toast";
import { describeLimits, rupees } from "./expenseFormat";

const MAX_BILLS = 5;
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

const toForm = (line) => ({
  category_id: line?.category_id ?? "",
  expense_date: line?.expense_date ?? today(),
  amount: line?.amount ?? "",
  description: line?.description ?? "",
  justification: line?.justification ?? "",
  customer: line?.customer_id ? { id: line.customer_id, label: line.customer_name } : null,
  vendor_name: line?.vendor_name ?? "",
  bill_no: line?.bill_no ?? "",
  gstin: line?.gstin ?? "",
  gst_amount: line?.gst_amount ?? "",
});

/** Add or edit one expense with its bills. Mount it only while open (state resets on mount). */
export default function ExpenseLineDialog({ claim, line = null, categories = [], onClose, onSaved }) {
  const [form, setForm] = useState(() => toForm(line));
  // Set after a new line is saved, so a failed bill upload retries on the same line.
  const [savedLineId, setSavedLineId] = useState(line?.id ?? null);
  const [files, setFiles] = useState([]);
  const [policy, setPolicy] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const options = useMemo(
    () => categories.filter((x) => x.kind !== "travel_km" && (x.is_active || x.id === line?.category_id)),
    [categories, line?.category_id]
  );
  const category = options.find((x) => String(x.id) === String(form.category_id));
  const existingBills = line?.attachments?.length || 0;
  const limitText = describeLimits(policy);
  const billNeeded =
    category?.bill_required_above != null && Number(form.amount) > Number(category.bill_required_above);

  useEffect(() => {
    if (!form.category_id) {
      setPolicy(null);
      return undefined;
    }
    let stale = false;
    expensesService
      .resolvePolicy({ category_id: form.category_id, date: form.expense_date || undefined, user_id: claim.user_id })
      .then((r) => !stale && setPolicy(r?.policy || null))
      .catch(() => !stale && setPolicy(null));
    return () => {
      stale = true;
    };
  }, [form.category_id, form.expense_date, claim.user_id]);

  const setField = (key, value) => {
    setForm((p) => ({ ...p, [key]: value }));
    setErrors((p) => ({ ...p, [key]: undefined, server: undefined }));
  };
  const onInput = (key) => (e) => setField(key, e.target.value);

  const handleSave = async () => {
    const next = {};
    if (!form.category_id) next.category_id = "Select a category";
    if (!form.expense_date) next.expense_date = "Select a date";
    if (!(Number(form.amount) > 0)) next.amount = "Enter an amount more than 0";
    if (category?.requires_link && !form.customer) next.customer = "Select the customer";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    const body = {
      category_id: Number(form.category_id),
      expense_date: form.expense_date,
      amount: Number(form.amount),
      description: form.description,
      justification: form.justification,
      customer_id: form.customer?.id ?? null,
      vendor_name: form.vendor_name,
      bill_no: form.bill_no,
      gstin: form.gstin,
      gst_amount: form.gst_amount === "" ? null : Number(form.gst_amount),
    };
    let lineId = savedLineId;
    try {
      let updated;
      if (lineId) {
        updated = await expensesService.updateLine(claim.id, lineId, body);
      } else {
        updated = await expensesService.addLine(claim.id, body);
        lineId = Math.max(...updated.lines.map((l) => l.id));
        setSavedLineId(lineId);
      }
      onSaved(updated);
      if (files.length) onSaved(await expensesService.addBills(claim.id, lineId, files));
      toastSuccess("Expense saved");
      onClose();
    } catch (err) {
      const message = getApiErrorMessage(err, "Could not save");
      const needsReason = /give a reason/i.test(message);
      setErrors(needsReason ? { justification: message } : { server: message });
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{line ? "Edit expense" : "Add expense"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-2">
          <FormGrid cols={3}>
            <Select name="category_id" label="Category" required value={form.category_id} onChange={onInput("category_id")} error={!!errors.category_id} helperText={errors.category_id}>
              {options.map((x) => (
                <MenuItem key={x.id} value={x.id}>{x.name}</MenuItem>
              ))}
            </Select>
            <DateField name="expense_date" label="Date" required value={form.expense_date} onChange={onInput("expense_date")} error={!!errors.expense_date} helperText={errors.expense_date} />
            <Input name="amount" label="Amount (₹)" type="number" min="0" step="0.01" required value={form.amount} onChange={onInput("amount")} error={!!errors.amount} helperText={errors.amount} />
          </FormGrid>
          {limitText ? <p className="text-xs text-muted-foreground">Limit: {limitText}</p> : null}
          <Textarea name="description" label="Description" rows={2} value={form.description} onChange={onInput("description")} />
          {limitText || form.justification || errors.justification ? (
            <Textarea
              name="justification"
              label="Reason if over the limit"
              rows={2}
              value={form.justification}
              onChange={onInput("justification")}
              error={!!errors.justification}
              helperText={errors.justification}
            />
          ) : null}
          <MultiFileField
            label={`Bills${billNeeded ? " *" : ""}`}
            files={files}
            onChange={setFiles}
            maxFiles={Math.max(MAX_BILLS - existingBills, 0)}
            disabled={saving}
            helperText={
              category?.bill_required_above != null
                ? category.bill_required_above > 0
                  ? `A bill is needed above ${rupees(category.bill_required_above)}. JPG, PNG, WebP or PDF, up to 5 MB each.`
                  : "A bill is always needed for this category. JPG, PNG, WebP or PDF, up to 5 MB each."
                : "JPG, PNG, WebP or PDF, up to 5 MB each."
            }
          />
          <FormGrid cols={2}>
            <AutocompleteField
              name="customer_id"
              label="Customer"
              required={Boolean(category?.requires_link)}
              value={form.customer}
              onChange={(_, v) => setField("customer", v)}
              asyncLoadOptions={(q) => getReferenceOptionsSearch("customer.model", { q, limit: 20 })}
              usePortal
              error={!!errors.customer}
              helperText={errors.customer}
            />
            <Input name="vendor_name" label="Paid to" value={form.vendor_name} onChange={onInput("vendor_name")} />
          </FormGrid>
          <FormGrid cols={3}>
            <Input name="bill_no" label="Bill number" value={form.bill_no} onChange={onInput("bill_no")} />
            <Input name="gstin" label="GSTIN" value={form.gstin} onChange={onInput("gstin")} />
            <Input name="gst_amount" label="GST in amount (₹)" type="number" min="0" step="0.01" value={form.gst_amount} onChange={onInput("gst_amount")} />
          </FormGrid>
          {errors.server ? <p role="alert" className="text-sm text-destructive">{errors.server}</p> : null}
        </div>
        <DialogFooter>
          <Button size="sm" variant="outline" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button size="sm" loading={saving} disabled={saving} onClick={handleSave}>Save expense</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
