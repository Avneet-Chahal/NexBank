import apiClient from "./apiClient.js";

/**
 * NexBank Phase 6 Security Service
 * Integrates client requests with backend authentication & security APIs.
 */

/**
 * Retrieve account security posture, active session stats, and deterministic recommendations
 */
export async function fetchSecurityOverview() {
  const response = await apiClient.get("/security/overview");
  return response.data;
}

/**
 * Retrieve customer security audit activity logs with pagination and filters
 */
export async function fetchSecurityActivity(params = {}) {
  const response = await apiClient.get("/security/activity", { params });
  return response.data;
}

/**
 * Change customer password with current password verification & strength checks
 */
export async function changePassword({ currentPassword, newPassword, confirmPassword }) {
  const response = await apiClient.patch("/auth/change-password", {
    currentPassword,
    newPassword,
    confirmPassword
  });
  return response.data;
}

/**
 * Request a short-lived password reset token
 */
export async function requestPasswordReset(email) {
  const response = await apiClient.post("/auth/forgot-password", { email });
  return response.data;
}

/**
 * Reset password using a cryptographic single-use token
 */
export async function resetPassword({ token, newPassword, confirmPassword }) {
  const response = await apiClient.post("/auth/reset-password", {
    token,
    newPassword,
    confirmPassword
  });
  return response.data;
}

/**
 * Retrieve active device sessions
 */
export async function fetchSessions() {
  const response = await apiClient.get("/auth/sessions");
  return response.data;
}

/**
 * Revoke an individual session by identifier
 */
export async function revokeSession(sessionId) {
  const response = await apiClient.delete(`/auth/sessions/${sessionId}`);
  return response.data;
}

/**
 * Revoke all other active sessions except current
 */
export async function logoutAllOtherSessions(keepCurrent = true) {
  const response = await apiClient.post("/auth/logout-all", { keepCurrent });
  return response.data;
}

/**
 * Verify current password for sensitive actions (re-authentication)
 */
export async function verifySensitiveActionPassword(password, action = "Sensitive Action") {
  const response = await apiClient.post("/security/verify-password", {
    password,
    action
  });
  return response.data;
}

/**
 * Admin: Retrieve security logs across all users
 */
export async function fetchAdminSecurityActivity(params = {}) {
  const response = await apiClient.get("/admin/security/activity", { params });
  return response.data;
}

/**
 * Admin: Unlock a temporarily locked user account
 */
export async function unlockUserAccount(userId, reason = "Administrative unlock") {
  const response = await apiClient.post("/admin/security/unlock-user", { userId, reason });
  return response.data;
}

/**
 * Admin: Apply temporary lock/restriction on a customer account
 */
export async function lockUserAccount(userId, durationMinutes = 15, reason = "Administrative lock") {
  const response = await apiClient.post("/admin/security/lock-user", { userId, durationMinutes, reason });
  return response.data;
}

export default {
  fetchSecurityOverview,
  fetchSecurityActivity,
  changePassword,
  requestPasswordReset,
  resetPassword,
  fetchSessions,
  revokeSession,
  logoutAllOtherSessions,
  verifySensitiveActionPassword,
  fetchAdminSecurityActivity,
  unlockUserAccount,
  lockUserAccount
};
