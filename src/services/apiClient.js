import axios from "axios";
import { getAuthToken, logoutUser } from "./authService.js";
import { API_BASE_URL } from "./apiConfig.js";

/**
 * NexBank Centralized Axios API Client
 * 
 * Provides:
 * - Configured base URL from environment (local development uses the Vite /api proxy)
 * - Request interceptor automatically injecting JWT Bearer token
 * - Response interceptor handling HTTP 401/403 and standardized error formatting
 * - Safe fallback handling when backend is running or offline
 */

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json"
  }
});

// Request Interceptor: Attach JWT Bearer token to all outgoing requests
apiClient.interceptors.request.use(
  (config) => {
    const token = getAuthToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Format error payloads & handle session expirations
apiClient.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response) {
      const tokenError = error.response.data?.error?.tokenError;
      const serverMessage =
        error.response.data?.error?.message ||
        error.response.data?.message ||
        `Request failed with status ${error.response.status}`;

      const invalidSession =
        error.response.status === 401 &&
        Boolean(getAuthToken()) &&
        (Boolean(tokenError) || /^Unauthorized\b/i.test(serverMessage));

      if (invalidSession) {
        console.warn("[API] Server rejected the active session. Clearing stale authentication state.");
        logoutUser();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("nexbank_session_expired"));
        }
      }
      
      // Extract standardized message
      const enhancedError = new Error(serverMessage);
      enhancedError.status = error.response.status;
      enhancedError.data = error.response.data;
      return Promise.reject(enhancedError);
    } else if (error.request) {
      // Network failure (server offline / unreachable)
      const networkError = new Error("Unable to connect to NexBank API server. Operating in offline demo mode.");
      networkError.isNetworkError = true;
      return Promise.reject(networkError);
    }

    return Promise.reject(error);
  }
);

export default apiClient;
