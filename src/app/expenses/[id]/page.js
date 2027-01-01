"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { IconFileTypePdf, IconPencil, IconPhoto, IconPlus, IconTrash, IconX } from "@tabler/icons-react";
import { Button } from "@/components/ui/button";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import Input from "@/components/common/Input";
import Loader from "@/components/common/Loader";
import Select, { MenuItem } from "@/components/common/Select";
import StatusBadge from "@/components/common/StatusBadge";
import * as expensesService from "@/services/expensesService";
import { getApiErrorMessage, toastErrorFromApi, toastSuccess } from "@/utils/toast";
import ExpenseLineDialog from "../components/ExpenseLineDialog";
import ReasonDialog from "../components/ReasonDialog";
import { HrManagerNames } from "@/components/common/ActionBy";
import { formatDate, formatDateTime, formatPeriod, rupees, statusLabel } from "../components/expenseFormat";

const HISTORY_LABELS = {
  created: "Created",
  submitted: "Submitted",
  resubmitted: "Submitted again",
  approved_l1: "Approved by manager",
  approved: "Final approval",
  returned: "Sent back",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const ACTIONS = {
  submit: {
    title: "Submit this claim?",
    description: "You cannot change it after this unless it is sent back to you.",
    confirmLabel: "Submit",
    showNote: false,
    done: "Claim submitted",
  },
  cancel: {
    title: "Cancel this claim?",
    description: "A cancelled claim cannot be opened again.",
    confirmLabel: "Cancel claim",
    destructive: true,
    done: "Claim cancelled",
  },
  approve: { title: "Approve this claim?", confirmLabel: "Approve", done: "Claim approved" },
  return: {
    title: "Send back for correction?",
    description: "The employee can correct the claim and submit it again.",
    confirmLabel: "Send back",
    noteRequired: true,
    done: "Claim sent back",
  },
  reject: {
    title: "Reject this claim?",
    description: "This is final. To let the employee correct it, send it back instead.",
    confirmLabel: "Reject",
    destructive: true,
    noteRequired: true,
    done: "Claim rejected",
  },
};

function Bills({ line, editable, onDelete }) {
  if (!line.attachments.length) return <span className="text-xs text-muted-foreground">No bill</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {line.attachments.map((a, i) => (
        <span key={a.id} className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-xs">
          <a href={a.url || undefined} target="_blank" rel="noopener noreferrer" title={a.original_name || "Bill"} className="inline-flex items-center gap-1 text-[#1b365d] hover:underline">
            {a.mime === "application/pdf" ? <IconFileTypePdf size={14} /> : <IconPhoto size={14} />} Bill {i + 1}
          </a>
          {editable ? (
            <button type="button" aria-label={`Remove bill ${i + 1}`} onClick={() => onDelete(a)}>
              <IconX size={12} />
            </button>
          ) : null}
        </span>
      ))}
    </div>
  );
}

/** Approver's decision for one line: pay in full, pay less, or reject the line. */
function LineReview({ line, value, onChange }) {
  const changed = value.line_status === "rejected" || Number(value.approved_amount) < (line.approved_amount ?? line.amount);
  return (
    <div className="grid min-w-[300px] grid-cols-[110px_1fr] gap-1.5">
      <Select name={`status-${line.id}`} clearable={false} value={value.line_status} onChange={(e) => onChange({ line_status: e.target.value })}>
        <MenuItem value="ok">Approve</MenuItem>
        <MenuItem value="rejected">Reject</MenuItem>
      </Select>
      <Input
        name={`approved-${line.id}`}
        aria-label="Approved amount"
        type="number"
        min="0"
        max={line.amount}
        step="0.01"
        disabled={value.line_status === "rejected"}
        value={value.line_status === "rejected" ? 0 : value.approved_amount}
        onChange={(e) => onChange({ approved_amount: e.target.value })}
      />
      {changed ? (
        <div className="col-span-2">
          <Input name={`note-${line.id}`} placeholder="Reason for the change (required)" value={value.reviewer_note} onChange={(e) => onChange({ reviewer_note: e.target.value })} />
        </div>
      ) : null}
    </div>
  );
}

const toReview = (claim) =>
  Object.fromEntries(
    claim.lines.map((l) => [
      l.id,
      { line_status: l.line_status, approved_amount: String(l.approved_amount ?? l.amount), reviewer_note: l.reviewer_note || "" },
    ])
  );

function ClaimContent({ id }) {
  const [claim, setClaim] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [categories, setCategories] = useState([]);
  const [lineDialog, setLineDialog] = useState(null); // null | { line }
  const [removal, setRemoval] = useState(null); // null | { line } | { bill }
  const [action, setAction] = useState(null);
  const [review, setReview] = useState({});
  const [busy, setBusy] = useState(false);

  const apply = useCallback((next) => {
    setClaim(next);
    setReview(toReview(next));
  }, []);

  const load = useCallback(async () => {
    try {
      apply(await expensesService.getClaim(id));
      setLoadError("");
    } catch (err) {
      setLoadError(getApiErrorMessage(err, "Could not load this claim"));
    }
  }, [id, apply]);

  useEffect(() => {
    load();
    expensesService.listCategories().then((r) => setCategories(r?.data || [])).catch(() => setCategories([]));
  }, [load]);

  const reviewTotal = useMemo(
    () =>
      (claim?.lines || []).reduce((sum, l) => {
        const r = review[l.id];
        return sum + (r?.line_status === "rejected" ? 0 : Number(r?.approved_amount) || 0);
      }, 0),
    [claim, review]
  );

  if (loadError) return <p role="alert" className="py-6 text-sm text-destructive">{loadError}</p>;
  if (!claim) return <Loader />;

  const run = async (fn, done) => {
    setBusy(true);
    try {
      apply(await fn());
      toastSuccess(done);
      setAction(null);
      setRemoval(null);
    } catch (err) {
      toastErrorFromApi(err, "Could not save");
      // Someone else may have acted on the claim meanwhile.
      if (err?.response?.status === 409) load();
    } finally {
      setBusy(false);
    }
  };

  const confirmAction = (note) => {
    const { done } = ACTIONS[action];
    if (action === "submit") return run(() => expensesService.submitClaim(claim.id), done);
    if (action === "cancel") return run(() => expensesService.cancelClaim(claim.id, { note }), done);
    const body = { action, note };
    if (action === "approve") {
      body.lines = claim.lines.map((l) => ({
        line_id: l.id,
        line_status: review[l.id].line_status,
        approved_amount: Number(review[l.id].approved_amount),
        reviewer_note: review[l.id].reviewer_note,
      }));
    }
    return run(() => expensesService.decideClaim(claim.id, body), done);
  };

  const confirmRemoval = () =>
    removal.line
      ? run(() => expensesService.deleteLine(claim.id, removal.line.id), "Expense removed")
      : run(() => expensesService.deleteBill(claim.id, removal.bill.id), "Bill removed");

  const reviewing = claim.can_approve;
  const decided = ["approved", "partially_paid", "paid"].includes(claim.status);
  const showApproved = decided || claim.status === "pending_l2";
  const alertNote = { returned: claim.returned_note, rejected: claim.rejected_reason }[claim.status];
  const facts = [
    ["Employee", claim.user_name],
    ["Branch", claim.branch_name || "—"],
    ["Expense dates", formatPeriod(claim)],
    ["Manager", claim.reporting_manager?.name || "None (goes to HR Manager)"],
    ["Claimed", rupees(claim.total_claimed)],
    ["Approved", decided ? rupees(claim.total_approved) : "—"],
  ];

  return (
    <div className="grid grid-cols-1 gap-2">
      <section className="rounded-lg border border-border bg-card p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-semibold text-foreground">{claim.claim_no}</h1>
              <StatusBadge status={claim.status} label={statusLabel(claim.status)} />
            </div>
            <p className="text-sm text-muted-foreground">{claim.title}</p>
            <HrManagerNames names={claim.hr_manager_names} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {claim.can_cancel ? <Button size="sm" variant="ghost" onClick={() => setAction("cancel")}>Cancel claim</Button> : null}
            {claim.can_submit ? <Button size="sm" disabled={!claim.lines.length} onClick={() => setAction("submit")}>Submit</Button> : null}
            {reviewing ? (
              <>
                <Button size="sm" variant="destructive" onClick={() => setAction("reject")}>Reject</Button>
                <Button size="sm" variant="outline" onClick={() => setAction("return")}>Send back</Button>
                <Button size="sm" variant="success" onClick={() => setAction("approve")}>Approve {rupees(reviewTotal)}</Button>
              </>
            ) : null}
          </div>
        </div>
        {alertNote ? (
          <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-sm text-amber-900">
            {claim.status === "returned" ? "Sent back: " : "Rejected: "}{alertNote}
          </p>
        ) : null}
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3 lg:grid-cols-6">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-sm font-medium text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-lg border border-border bg-card">
        <div className="flex items-center justify-between gap-2 px-3 pt-2.5">
          <h2 className="text-sm font-semibold text-foreground">Expenses</h2>
          {claim.can_edit ? (
            <Button size="sm" variant="outline" onClick={() => setLineDialog({ line: null })}>
              <IconPlus size={14} /> Add expense
            </Button>
          ) : null}
        </div>
        <div className="overflow-x-auto p-2">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-2 py-1.5 font-medium">Date</th>
                <th className="px-2 py-1.5 font-medium">Expense</th>
                <th className="px-2 py-1.5 font-medium">Bills</th>
                <th className="px-2 py-1.5 text-right font-medium">Claimed</th>
                {reviewing ? <th className="px-2 py-1.5 font-medium">Your decision</th> : null}
                {!reviewing && showApproved ? <th className="px-2 py-1.5 text-right font-medium">Approved</th> : null}
                {claim.can_edit ? <th className="px-2 py-1.5"><span className="sr-only">Actions</span></th> : null}
              </tr>
            </thead>
            <tbody>
              {claim.lines.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-2 py-6 text-center text-sm text-muted-foreground">
                    No expenses yet.{claim.can_edit ? " Add each expense with its bill." : ""}
                  </td>
                </tr>
              ) : null}
              {claim.lines.map((l) => (
                <tr key={l.id} className="border-b border-border/60 align-top last:border-0">
                  <td className="whitespace-nowrap px-2 py-2">{formatDate(l.expense_date)}</td>
                  <td className="min-w-[200px] px-2 py-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-foreground">{l.category_name}</span>
                      {l.over_limit ? <StatusBadge status="pending" label="Over limit" /> : null}
                    </div>
                    {l.description ? <p className="text-xs text-muted-foreground">{l.description}</p> : null}
                    {l.customer_name ? <p className="text-xs text-muted-foreground">Customer: {l.customer_name}</p> : null}
                    {l.vendor_name || l.bill_no ? (
                      <p className="text-xs text-muted-foreground">{[l.vendor_name, l.bill_no && `Bill no. ${l.bill_no}`].filter(Boolean).join(" · ")}</p>
                    ) : null}
                    {l.over_limit && l.justification ? <p className="text-xs text-amber-800">Reason: {l.justification}</p> : null}
                    {!reviewing && l.reviewer_note ? <p className="text-xs text-amber-800">Approver: {l.reviewer_note}</p> : null}
                  </td>
                  <td className="px-2 py-2"><Bills line={l} editable={claim.can_edit} onDelete={(bill) => setRemoval({ bill })} /></td>
                  <td className="whitespace-nowrap px-2 py-2 text-right font-medium">{rupees(l.amount)}</td>
                  {reviewing ? (
                    <td className="px-2 py-2">
                      <LineReview line={l} value={review[l.id]} onChange={(patch) => setReview((p) => ({ ...p, [l.id]: { ...p[l.id], ...patch } }))} />
                    </td>
                  ) : null}
                  {!reviewing && showApproved ? (
                    <td className="whitespace-nowrap px-2 py-2 text-right font-medium">
                      {l.line_status === "rejected" ? <StatusBadge status="rejected" /> : rupees(l.approved_amount ?? l.amount)}
                    </td>
                  ) : null}
                  {claim.can_edit ? (
                    <td className="whitespace-nowrap px-2 py-2 text-right">
                      <Button size="icon" variant="ghost" aria-label={`Edit ${l.category_name}`} onClick={() => setLineDialog({ line: l })}><IconPencil size={16} /></Button>
                      <Button size="icon" variant="ghost" aria-label={`Remove ${l.category_name}`} onClick={() => setRemoval({ line: l })}><IconTrash size={16} className="text-destructive" /></Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-card p-3">
        <h2 className="mb-1.5 text-sm font-semibold text-foreground">History</h2>
        <ol className="grid gap-1.5">
          {claim.history.map((h) => (
            <li key={h.id} className="border-l-2 border-border pl-2.5 text-sm">
              <span className="font-medium text-foreground">{HISTORY_LABELS[h.action] || h.action}</span>
              <span className="text-muted-foreground"> by {h.acted_by_name || "—"}, {formatDateTime(h.created_at)}</span>
              {h.note ? <p className="text-xs text-muted-foreground">{h.note}</p> : null}
            </li>
          ))}
        </ol>
      </section>

      {lineDialog ? (
        <ExpenseLineDialog claim={claim} line={lineDialog.line} categories={categories} onSaved={apply} onClose={() => setLineDialog(null)} />
      ) : null}
      {action ? (
        <ReasonDialog
          key={action}
          {...ACTIONS[action]}
          description={action === "approve" ? `${rupees(reviewTotal)} of ${rupees(claim.total_claimed)} claimed will be approved.` : ACTIONS[action].description}
          busy={busy}
          onConfirm={confirmAction}
          onClose={() => setAction(null)}
        />
      ) : null}
      {removal ? (
        <ReasonDialog
          title={removal.line ? "Remove this expense?" : "Remove this bill?"}
          description={removal.line ? `${removal.line.category_name}, ${rupees(removal.line.amount)}, with its bills.` : removal.bill.original_name || "Bill"}
          confirmLabel="Remove"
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

export default function ExpenseClaimPage() {
  const { id } = useParams();
  return (
    <ProtectedRoute>
      <AddEditPageShell title="Expense Claim" listHref="/expenses" listLabel="Expense Claims">
        <ClaimContent key={id} id={id} />
      </AddEditPageShell>
    </ProtectedRoute>
  );
}
