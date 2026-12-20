import apiClient from "./apiClient";

/** Delivery site location of an order (route planning). */
export const getDeliveryLocation = (orderId) =>
    apiClient.get(`/order/${orderId}/delivery-location`).then((r) => r.data?.result ?? r.data);

/**
 * body, one of:
 *   { use_site_visit: true }
 *   { input: "<Google Maps link | lat, lng>" }
 *   { latitude, longitude, source: "map_pin" }
 */
export const setDeliveryLocation = (orderId, body) =>
    apiClient.put(`/order/${orderId}/delivery-location`, body).then((r) => r.data?.result ?? r.data);

export const clearDeliveryLocation = (orderId) =>
    apiClient.delete(`/order/${orderId}/delivery-location`).then((r) => r.data?.result ?? r.data);

export const googleMapsPointUrl = (lat, lng) =>
    `https://www.google.com/maps/search/?api=1&query=${Number(lat).toFixed(6)},${Number(lng).toFixed(6)}`;

export default { getDeliveryLocation, setDeliveryLocation, clearDeliveryLocation, googleMapsPointUrl };
