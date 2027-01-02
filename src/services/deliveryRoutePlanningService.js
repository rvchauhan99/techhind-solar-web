import apiClient from "./apiClient";

/** Delivery route planning: plan the route first, then challans are made from the plan. */
const BASE = "/delivery-route-planning";
const unwrap = (r) => r.data?.result ?? r.data;

// Route optimisation waits on the road engine; allow more than the default request time.
const LONG = { timeout: 60000 };

export const getPlannerOptions = () => apiClient.get(`${BASE}/options`).then(unwrap);

/** params: { warehouse_id, q, priority, location: exact|approx|missing, include_planned, exclude_plan_id, plan_date } */
export const getCandidates = (params = {}) => apiClient.get(`${BASE}/candidates`, { params }).then(unwrap);

/**
 * body: { warehouse_id, order_ids[], method, vehicle_id?, capacity_panels?, plan_date,
 *         end_type: open|warehouse|custom, end_location?, manual_order?, plan_id?,
 *         settings: { start_time, service_min, speed_factor, day_end, fit_day } }
 */
export const optimizeRoute = (body) => apiClient.post(`${BASE}/optimize`, body, LONG).then(unwrap);
export const compareRoutes = (body) => apiClient.post(`${BASE}/compare`, body, LONG).then(unwrap);

export const listPlans = (params = {}) => apiClient.get(`${BASE}/plans`, { params }).then(unwrap);
export const getPlan = (id) => apiClient.get(`${BASE}/plans/${id}`).then(unwrap);
/** Same body as optimizeRoute, plus sequence (order ids in the accepted order), driver fields and remarks. */
export const createPlan = (body) => apiClient.post(`${BASE}/plans`, body, LONG).then(unwrap);
export const updatePlan = (id, body) => apiClient.put(`${BASE}/plans/${id}`, body, LONG).then(unwrap);
export const confirmPlan = (id) => apiClient.post(`${BASE}/plans/${id}/confirm`).then(unwrap);
export const cancelPlan = (id, reason) => apiClient.post(`${BASE}/plans/${id}/cancel`, { reason }).then(unwrap);

// Loading the vehicle and making one challan per order of a confirmed plan
export const getLoading = (id) => apiClient.get(`${BASE}/plans/${id}/loading`).then(unwrap);
/** body: { vehicle_id? | vehicle_no, driver_name, driver_mobile, transporter_name } */
export const updatePlanTransport = (id, body) => apiClient.put(`${BASE}/plans/${id}/transport`, body).then(unwrap);
export const saveLoadQuantity = (id, stopId, productId, qty) =>
    apiClient.put(`${BASE}/plans/${id}/stops/${stopId}/items`, { items: [{ product_id: productId, load_qty: qty }] }).then(unwrap);
/** → { added: [{ serial, product_name }], refused: [{ serial, message }], stop } */
export const scanSerials = (id, stopId, serials) => apiClient.post(`${BASE}/plans/${id}/stops/${stopId}/serials`, { serials }).then(unwrap);
export const removeScan = (id, stopId, scanId) => apiClient.delete(`${BASE}/plans/${id}/stops/${stopId}/serials/${scanId}`).then(unwrap);
export const removeStop = (id, stopId) => apiClient.post(`${BASE}/plans/${id}/stops/${stopId}/remove`).then(unwrap);
export const createStopChallan = (id, stopId, body = {}) => apiClient.post(`${BASE}/plans/${id}/stops/${stopId}/challan`, body, LONG).then(unwrap);
export const saveChallanTransport = (challanId, body) => apiClient.put(`/challan/${challanId}/transport`, body).then(unwrap);
/** what: loading-sheet | challans | all */
export const downloadPlanPdf = (id, what) =>
    apiClient.get(`${BASE}/plans/${id}/print/${what}`, { responseType: "blob", timeout: 120000 }).then((r) => ({
        blob: r.data,
        filename: (r.headers?.["content-disposition"] || "").match(/filename="?([^"]+)"?/i)?.[1] || `${what}.pdf`,
    }));

export const listVehicles = (params = {}) => apiClient.get(`${BASE}/vehicles`, { params }).then(unwrap);
export const createVehicle = (body) => apiClient.post(`${BASE}/vehicles`, body).then(unwrap);
export const updateVehicle = (id, body) => apiClient.put(`${BASE}/vehicles/${id}`, body).then(unwrap);
export const deleteVehicle = (id) => apiClient.delete(`${BASE}/vehicles/${id}`).then(unwrap);

/**
 * Google Maps driving links for a route. Google takes at most 9 stops between start and end,
 * so a long route is split into parts that each start where the previous part ended.
 */
export function googleMapsRouteLinks(start, stops, end = null) {
    const pts = [start, ...stops, ...(end ? [end] : [])].filter((p) => p && p.lat != null && p.lng != null);
    const fmt = (p) => `${Number(p.lat).toFixed(6)},${Number(p.lng).toFixed(6)}`;
    const links = [];
    const PER = 10; // origin + up to 9 waypoints … next part starts at the last point
    for (let i = 0; i < pts.length - 1; i += PER) {
        const part = pts.slice(i, i + PER + 1);
        if (part.length < 2) break;
        const origin = part[0];
        const destination = part[part.length - 1];
        const way = part.slice(1, -1);
        const params = new URLSearchParams({ api: "1", origin: fmt(origin), destination: fmt(destination), travelmode: "driving" });
        if (way.length) params.set("waypoints", way.map(fmt).join("|"));
        links.push({ from: i, to: i + part.length - 1, url: `https://www.google.com/maps/dir/?${params.toString()}` });
    }
    return links;
}

export const PRIORITY_COLORS = { high: "error", medium: "warning", low: "default" };
export const ACCURACY_LABEL = { exact: "Exact", village: "Village", pincode: "Pincode area" };
export const PLAN_STATUS_COLORS = { draft: "default", confirmed: "primary", dispatched: "info", completed: "success", cancelled: "error" };

export default {
    getPlannerOptions,
    getCandidates,
    optimizeRoute,
    compareRoutes,
    listPlans,
    getPlan,
    createPlan,
    updatePlan,
    confirmPlan,
    cancelPlan,
    getLoading,
    updatePlanTransport,
    saveLoadQuantity,
    scanSerials,
    removeScan,
    removeStop,
    createStopChallan,
    saveChallanTransport,
    downloadPlanPdf,
    listVehicles,
    createVehicle,
    updateVehicle,
    deleteVehicle,
    googleMapsRouteLinks,
};
