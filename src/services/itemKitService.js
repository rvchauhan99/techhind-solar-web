import apiClient from "./apiClient";

export const getItemKits = (params = {}) => apiClient.get("/item-kit", { params }).then((r) => r.data);

export const searchItemKits = async ({ q = "", limit = 20 } = {}) => {
  const response = await getItemKits({ q, limit, page: 1, visibility: "active" });
  const result = response?.result || response;
  return Array.isArray(result?.data) ? result.data : [];
};

/** True when the company has at least one Item Kit. Without any, Bill of Material shows nothing about them. */
export const hasItemKits = async () => (await searchItemKits({ limit: 1 })).length > 0;

export const exportItemKits = (params = {}) =>
  apiClient.get("/item-kit/export", { params, responseType: "blob" }).then((r) => r.data);

export const getItemKitById = (id) => apiClient.get(`/item-kit/${id}`).then((r) => r.data?.result || r.data);

export const createItemKit = (payload) => apiClient.post("/item-kit", payload).then((r) => r.data);

/** What `items` would change in the linked BOMs; without `items`, what the saved Item Kit would change. */
export const previewItemKitUpdate = ({ id, items }) =>
  apiClient.post("/item-kit/preview-update", { id, items }).then((r) => r.data?.result || r.data);

export const updateItemKit = (id, payload) => apiClient.put(`/item-kit/${id}`, payload).then((r) => r.data);

export const deleteItemKit = (id) => apiClient.delete(`/item-kit/${id}`).then((r) => r.data);

export default {
  getItemKits,
  searchItemKits,
  hasItemKits,
  exportItemKits,
  getItemKitById,
  createItemKit,
  previewItemKitUpdate,
  updateItemKit,
  deleteItemKit,
};
