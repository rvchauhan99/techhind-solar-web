"use client";

import ProtectedRoute from "@/components/common/ProtectedRoute";
import B2bPaymentOutstandingPanel from "@/app/payment-outstanding/components/B2bPaymentOutstandingPanel";
import { usePageHeader } from "@/components/layout/nav/NavContext";

export default function B2bPaymentOutstandingPage() {
  // Title lives in the global top bar (breadcrumb).
  usePageHeader({ title: "B2B Payment Outstanding", subtitle: "Orders with balance due" });
  return (
    <ProtectedRoute>
      <div className="min-h-full bg-slate-50 text-slate-900">
        <div className="mx-auto max-w-[1440px] px-3 py-2 space-y-2">
          <B2bPaymentOutstandingPanel />
        </div>
      </div>
    </ProtectedRoute>
  );
}
