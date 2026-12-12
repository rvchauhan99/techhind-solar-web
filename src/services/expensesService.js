import apiClient from "./apiClient";

const unwrap = (r) => r.data?.result ?? r.data?.data ?? r.data;
const BASE = "/expenses";

// Claims
export const listClaims = (params = {}) => apiClient.get(`${BASE}/claims`, { params }).then(unwrap);
export const exportClaims = (params = {}) =>
  apiClient
    .get(`${BASE}/claims`, { params: { ...params, export: "xlsx" }, responseType: "blob" })
    .then((r) => r.data);
export const getStats = () => apiClient.get(`${BASE}/stats`).then(unwrap);
export const getClaim = (id) => apiClient.get(`${BASE}/claims/${id}`).then(unwrap);
export const createClaim = (body) => apiClient.post(`${BASE}/claims`, body).then(unwrap);
export const updateClaim = (id, body) => apiClient.put(`${BASE}/claims/${id}`, body).then(unwrap);
export const submitClaim = (id) => apiClient.post(`${BASE}/claims/${id}/submit`, {}).then(unwrap);
export const cancelClaim = (id, body = {}) => apiClient.post(`${BASE}/claims/${id}/cancel`, body).then(unwrap);

// Lines and bills
export const addLine = (id, body) => apiClient.post(`${BASE}/claims/${id}/lines`, body).then(unwrap);
export const updateLine = (id, lineId, body) =>
  apiClient.put(`${BASE}/claims/${id}/lines/${lineId}`, body).then(unwrap);
export const deleteLine = (id, lineId) => apiClient.delete(`${BASE}/claims/${id}/lines/${lineId}`).then(unwrap);
export const addBills = (id, lineId, files) => {
  const form = new FormData();
  files.forEach((f) => form.append("files", f));
  return apiClient.post(`${BASE}/claims/${id}/lines/${lineId}/attachments`, form).then(unwrap);
};
export const deleteBill = (id, attachmentId) =>
  apiClient.delete(`${BASE}/claims/${id}/attachments/${attachmentId}`).then(unwrap);

// Approvals
export const listApprovals = (params = {}) => apiClient.get(`${BASE}/approvals`, { params }).then(unwrap);
export const decideClaim = (id, body) => apiClient.post(`${BASE}/claims/${id}/decide`, body).then(unwrap);
export const bulkDecide = (body) => apiClient.post(`${BASE}/claims/bulk-decide`, body).then(unwrap);

// Categories and limits
export const listCategories = (params = {}) => apiClient.get(`${BASE}/categories`, { params }).then(unwrap);
export const createCategory = (body) => apiClient.post(`${BASE}/categories`, body).then(unwrap);
export const updateCategory = (id, body) => apiClient.put(`${BASE}/categories/${id}`, body).then(unwrap);
export const deleteCategory = (id) => apiClient.delete(`${BASE}/categories/${id}`).then(unwrap);
export const listPolicies = (params = {}) => apiClient.get(`${BASE}/policies`, { params }).then(unwrap);
export const createPolicy = (body) => apiClient.post(`${BASE}/policies`, body).then(unwrap);
export const updatePolicy = (id, body) => apiClient.put(`${BASE}/policies/${id}`, body).then(unwrap);
export const deletePolicy = (id) => apiClient.delete(`${BASE}/policies/${id}`).then(unwrap);
export const resolvePolicy = (params) => apiClient.get(`${BASE}/policies/resolve`, { params }).then(unwrap);
