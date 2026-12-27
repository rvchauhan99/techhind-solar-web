"use client";

import { cn } from "@/lib/utils";

/**
 * Progress of a converted marketing lead along lead → inquiry → order.
 * Keys/labels mirror the API (marketingLeadPipeline.js).
 */

const ORDER_STAGES = [
  ["estimate_generated", "Estimate Generated"],
  ["estimate_paid", "Estimate Paid"],
  ["planner", "Planner"],
  ["delivery", "Delivery"],
  ["assign_fabricator_and_installer", "Assign Fabricator & Installer"],
  ["fabrication", "Fabrication"],
  ["installation", "Installation"],
  ["netmeter_apply", "Netmeter Apply"],
  ["netmeter_installed", "Netmeter Installed"],
  ["subsidy_claim", "Subsidy Claim"],
  ["subsidy_disbursed", "Subsidy Disbursed"],
];

export const PIPELINE_PHASE_OPTIONS = [
  { value: "inquiry", label: "In Inquiry" },
  { value: "order", label: "In Order" },
];

export const PIPELINE_STATUS_OPTIONS = [
  { value: "inquiry_new", label: "Inquiry: New" },
  { value: "inquiry_connected", label: "Inquiry: Connected" },
  { value: "inquiry_site_visit_done", label: "Inquiry: Site Visit Done" },
  { value: "inquiry_quotation", label: "Inquiry: Quotation" },
  { value: "inquiry_under_discussion", label: "Inquiry: Under Discussion" },
  { value: "inquiry_converted", label: "Inquiry: Converted" },
  { value: "inquiry_dead", label: "Inquiry: Dead" },
  { value: "order_pending", label: "Order: Pending Confirmation" },
  ...ORDER_STAGES.map(([key, label]) => ({ value: `order_${key}`, label: `Order: ${label}` })),
  { value: "order_confirmed", label: "Order: Confirmed" },
  { value: "order_completed", label: "Order: Completed" },
  { value: "order_cancelled", label: "Order: Cancelled" },
];

const pillClass = (lead) => {
  const status = lead?.pipeline_status;
  if (status === "inquiry_dead" || status === "order_cancelled") return "bg-red-50 text-red-700 border-red-200";
  if (status === "order_completed") return "bg-[#138808]/10 text-[#138808] border-[#138808]/30";
  if (lead?.pipeline_phase === "order") return "bg-emerald-50 text-emerald-800 border-emerald-200";
  return "bg-amber-50 text-amber-800 border-amber-200";
};

/**
 * Shows "Inquiry · Quotation" / "Order · Installation" with the inquiry/order number underneath.
 * Plain text only (no links): lead-only users may not have inquiry/order access.
 */
export default function LeadPipelineStatus({ lead, compact = false, emptyText = "-" }) {
  if (!lead?.pipeline_status) {
    return emptyText ? <span className="text-slate-400">{emptyText}</span> : null;
  }
  const isOrder = lead.pipeline_phase === "order";
  const number = isOrder ? lead.order_number : lead.inquiry_number;
  return (
    <span className="inline-flex flex-col items-start gap-0.5 leading-tight">
      <span
        className={cn(
          "px-2 py-0.5 rounded-full text-[10px] font-semibold tracking-wide border whitespace-nowrap",
          pillClass(lead)
        )}
        title={`${isOrder ? "Order" : "Inquiry"}: ${lead.pipeline_status_label}`}
      >
        <span className="uppercase opacity-70">{isOrder ? "Order" : "Inquiry"}</span>
        <span className="mx-1 opacity-50">·</span>
        {lead.pipeline_status_label}
      </span>
      {!compact && number && (
        <span className="text-[10px] text-slate-500 whitespace-nowrap">
          {isOrder ? "Order" : "Inquiry"} #{number}
        </span>
      )}
    </span>
  );
}
