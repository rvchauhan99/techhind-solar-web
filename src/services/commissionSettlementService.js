import apiClient from "./apiClient";

const base = "/commission-settlements";

export const listPendingLedger = (params) =>
  apiClient.get(`${base}/ledger/pending`, { params }).then((r) => r.data);

export const listUnsettledLedger = (params) =>
  apiClient.get(`${base}/ledger/unsettled`, { params }).then((r) => r.data);

export const listMissingEntries = (scope) =>
  apiClient.get(`${base}/ledger/missing`, { params: { scope } }).then((r) => r.data?.result ?? null);

export const addMissingEntries = (scope, entries) =>
  apiClient.post(`${base}/ledger/missing`, { scope, entries }).then((r) => r.data?.result ?? null);

export const listApprovedLedger = (params) =>
  apiClient.get(`${base}/ledger/approved`, { params }).then((r) => r.data);

export const getApprovedLedgerSummary = (params) =>
  apiClient.get(`${base}/ledger/approved/summary`, { params }).then((r) => r.data);

export const previewPayout = (payload) =>
  apiClient.post(`${base}/payout/preview`, payload).then((r) => r.data);

export const createPayout = (payload) =>
  apiClient.post(`${base}/payout`, payload).then((r) => r.data);

export const createPayoutRequest = createPayout;

export const listPayoutRequests = (params) =>
  apiClient.get(`${base}/payout`, { params }).then((r) => r.data);

export const getPayoutRequestById = (id) =>
  apiClient.get(`${base}/payout/${id}`).then((r) => r.data);

export const approvePayoutRequest = (id, payload) =>
  apiClient.post(`${base}/payout/${id}/approve`, payload || {}).then((r) => r.data);

export const rejectPayoutRequest = (id, payload) =>
  apiClient.post(`${base}/payout/${id}/reject`, payload || {}).then((r) => r.data);

export const confirmPayoutPayment = (id, payload) =>
  apiClient.post(`${base}/payout/${id}/confirm-payment`, payload || {}).then((r) => r.data);

export const downloadPayoutVoucher = (id) =>
  apiClient
    .get(`${base}/payout/${id}/voucher`, { responseType: "blob" })
    .then((r) => r.data);

export const getCommissionDashboardSummary = (params) =>
  apiClient.get(`${base}/ledger/dashboard-summary`, { params }).then((r) => r.data);

export const adjustCommissionLedgerEntry = (id, payload) =>
  apiClient.patch(`${base}/ledger/${id}/adjustment`, payload).then((r) => r.data);

export const previewCommissionSettlement = (payload) =>
  apiClient.post(`${base}/preview`, payload).then((r) => r.data);

export const createCommissionSettlement = (payload) =>
  apiClient.post(base, payload).then((r) => r.data);

export const listCommissionSettlements = (params) =>
  apiClient.get(base, { params }).then((r) => r.data);

export const getCommissionSettlementById = (id) =>
  apiClient.get(`${base}/${id}`).then((r) => r.data);

export const approveCommissionSettlement = (id, payload) =>
  apiClient.post(`${base}/${id}/approve`, payload || {}).then((r) => r.data);

export const rejectCommissionSettlement = (id, payload) =>
  apiClient.post(`${base}/${id}/reject`, payload || {}).then((r) => r.data);

export const listSettledHistoryLines = (params) =>
  apiClient.get(`${base}/history/lines`, { params }).then((r) => r.data);

export const listSettledHistoryByOrder = (params) =>
  apiClient.get(`${base}/history/by-order`, { params }).then((r) => r.data);

export const getSettledHistoryDashboard = (params) =>
  apiClient.get(`${base}/history/dashboard`, { params }).then((r) => r.data);

export const downloadSettledLedgerCsv = (params) =>
  apiClient
    .get(`${base}/history/export/user-ledger`, { params, responseType: "blob" })
    .then((r) => r.data);

export const getCommissionLedgerReport = (params) =>
  apiClient.get(`${base}/ledger/report`, { params }).then((r) => r.data);

export const downloadCommissionLedgerReportCsv = (params) =>
  apiClient
    .get(`${base}/ledger/report/export`, { params, responseType: "blob" })
    .then((r) => r.data);

export default {
  listPendingLedger,
  listUnsettledLedger,
  listMissingEntries,
  addMissingEntries,
  listApprovedLedger,
  getApprovedLedgerSummary,
  previewPayout,
  createPayout,
  createPayoutRequest,
  listPayoutRequests,
  getPayoutRequestById,
  approvePayoutRequest,
  rejectPayoutRequest,
  confirmPayoutPayment,
  downloadPayoutVoucher,
  getCommissionDashboardSummary,
  adjustCommissionLedgerEntry,
  previewCommissionSettlement,
  createCommissionSettlement,
  listCommissionSettlements,
  getCommissionSettlementById,
  approveCommissionSettlement,
  rejectCommissionSettlement,
  listSettledHistoryLines,
  listSettledHistoryByOrder,
  getSettledHistoryDashboard,
  downloadSettledLedgerCsv,
  getCommissionLedgerReport,
  downloadCommissionLedgerReportCsv,
};
