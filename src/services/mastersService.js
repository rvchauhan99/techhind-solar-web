import apiClient from './apiClient';

export const mastersList = (params) => apiClient.get('/masters/master-list', { params }).then((r) => r.data);

export const getList = (model, params = {}) => apiClient.get(`/masters/list/${model}`, { params }).then((r) => r.data);

export const getUserMaster = (id) => apiClient.get(`/user-master/${id}`).then((r) => r.data);

export const createUserMaster = (payload) => apiClient.post('/user-master/create', payload).then((r) => r.data);

export const updateUserMaster = (id, payload) => apiClient.put(`/user-master/${id}`, payload).then((r) => r.data);

export const deleteUserMaster = (id) => apiClient.delete(`/user-master/${id}`).then((r) => r.data);

export const deleteMaster = (id, model) => {
  const encodedModel = encodeURIComponent(model);
  return apiClient.delete(`/masters/${id}?model=${encodedModel}`).then((r) => r.data);
};

export const restoreMaster = (id, model) => {
  const encodedModel = encodeURIComponent(model);
  return apiClient.post(`/masters/${id}/restore?model=${encodedModel}`).then((r) => r.data);
};

export const createMaster = (payload, model, file = null) => {
  if (file) {
    const formData = new FormData();
    formData.append('file', file);
    Object.keys(payload).forEach(key => {
      if (key !== 'file_path') {
        formData.append(key, payload[key]);
      }
    });
    return apiClient.post(`/masters/create?model=${model}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }).then((r) => r.data);
  }
  return apiClient.post(`/masters/create?model=${model}`, payload).then((r) => r.data);
};

export const getMasterById = (id, model) => apiClient.get(`/masters/${id}`, { params: { model } }).then((r) => r.data);

/** What saving a commission entry stage would add: { count, orders, amount, role_label, stage }. */
export const previewCommissionEntryStage = (configKey, configValue) =>
  apiClient
    .get("/masters/commission-entry-stage/preview", { params: { config_key: configKey, config_value: configValue } })
    .then((r) => r.data?.result ?? null);

export const updateMaster = (id, payload, model, file = null) => {
  if (file) {
    const formData = new FormData();
    formData.append('file', file);
    Object.keys(payload).forEach(key => {
      if (key !== 'file_path') {
        formData.append(key, payload[key]);
      }
    });
    return apiClient.put(`/masters/${id}?model=${model}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    }).then((r) => r.data);
  }
  return apiClient.put(`/masters/${id}?model=${model}`, payload).then((r) => r.data);
};

export const getReferenceOptions = (model, params = {}) => {
  const searchParams = new URLSearchParams({ model, ...params });
  return apiClient.get(`/masters/reference-options?${searchParams.toString()}`).then((r) => r.data);
};

const REFERENCE_OPTION_PARAMS = ['q', 'limit', 'status', 'status_in', 'id', 'visibility'];

/**
 * Fetch reference options with search and limit (for async/API-backed selects).
 * @param {string} model - Master model name (e.g. 'user.model')
 * @param {{ q?: string, limit?: number, status?: string, reason_type?: string, is_active?: boolean, [k: string]: any }} params - q: search term; limit: max results (default 20); status/reason_type/is_active etc. as filters
 * @returns {Promise<Array>} - Array of option objects { id, label, value, reason, ... }
 */
export const getReferenceOptionsSearch = (model, params = {}) => {
  const { q = '', limit = 20, status, status_in, id, visibility } = params;
  const searchParams = { model };
  if (q != null && String(q).trim() !== '') searchParams.q = String(q).trim();
  if (limit != null) searchParams.limit = limit;
  if (status != null && status !== '') searchParams.status = status;
  if (status_in != null && status_in !== '') searchParams.status_in = status_in;
  if (id != null && id !== '') searchParams.id = id;
  if (visibility != null && visibility !== '') searchParams.visibility = visibility;
  Object.keys(params).forEach((key) => {
    if (REFERENCE_OPTION_PARAMS.includes(key) || params[key] == null || params[key] === '') return;
    searchParams[key] = params[key];
  });
  const urlParams = new URLSearchParams(searchParams);
  return apiClient
    .get(`/masters/reference-options?${urlParams.toString()}`)
    .then((r) => r.data?.result ?? r.data?.data ?? r.data ?? []);
};

/**
 * Reference options for list/report filters — includes active and soft-deleted masters.
 */
export const getReferenceOptionsForFilter = (model, params = {}) =>
  getReferenceOptionsSearch(model, { ...params, visibility: 'all' });

/**
 * Fetch a single reference option by id (for resolving default selection display).
 * @param {string} model - Master model name (e.g. 'user.model')
 * @param {string|number} id - Option id
 * @returns {Promise<Object|null>} - Single option object { id, label, value, ... } or null
 */
export const getReferenceOptionById = (model, id) => {
  if (id == null || id === '') return Promise.resolve(null);
  const params = { model, id };
  const searchParams = new URLSearchParams(params);
  return apiClient
    .get(`/masters/reference-options?${searchParams.toString()}`)
    .then((r) => {
      const options = r.data?.result ?? r.data?.data ?? r.data ?? [];
      const arr = Array.isArray(options) ? options : [];
      return arr[0] ?? null;
    });
};

export const getConstants = () => apiClient.get(`/masters/constants`).then((r) => r.data);

export const getDefaultState = () => apiClient.get(`/masters/state/default`).then((r) => r.data);

export const getDefaultBranch = () => apiClient.get(`/masters/branch/default`).then((r) => r.data);

export const downloadSampleCsv = async (model) => {
  const res = await apiClient.get(`/masters/sample-file?model=${encodeURIComponent(model)}`, {
    responseType: 'blob',
  });
  return res.data; // Blob
};

/** Params align with masters list endpoint (visibility, q, column filters, sortBy, sortOrder). */
export const exportMasterCsv = async (model, params = {}) => {
  const qp = new URLSearchParams();
  qp.set('model', model);
  Object.entries(params).forEach(([k, v]) => {
    if (v === '' || v === null || v === undefined) return;
    qp.set(k, String(v));
  });
  const res = await apiClient.get(`/masters/export-csv?${qp.toString()}`, {
    responseType: 'blob',
  });
  const truncated =
    res.headers['x-export-truncated'] === 'true' ||
    res.headers['X-Export-Truncated'] === 'true';
  return { blob: res.data, truncated };
};

export const uploadMasterCsv = async (model, file) => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await apiClient.post(`/masters/upload?model=${encodeURIComponent(model)}`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    responseType: 'blob', // Expect CSV file response
  });
  
  // Extract summary from response header (headers are usually lowercase in axios)
  let summary = null;
  const summaryHeader = res.headers['x-upload-summary'] || res.headers['X-Upload-Summary'] || res.headers.get?.('x-upload-summary');
  
  if (summaryHeader) {
    try {
      summary = typeof summaryHeader === 'string' ? JSON.parse(summaryHeader) : summaryHeader;
    } catch (e) {
      console.error('Failed to parse upload summary:', e);
    }
  }
  
  // Extract filename from content-disposition header
  let filename = `${model}-upload-result.csv`;
  const contentDisposition = res.headers['content-disposition'] || res.headers['Content-Disposition'];
  if (contentDisposition) {
    const filenameMatch = contentDisposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
    if (filenameMatch && filenameMatch[1]) {
      filename = filenameMatch[1].replace(/['"]/g, '');
    }
  }
  
  return {
    csvBlob: res.data, // The CSV file as blob
    summary: summary, // { inserted, failed, total }
    filename: filename
  };
};

/** Get signed URL for master file (bucket). Returns url string. */
export const getFileUrl = (model, id) =>
  apiClient.get(`/masters/${id}/file-url`, { params: { model } }).then((r) => r.data?.result?.url ?? r.data?.url ?? null);

/** Remove (delete) a master file and clear its field. */
export const removeMasterFile = (model, id, field) =>
  apiClient.delete(`/masters/${id}/file`, { params: { model, field } }).then((r) => r.data);

export default { mastersList, getList, getUserMaster, createUserMaster, updateUserMaster, deleteUserMaster, deleteMaster, restoreMaster, createMaster, getMasterById, updateMaster, previewCommissionEntryStage, getReferenceOptions, getReferenceOptionsSearch, getReferenceOptionsForFilter, getReferenceOptionById, getConstants, getDefaultState, getDefaultBranch, downloadSampleCsv, exportMasterCsv, uploadMasterCsv, getFileUrl, removeMasterFile };

// ── Location hierarchy: State → District → Taluka → Village → Pincode ──

/** Pincodes of a village (city_id), else of a taluka / district. Returns [{ id, pincode }]. */
export const getLocationPincodes = (params = {}) => {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''));
  return apiClient
    .get('/masters/location/pincodes', { params: clean })
    .then((r) => r.data?.result ?? []);
};

/** What a pincode tells us: { found, state_id, district_id, talukas[], villages[] }. */
export const lookupPincode = (pincode) =>
  apiClient.get(`/masters/location/by-pincode/${encodeURIComponent(pincode)}`).then((r) => r.data?.result ?? null);

/** Import a government LGD village-directory CSV (.csv or .csv.gz). */
export const uploadLocationHierarchy = (file) => {
  const formData = new FormData();
  formData.append('file', file);
  return apiClient
    .post('/masters/location-hierarchy/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 600000 })
    .then((r) => r.data);
};

export const downloadLocationHierarchySample = () =>
  apiClient.get('/masters/location-hierarchy/sample-file', { responseType: 'blob' }).then((r) => r.data);

/** Merge a duplicate district / taluka into another (records follow). */
export const mergeLocation = (payload) => apiClient.post('/masters/location/merge', payload).then((r) => r.data);
