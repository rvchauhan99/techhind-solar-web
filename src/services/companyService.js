import apiClient from "./apiClient";

export const getCompanyProfile = () =>
  apiClient.get("/company/profile").then((r) => r.data);

export const updateCompanyProfile = (payload) =>
  apiClient.put("/company/profile", payload).then((r) => r.data);

/** The company's own outgoing mail account. The password is never returned, only has_password. */
export const getMailSettings = () =>
  apiClient.get("/company/mail-settings").then((r) => r.data);

export const saveMailSettings = (payload) =>
  apiClient.put("/company/mail-settings", payload).then((r) => r.data);

/** Sends one test email with the given settings; nothing is saved. */
export const sendTestMail = (payload) =>
  apiClient.post("/company/mail-settings/test", payload).then((r) => r.data);

/** Whether video interviews get a Google Meet link by themselves. */
export const getGoogleStatus = () => apiClient.get("/google/calendar").then((r) => r.data);

/** The company's own Google client and connected account. The secret is never returned, only has_secret. */
export const getGoogleSettings = () => apiClient.get("/google/calendar/settings").then((r) => r.data);

/** An empty client_id removes the Google setup. */
export const saveGoogleSettings = (payload) => apiClient.put("/google/calendar/settings", payload).then((r) => r.data);

export const getGoogleConnectUrl = () => apiClient.get("/google/calendar/connect-url").then((r) => r.data);

export const connectGoogle = (payload) => apiClient.post("/google/calendar", payload).then((r) => r.data);

export const disconnectGoogle = () => apiClient.delete("/google/calendar").then((r) => r.data);

/**
 * Bank accounts follow the top-bar selected branch (accounts without a branch always show).
 * Pass { allBranches: true } on admin screens to list every account.
 */
export const listBankAccounts = ({ allBranches = false } = {}) =>
  apiClient
    .get("/company/bank-accounts", { params: allBranches ? { ignore_selected_branch: 1 } : {} })
    .then((r) => r.data);

export const createBankAccount = (payload) =>
  apiClient.post("/company/bank-accounts", payload).then((r) => r.data);

export const updateBankAccount = (id, payload) =>
  apiClient.put(`/company/bank-accounts/${id}`, payload).then((r) => r.data);

export const deleteBankAccount = (id) =>
  apiClient.delete(`/company/bank-accounts/${id}`).then((r) => r.data);

/**
 * Company branches. Follows the top-bar selected branch; pass { ignore_selected_branch: 1 }
 * (or use listAllBranches) on admin / assignment screens that must list every branch.
 */
export const listBranches = (params = {}) =>
  apiClient.get("/company/branches", { params }).then((r) => r.data);

/** Every company branch, ignoring the top-bar selection (admin / assignment screens). */
export const listAllBranches = () => listBranches({ ignore_selected_branch: 1 });

/** Branches assigned to the current user (union membership). */
export const listMyBranches = () =>
  apiClient.get("/company/branches", { params: { mine: 1 } }).then((r) => r.data);

/**
 * Branch picker options: full company list for SuperAdmin;
 * otherwise union of assigned branches (same envelope as list visibility).
 */
export const listBranchesForPicker = ({ isSuperAdmin } = {}) => {
  if (isSuperAdmin) return listBranches();
  return listMyBranches();
};

export const getDefaultBranch = () =>
  apiClient.get("/company/branches/default").then((r) => r.data);

export const createBranch = (payload) =>
  apiClient.post("/company/branches", payload).then((r) => r.data);

export const updateBranch = (id, payload) =>
  apiClient.put(`/company/branches/${id}`, payload).then((r) => r.data);

export const deleteBranch = (id) =>
  apiClient.delete(`/company/branches/${id}`).then((r) => r.data);

export const getBranchManagers = (branchId) =>
  apiClient.get(`/company/branches/${branchId}/managers`).then((r) => r.data);

export const setBranchManagers = (branchId, userIds) =>
  apiClient.put(`/company/branches/${branchId}/managers`, { user_ids: userIds }).then((r) => r.data);

/** HR managers: the users who give the HR approval (L2) for the employees of a branch. */
export const getBranchHrManagers = (branchId) =>
  apiClient.get(`/company/branches/${branchId}/hr-managers`).then((r) => r.data);

export const setBranchHrManagers = (branchId, userIds) =>
  apiClient.put(`/company/branches/${branchId}/hr-managers`, { user_ids: userIds }).then((r) => r.data);

export const getBranchInstallationManagers = (branchId) =>
  apiClient.get(`/company/branches/${branchId}/installation-managers`).then((r) => r.data);

export const setBranchInstallationManagers = (branchId, managers) =>
  apiClient.put(`/company/branches/${branchId}/installation-managers`, { managers }).then((r) => r.data);

/**
 * Warehouses. Follows the top-bar selected branch; options.allBranches lists every warehouse
 * (admin screens, stock transfer "to"). options.mine limits to the user's assigned branches.
 */
export const listWarehouses = (companyId = null, options = {}) => {
  const params = companyId ? { company_id: companyId } : {};
  if (options.mine) params.mine = 1;
  if (options.allBranches) params.ignore_selected_branch = 1;
  return apiClient.get("/company/warehouses", { params }).then((r) => r.data);
};

/** Warehouses under the current user's assigned branches. */
export const listMyWarehouses = (companyId = null) =>
  listWarehouses(companyId, { mine: true });

/**
 * Warehouse picker options: full list for SuperAdmin;
 * otherwise warehouses under assigned branches.
 */
export const listWarehousesForPicker = (
  companyId = null,
  { isSuperAdmin } = {}
) => {
  if (isSuperAdmin) return listWarehouses(companyId);
  return listMyWarehouses(companyId);
};

export const getManagedWarehouses = (capability) =>
  apiClient
    .get("/company/warehouses/managed", { params: capability ? { capability } : undefined })
    .then((r) => r.data);

export const createWarehouse = (payload) =>
  apiClient.post("/company/warehouses", payload).then((r) => r.data);

export const updateWarehouse = (id, payload) =>
  apiClient.put(`/company/warehouses/${id}`, payload).then((r) => r.data);

export const deleteWarehouse = (id) =>
  apiClient.delete(`/company/warehouses/${id}`).then((r) => r.data);

export const getWarehouseManagers = (warehouseId) =>
  apiClient.get(`/company/warehouses/${warehouseId}/managers`).then((r) => r.data);

export const setWarehouseManagers = (warehouseId, managers) =>
  apiClient.put(`/company/warehouses/${warehouseId}/managers`, { managers }).then((r) => r.data);

export const uploadCompanyImage = (imageType, file) => {
  const formData = new FormData();
  formData.append("image", file);
  formData.append("imageType", imageType);
  return apiClient
    .post("/company/images/upload", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then((r) => r.data);
};

export const deleteCompanyImage = (imageType) =>
  apiClient
    .post("/company/images/delete", { imageType })
    .then((r) => r.data);

/** Get signed URL for company image (bucket). Returns url string. */
export const getImageUrl = (imageType) =>
  apiClient
    .get(`/company/images/${imageType}/url`)
    .then((r) => r.data?.result?.url ?? r.data?.url ?? null);

export default {
  getCompanyProfile,
  updateCompanyProfile,
  getMailSettings,
  saveMailSettings,
  sendTestMail,
  getGoogleStatus,
  getGoogleSettings,
  saveGoogleSettings,
  getGoogleConnectUrl,
  connectGoogle,
  disconnectGoogle,
  listBankAccounts,
  createBankAccount,
  updateBankAccount,
  deleteBankAccount,
  listBranches,
  listAllBranches,
  listMyBranches,
  listBranchesForPicker,
  getDefaultBranch,
  createBranch,
  updateBranch,
  deleteBranch,
  getBranchManagers,
  setBranchManagers,
  getBranchHrManagers,
  setBranchHrManagers,
  getBranchInstallationManagers,
  setBranchInstallationManagers,
  listWarehouses,
  listMyWarehouses,
  listWarehousesForPicker,
  getManagedWarehouses,
  createWarehouse,
  updateWarehouse,
  deleteWarehouse,
  getWarehouseManagers,
  setWarehouseManagers,
  uploadCompanyImage,
  deleteCompanyImage,
  getImageUrl,
};

