"use client";

import ProtectedRoute from "@/components/common/ProtectedRoute";
import { usePageHeader } from "@/components/layout/nav/NavContext";
import ListView from "./ListView";

// Title lives in the global top bar (breadcrumb); the page starts with its data.
export default function ConfirmedOrderPage() {
  usePageHeader({ title: "Confirmed Orders" });
  return (
    <ProtectedRoute>
      <ListView />
    </ProtectedRoute>
  );
}
