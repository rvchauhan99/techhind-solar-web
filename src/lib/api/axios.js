// src/lib/api/axios.js - Global Axios instance for backend API calls
import axios from "axios";
import {
  getAccessToken,
  getRefreshToken,
  setTokens,
  clearTokens,
  getStoredProfile,
} from "@/lib/authStorage";
import { getSelectedBranchId } from "@/lib/selectedBranchStorage";
import {
  getAllowedRoutes,
  isBorrowedLookup,
  isPathAllowedByRoutes,
  normalizePath,
} from "@/lib/permissionUtils";

let refreshPromise = null;

const MISSING_API_BASE_URL_MSG =
  "[axios] NEXT_PUBLIC_API_BASE_URL is required. Add it to .env / Vercel env (e.g. NEXT_PUBLIC_API_BASE_URL=https://api.example.com/api) and rebuild.";

function getApiBaseUrl() {
  const url = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!url || typeof url !== "string" || url.trim() === "") {
    throw new Error(MISSING_API_BASE_URL_MSG);
  }
  return url.trim();
}

// Do not throw at module load — Next.js prerender (e.g. /_not-found) imports
// this via root layout. Validate when a request actually runs.
const baseURL =
  typeof process.env.NEXT_PUBLIC_API_BASE_URL === "string"
    ? process.env.NEXT_PUBLIC_API_BASE_URL.trim()
    : "";

/** Origin + path prefix for static/assets (no /api). Use for document/image URLs. */
export function getAssetBaseUrl() {
  const base = getApiBaseUrl().replace(/\/api\/?$/, "").trim();
  return base || "http://localhost:9090";
}

/** Full URL for a document/asset path. If path is already absolute, return as-is. */
export function resolveDocumentUrl(path) {
  if (!path) return "";
  if (typeof path === "string" && path.startsWith("http")) return path;
  const base = getAssetBaseUrl();
  return base + (path.startsWith("/") ? path : `/${path}`);
}

const axiosInstance = axios.create({
  baseURL: baseURL || undefined,
  timeout: 30000,
  headers: { "Content-Type": "application/json" },
});

/** API path prefixes that skip frontend permission check (auth, health). */
const API_PATH_WHITELIST_PREFIXES = ["/auth", "/health-check"];

function isApiPathWhitelisted(path) {
  if (!path) return true;
  return API_PATH_WHITELIST_PREFIXES.some((p) => path === p || path.startsWith(p + "/"));
}

function getCurrentOpenedModuleRoute() {
  if (typeof window === "undefined") return null;
  const profile = getStoredProfile();
  const routes = getAllowedRoutes(profile?.modules || []);
  if (!routes.length) return null;

  const currentPath = normalizePath(window.location?.pathname || "");
  if (!currentPath) return null;

  let bestMatch = null;
  for (const route of routes) {
    if (!route || route === "/") continue;
    if (currentPath === route || currentPath.startsWith(route + "/")) {
      if (!bestMatch || route.length > bestMatch.length) {
        bestMatch = route;
      }
    }
  }
  return bestMatch;
}

// Fail on first request if API base URL was not set at build/runtime
axiosInstance.interceptors.request.use((config) => {
  const url = getApiBaseUrl();
  if (!config.baseURL) {
    config.baseURL = url;
  }
  return config;
}, (error) => Promise.reject(error));

// Let FormData requests set Content-Type with boundary (required for multipart uploads)
axiosInstance.interceptors.request.use((config) => {
  if (config.data instanceof FormData && config.headers) {
    delete config.headers["Content-Type"];
  }
  return config;
}, (error) => Promise.reject(error));

// Lightweight request id generator for client-side correlation (not cryptographically strong)
function generateRequestId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return (
    "req-" +
    Date.now().toString(36) +
    "-" +
    Math.random().toString(36).slice(2, 8)
  );
}

// Request interceptor: auth token + x-timezone + correlation headers
axiosInstance.interceptors.request.use(
  (config) => {
    if (typeof window !== "undefined") {
      const token = getAccessToken();
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
      if (config.headers) {
        // Timezone
        config.headers["x-timezone"] =
          Intl.DateTimeFormat().resolvedOptions().timeZone || "";

        // Current module route (existing)
        const currentModuleRoute = getCurrentOpenedModuleRoute();
        if (currentModuleRoute) {
          config.headers["x-current-module-route"] = currentModuleRoute;
        }

        // Top-bar selected branch: listings & dropdowns follow it ("all" = no focus).
        // A caller may set the header itself (e.g. "all") to opt out for one request.
        if (!config.headers["x-branch-id"]) {
          config.headers["x-branch-id"] = String(getSelectedBranchId() ?? "all");
        }

        // Correlation headers for backend logs
        if (!config.headers["x-request-id"]) {
          config.headers["x-request-id"] = generateRequestId();
        }
        if (!config.headers["x-client-route"]) {
          const path = window.location?.pathname || "";
          const search = window.location?.search || "";
          config.headers["x-client-route"] = path + search;
        }
      }
    } else if (config.headers) {
      config.headers["x-timezone"] = "";
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Request interceptor: frontend-first module permission check (cached profile)
// Set to false to skip so only backend enforces; revert to true when done testing.
const SKIP_FRONTEND_MODULE_CHECK = true;
axiosInstance.interceptors.request.use(
  (config) => {
    if (SKIP_FRONTEND_MODULE_CHECK || typeof window === "undefined") return config;

    const rawPath = (config.url || "").split("?")[0];
    const path = rawPath ? (rawPath.startsWith("/") ? rawPath : `/${rawPath}`) : "";
    if (!path || isApiPathWhitelisted(path)) return config;

    const profile = getStoredProfile();
    if (!profile?.modules) return config;

    const allowedRoutes = getAllowedRoutes(profile.modules);
    if (isPathAllowedByRoutes(path, allowedRoutes)) return config;

    window.location.href = "/access-denied";
    return Promise.reject(new Error("Module access denied"));
  },
  (error) => Promise.reject(error)
);

// Helper: check if response indicates token expiration
function isTokenExpiredResponse(response) {
  const data = response?.data;
  if (!data) return false;
  const message = (data.message || "").toLowerCase();
  return (
    data.status === false &&
    message.includes("token") &&
    (message.includes("expired") || message.includes("invalid"))
  );
}

// Refresh token using same baseURL
async function refreshAccessToken() {
  if (typeof window === "undefined") {
    throw new Error("refreshAccessToken requires browser environment");
  }
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    clearTokens();
    throw new Error("No refresh token available");
  }
  const apiBaseUrl = getApiBaseUrl();
  const res = await axios.post(`${apiBaseUrl}/auth/refresh-token`, {
    refreshToken,
  });
  const newAccessToken = res.data?.result?.newAccessToken;
  if (!newAccessToken) {
    throw new Error("Failed to refresh token: No access token in response");
  }
  if (typeof window !== "undefined") {
    setTokens(newAccessToken, null);
  }
  return newAccessToken;
}

const skipEndpoints = ["/auth/login", "/auth/refresh-token", "/auth/logout"];

// Response interceptor: token expiry, 401/440, retry, redirect
axiosInstance.interceptors.response.use(
  async (response) => {
    const originalRequest = response.config;
    if (isTokenExpiredResponse(response) && !originalRequest._retry) {
      const isAuthEndpoint = skipEndpoints.some((ep) =>
        originalRequest.url?.includes(ep)
      );
      if (!isAuthEndpoint) {
        originalRequest._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = refreshAccessToken();
          }
          const newAccessToken = await refreshPromise;
          refreshPromise = null;
          originalRequest.headers["Authorization"] = `Bearer ${newAccessToken}`;
          return axiosInstance(originalRequest);
        } catch (refreshError) {
          console.error("[axios] Token refresh failed:", refreshError);
          refreshPromise = null;
          clearTokens();
          if (typeof window !== "undefined") {
            window.location.href = "/auth/login";
          }
          return Promise.reject(refreshError);
        }
      }
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const isAuthEndpoint = skipEndpoints.some((ep) =>
      originalRequest?.url?.includes(ep)
    );
    const isTokenExpired =
      status === 401 ||
      status === 440 ||
      isTokenExpiredResponse(error.response);
    const shouldRetryWithRefresh =
      isTokenExpired && !originalRequest?._retry && !isAuthEndpoint;

    if (shouldRetryWithRefresh) {
      originalRequest._retry = true;
      try {
        if (!refreshPromise) {
          refreshPromise = refreshAccessToken();
        }
        const newAccessToken = await refreshPromise;
        refreshPromise = null;
        originalRequest.headers["Authorization"] = `Bearer ${newAccessToken}`;
        return axiosInstance(originalRequest);
      } catch (refreshError) {
        refreshPromise = null;
        clearTokens();
        if (typeof window !== "undefined") {
          window.location.href = "/auth/login";
        }
        return Promise.reject(refreshError);
      }
    }

    // A refused dropdown list fails inside its own field; the page stays open.
    if (
      status === 403 &&
      typeof window !== "undefined" &&
      isBorrowedLookup(originalRequest?.method, originalRequest?.url, window.location.pathname)
    ) {
      error.message = "No permission to load this list";
      return Promise.reject(error);
    }

    // 403 on the page's own data or an action -> redirect to Access Denied page (Back + Home)
    // Background calls (e.g. sidebar count badges) pass `_silent403: true` to just fail quietly.
    if (status === 403 && typeof window !== "undefined" && !error?.config?._silent403) {
      const pagePath =
        typeof window.location !== "undefined"
          ? window.location.pathname + window.location.search
          : "";
      const q = pagePath ? `?from=${encodeURIComponent(pagePath)}` : "";
      window.location.href = "/access-denied" + q;
      return Promise.reject(error);
    }

    return Promise.reject(error);
  }
);

export default axiosInstance;
