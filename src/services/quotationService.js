import apiClient from "./apiClient";

export const getQuotations = (params = {}) =>
    apiClient.get("/quotation", { params }).then((r) => r.data);

export const exportQuotations = (params = {}) =>
    apiClient.get("/quotation/export", { params, responseType: "blob" }).then((r) => r.data);

export const createQuotation = (payload) =>
    apiClient.post("/quotation", payload).then((r) => r.data);

export const getQuotationById = (id) =>
    apiClient.get(`/quotation/${id}`).then((r) => r.data);

export const updateQuotation = (id, payload) =>
    apiClient.put(`/quotation/${id}`, payload).then((r) => r.data);

export const deleteQuotation = (id) =>
    apiClient.delete(`/quotation/${id}`).then((r) => r.data);

export const approveQuotation = (id) =>
    apiClient.put(`/quotation/${id}/approve`).then((r) => r.data);

export const unapproveQuotation = (id) =>
    apiClient.put(`/quotation/${id}/unapprove`).then((r) => r.data);

export const managerApproveQuotation = (id, payload = {}) =>
    apiClient.put(`/quotation/${id}/manager-approve`, payload).then((r) => r.data);

export const managerRejectQuotation = (id, payload = {}) =>
    apiClient.put(`/quotation/${id}/manager-reject`, payload).then((r) => r.data);

/** @param {number|string} [inquiryId] a company can limit project options to inquiries with a channel partner */
export const getAllProjectPrices = (schemeId, stateId, orderTypeId, inquiryId) =>
    apiClient
        .post("/quotation/project-price", { schemeId, stateId, orderTypeId, inquiryId: inquiryId || null })
        .then((r) => r.data);

export const getProjectPriceBomDetails = (payload) =>
    apiClient.post(`/quotation/project-price-bom-details`, payload).then((r) => r.data);

export const getAllProductMakes = () =>
    apiClient.get("/quotation/product-make").then((r) => r.data);

export const getNextQuotationNumber = () =>
    apiClient.get("/quotation/next-quotation-number").then((r) => r.data);

export const getAllProducts = () =>
    apiClient.get("/quotation/products").then((r) => r.data);

export const getExtraMaterialPrices = (payload) =>
    apiClient.post("/quotation/extra-material-prices", payload).then((r) => r.data);

export const getQuotationCountByInquiry = (inquiry_id) =>
    apiClient.get("/quotation/quotation-count-by-inquiry", { params: { inquiry_id } }).then((r) => r.data);

/** Quotation PDFs are a few MB and come from cloud storage, so they can take longer than the default 30 s limit. */
const PDF_TIMEOUT_MS = 120000;

export const pdfGenerate = (id, params = {}) =>
    apiClient.get(`/quotation/${id}/pdf`, { params, responseType: "blob", timeout: PDF_TIMEOUT_MS }).then((r) => r.data);

/** @param {{ template_id?: number|null }} [opts] - optional Template Master id (null = quotation's own template) */
export const createPdfJob = (id, opts = {}) =>
    apiClient
        .post(`/quotation/${id}/pdf/jobs`, opts && opts.template_id ? { template_id: opts.template_id } : undefined, { timeout: PDF_TIMEOUT_MS })
        .then((r) => r.data);

export const getPdfJobStatus = (jobId) =>
    apiClient.get(`/quotation/pdf/jobs/${jobId}`).then((r) => r.data);

export const downloadPdfJob = (jobId, params = {}) =>
    apiClient.get(`/quotation/pdf/jobs/${jobId}/download`, { params, responseType: "blob", timeout: PDF_TIMEOUT_MS }).then((r) => r.data);

export const getPdfStatus = () =>
    apiClient.get("/quotation/pdf/status").then((r) => r.data);

export default {
    getQuotations,
    exportQuotations,
    createQuotation,
    getQuotationById,
    updateQuotation,
    deleteQuotation,
    approveQuotation,
    unapproveQuotation,
    managerApproveQuotation,
    managerRejectQuotation,
    getAllProjectPrices,
    getProjectPriceBomDetails,
    getAllProductMakes,
    getNextQuotationNumber,
    getAllProducts,
    getExtraMaterialPrices,
    getQuotationCountByInquiry,
    pdfGenerate,
    createPdfJob,
    getPdfJobStatus,
    downloadPdfJob,
    getPdfStatus
};

/** Base price feature flag (platform config `quotation.base_price.enabled`). Auth only, no module permission. */
export const getBasePriceConfig = () =>
    apiClient.get("/quotation/base-price-config").then((r) => r.data);
