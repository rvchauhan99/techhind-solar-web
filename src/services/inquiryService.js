import apiClient from "./apiClient";
import { normalizePagedResponse } from "@/utils/pagedResponse";

export const getInquiries = (params = {}) =>
  apiClient.get("/inquiry", { params }).then((r) => r.data);

/** Paged list helper for Kanban columns: `{ items, total, pages, meta }` (meta may carry `total_capacity`). */
export const getInquiriesPage = async (params = {}) => {
  const res = await getInquiries(params);
  return normalizePagedResponse(res, params.limit);
};

export const exportInquiries = (params = {}) =>
  apiClient.get("/inquiry/export", { params, responseType: "blob" }).then((r) => r.data);

export const createInquiry = (payload) =>
  apiClient.post("/inquiry", payload).then((r) => r.data);

export const getInquiryById = (id) =>
  apiClient.get(`/inquiry/${id}`).then((r) => r.data);

export const updateInquiry = (id, payload) =>
  apiClient.put(`/inquiry/${id}`, payload).then((r) => r.data);

export const assignInquiries = (payload) =>
  apiClient.post("/inquiry/assign", payload).then((r) => r.data);

export const downloadInquiryImportSample = () =>
  apiClient.get("/inquiry/import/sample", { responseType: "blob" }).then((r) => r.data);

export const uploadInquiryCsv = (file) => {
  const formData = new FormData();
  formData.append("file", file);
  return apiClient
    .post("/inquiry/import/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);
};

export const getInquirySummary = (params = {}) =>
  apiClient.get("/inquiry/reports/summary", { params }).then((r) => r.data);

export default {
  getInquiries,
  getInquiriesPage,
  exportInquiries,
  createInquiry,
  getInquiryById,
  updateInquiry,
  assignInquiries,
  downloadInquiryImportSample,
  uploadInquiryCsv,
  getInquirySummary,
};


