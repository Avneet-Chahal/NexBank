const viteEnvironment = import.meta.env || {};
const configuredBaseUrl = (viteEnvironment.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const localBackendUrl = /^https?:\/\/(localhost|127\.0\.0\.1):5000\/api$/i;

export const API_BASE_URL =
  viteEnvironment.DEV && (!configuredBaseUrl || localBackendUrl.test(configuredBaseUrl))
    ? "/api"
    : configuredBaseUrl || "http://localhost:5000/api";

export const IS_DEVELOPMENT = Boolean(viteEnvironment.DEV);
