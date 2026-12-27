"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useListReturnNavigation } from "@/hooks/useListReturnNavigation";
import { toast } from "sonner";
import ProtectedRoute from "@/components/common/ProtectedRoute";
import AddEditPageShell from "@/components/common/AddEditPageShell";
import QuotationForm from "../components/QuotationForm";
import quotationService from "@/services/quotationService";

function AddQuotationContent() {
  const router = useRouter();
  const { goToList } = useListReturnNavigation("/quotation");
  const searchParams = useSearchParams();

  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [defaultValue, setDefaultValue] = useState({});

  useEffect(() => {
    const inquiryParam = searchParams.get("inquiry");
    if (inquiryParam) {
      try {
        const datas = JSON.parse(inquiryParam);
        setDefaultValue({
          customer_name: datas.customer_name,
          mobile_number: datas.mobile_number,
          company_name: datas.company_name,
          email: datas.email_id,
          address: datas.address,
          landmark_area: datas.landmark_area,
          district: datas.district,
          district_id: datas.district_id || "",
          taluka: datas.taluka,
          taluka_id: datas.taluka_id || "",
          pin_code: datas.pin_code,
          state_id: datas.state_id,
          city_id: datas.city_id,
          country: datas.country || "India",
          branch_id: datas.branch_id,
          order_type_id: datas.order_type_id,
          inquiry_id: datas.id,
          project_scheme_id: datas.project_scheme_id,
          inquiry_number: datas.inquiry_number,
        });
      } catch (e) {
        console.error("Failed to parse inquiry", e);
      }
    }
  }, [searchParams]);

  const handleSubmit = async (payload) => {
    setLoading(true);
    setServerError(null);
    try {
      const res = await quotationService.createQuotation(payload);
      const message =
        res?.data?.message ||
        res?.message ||
        "Quotation created successfully";
      toast.success(message);
      goToList();
    } catch (err) {
      setServerError(
        err.response?.data?.message ||
          err.message ||
          "Failed to create quotation"
      );
      const message =
        err.response?.data?.message ||
        err.message ||
        "Failed to create quotation";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ProtectedRoute>
      <AddEditPageShell title="Add New Quotation" listHref="/quotation" listLabel="Quotation">
        <QuotationForm
          defaultValues={defaultValue}
          onSubmit={handleSubmit}
          loading={loading}
          serverError={serverError}
          onClearServerError={() => setServerError(null)}
          onCancel={() => goToList()}
        />
      </AddEditPageShell>
    </ProtectedRoute>
  );
}

function LoadingFallback() {
  return (
    <div className="flex justify-center items-center min-h-[100vh]">
      <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );
}

export default function AddQuotation() {
  return (
    <ProtectedRoute>
      <Suspense fallback={<LoadingFallback />}>
        <AddQuotationContent />
      </Suspense>
    </ProtectedRoute>
  );
}
