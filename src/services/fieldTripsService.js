import apiClient from "./apiClient"

const unwrap = (r) => r.data?.result ?? r.data?.data ?? r.data

export const listTrips = (params = {}) =>
  apiClient.get("/field-trips", { params }).then(unwrap)

export const listRunning = () =>
  apiClient.get("/field-trips/running").then(unwrap)

export const getTrip = (id) =>
  apiClient.get(`/field-trips/${id}`).then(unwrap)

export const getTripPings = (id, params = {}) =>
  apiClient.get(`/field-trips/${id}/pings`, { params }).then(unwrap)

export const getOdometerPhotoUrl = (id, which) =>
  apiClient
    .get(`/field-trips/${id}/odometer-photo`, { params: { which } })
    .then(unwrap)

export const approveExpense = (id, body = {}) =>
  apiClient.post(`/field-trips/${id}/expense/approve`, body).then(unwrap)

export const rejectExpense = (id, body = {}) =>
  apiClient.post(`/field-trips/${id}/expense/reject`, body).then(unwrap)

export const exportTrips = (params = {}) =>
  apiClient
    .get("/field-trips/export", { params, responseType: "blob" })
    .then((r) => r.data)

// Trip Settings (₹/km per travel mode, km basis, distance tolerance)
export const getSettings = () =>
  apiClient.get("/field-trips/settings").then(unwrap)

export const updateSettings = (body = {}) =>
  apiClient.put("/field-trips/settings", body).then(unwrap)

export const createRate = (body = {}) =>
  apiClient.post("/field-trips/settings/rates", body).then(unwrap)

export const deleteRate = (id) =>
  apiClient.delete(`/field-trips/settings/rates/${id}`).then(unwrap)

// Field Trip Report
export const getReport = (params = {}) =>
  apiClient.get("/field-trips/report", { params }).then(unwrap)

export const getReportFilterOptions = () =>
  apiClient.get("/field-trips/report/filter-options").then(unwrap)

export const exportReport = (params = {}) =>
  apiClient
    .get("/field-trips/report/export", { params, responseType: "blob" })
    .then((r) => r.data)

const fieldTripsService = {
  listTrips,
  listRunning,
  getTrip,
  getTripPings,
  getOdometerPhotoUrl,
  approveExpense,
  rejectExpense,
  exportTrips,
  getSettings,
  updateSettings,
  createRate,
  deleteRate,
  getReport,
  getReportFilterOptions,
  exportReport,
}

export default fieldTripsService
