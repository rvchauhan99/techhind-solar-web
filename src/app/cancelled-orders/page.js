"use client";

import ProtectedRoute from "@/components/common/ProtectedRoute";
import { IconCalendar } from "@tabler/icons-react";
import OrderListFilterPanel from "@/components/common/OrderListFilterPanel";
import { useState, useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import ListView from "./ListView";
import { Suspense } from "react";
import Loader from "@/components/common/Loader";

import { usePageHeader } from "@/components/layout/nav/NavContext";
const DATE_PRESETS = [
  { label: "Today", fn: () => { const d = new Date().toISOString().split("T")[0]; return { order_date_from: d, order_date_to: d }; } },
  { label: "This Week", fn: () => { const n = new Date(), dy = n.getDay(), m = new Date(n); m.setDate(n.getDate() - (dy === 0 ? 6 : dy - 1)); const e = new Date(m); e.setDate(m.getDate() + 6); return { order_date_from: m.toISOString().split("T")[0], order_date_to: e.toISOString().split("T")[0] }; } },
  { label: "This Month", fn: () => { const n = new Date(); return { order_date_from: new Date(n.getFullYear(), n.getMonth(), 1).toISOString().split("T")[0], order_date_to: new Date(n.getFullYear(), n.getMonth() + 1, 0).toISOString().split("T")[0] }; } },
  { label: "Last 3M", fn: () => { const n = new Date(), p = new Date(n); p.setMonth(n.getMonth() - 3); return { order_date_from: p.toISOString().split("T")[0], order_date_to: n.toISOString().split("T")[0] }; } },
  { label: "Last 6M", fn: () => { const n = new Date(), p = new Date(n); p.setMonth(n.getMonth() - 6); return { order_date_from: p.toISOString().split("T")[0], order_date_to: n.toISOString().split("T")[0] }; } },
];

const INITIAL_FILTERS = {
  order_date_from: "",
  order_date_to: "",
  branch_id: "",
  inquiry_source_id: "",
  handled_by: "",
  order_number: "",
  customer_name: "",
  mobile_number: "",
  consumer_no: "",
  application_no: "",
  reference_from: "",
  q: "",
  cancelled_stage: "",
  cancelled_at_stage_key: "",
  capacity_kw_from: "",
  capacity_kw_to: "",
  solar_panel_id: "",
  inverter_id: "",
};

export default function CancelledOrdersPage() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<Loader />}>
        <CancelledOrdersPageContent />
      </Suspense>
    </ProtectedRoute>
  );
}

function CancelledOrdersPageContent() {
  // Title lives in the global top bar (breadcrumb).
  usePageHeader({ title: "Cancelled Orders Report" });
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [activePreset, setActivePreset] = useState(null);

  const resetListPage = useCallback(() => {
    const next = new URLSearchParams(searchParams?.toString() ?? "");
    next.delete("page");
    const qs = next.toString();
    router.replace(`${pathname}${qs ? `?${qs}` : ""}`);
  }, [router, pathname, searchParams]);

  const apply = (overrideFilters) => {
    const f = overrideFilters ?? filters;
    setAppliedFilters(f);
    resetListPage();
  };

  const handleReset = () => {
    setFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
    setActivePreset(null);
    resetListPage();
  };

  const handlePreset = (preset) => {
    const dates = preset.fn();
    const next = { ...filters, ...dates };
    setFilters(next);
    setActivePreset(preset.label);
    apply(next);
  };

  const fc = (key, val) => setFilters((p) => ({ ...p, [key]: val }));

  return (
      <div className="min-h-full bg-slate-50 text-slate-900 font-sans">
        <div className="mx-auto max-w-[1440px] px-3 py-2 space-y-2">
          <OrderListFilterPanel
            headerExtra={
              <div className="hidden shrink-0 items-center gap-1 lg:flex">
                <IconCalendar size={11} className="text-slate-400" />
                {DATE_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => handlePreset(p)}
                    className={[
                      "text-[11px] px-2 py-0.5 rounded-full border font-medium transition-all whitespace-nowrap",
                      activePreset === p.label
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-white border-slate-200 text-slate-500 hover:border-primary hover:text-primary",
                    ].join(" ")}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            }
            open={filterPanelOpen}
            onToggle={setFilterPanelOpen}
            values={filters}
            onApply={(v) => {
              setFilters(v);
              apply(v);
              setFilterPanelOpen(false);
            }}
            onClear={() => {
              handleReset();
              setFilterPanelOpen(false);
            }}
            defaultOpen={false}
            variant="cancelled"
          />

          <ListView filters={appliedFilters} />
        </div>
      </div>
  );
}

