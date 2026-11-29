"use client";

import { useState } from "react";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import Container from "@/components/container";
import { Box, Typography } from "@mui/material";
import { PAGE_PADDING } from "@/utils/formConstants";
import MarketingLeadForm from "../components/MarketingLeadForm";
import marketingLeadsService from "@/services/marketingLeadsService";
import { toastError, toastSuccess } from "@/utils/toast";

import { usePageHeader } from "@/components/layout/nav/NavContext";
export default function AddMarketingLeadPage() {
  // Title lives in the global top bar (breadcrumb).
  usePageHeader({ title: "Add Marketing Lead" });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (values) => {
    setSaving(true);
    try {
      await marketingLeadsService.createMarketingLead(values);
      toastSuccess("Lead created successfully");
      window.location.href = "/marketing-leads";
    } catch (err) {
      const msg =
        err?.response?.data?.message || err?.message || "Failed to create lead";
      toastError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ProtectedRoute>
      <div className="min-h-full bg-gradient-to-b from-muted/30 to-transparent">
        <Container className="pt-2">
          <Box sx={{ p: PAGE_PADDING }}>
            <MarketingLeadForm onSubmit={handleSubmit} loading={saving} />
          </Box>
        </Container>
      </div>
    </ProtectedRoute>
  );
}

