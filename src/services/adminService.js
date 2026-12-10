import { apiClient } from "./apiClient.js";

/**
 * NexBank Phase 9 – Central Administrative Client Service
 * Encapsulates all privileged communications with /api/admin/* endpoints
 */

/**
 * 1. Admin Dashboard
 */
export async function fetchAdminDashboard(params = {}) {
  const response = await apiClient.get("/admin/dashboard", { params });
  return response.data;
}

/**
 * 2. User Management
 */
export async function fetchAdminUsers(params = {}) {
  const response = await apiClient.get("/admin/users", { params });
  return response.data;
}

export async function fetchAdminUserDetails(id) {
  const response = await apiClient.get(`/admin/users/${id}`);
  return response.data;
}

export async function updateUserStatus(id, status, reason = "") {
  const response = await apiClient.patch(`/admin/users/${id}/status`, { status, reason });
  return response.data;
}

export async function updateUserRole(id, role, reason = "") {
  const response = await apiClient.patch(`/admin/users/${id}/role`, { role, reason });
  return response.data;
}

export async function createAdminUser(payload) {
  const response = await apiClient.post("/admin/users", payload);
  return response.data;
}

export async function updateAdminUser(id, payload) {
  const response = await apiClient.patch(`/admin/users/${id}`, payload);
  return response.data;
}

export async function deleteAdminUser(id, reason = "") {
  const response = await apiClient.delete(`/admin/users/${id}`, { data: { reason } });
  return response.data;
}

/**
 * 3. Customer Account Management & Applications
 */
export async function fetchAdminAccounts(params = {}) {
  const response = await apiClient.get("/admin/accounts", { params });
  return response.data;
}

export async function fetchAdminAccountDetails(id) {
  const response = await apiClient.get(`/admin/accounts/${id}`);
  return response.data;
}

export async function updateAccountStatus(id, status, reason = "") {
  const response = await apiClient.patch(`/admin/accounts/${id}/status`, { status, reason });
  return response.data;
}

export async function fetchAdminApplications(params = {}) {
  const response = await apiClient.get("/admin/accounts/applications", { params });
  return response.data;
}

export async function reviewAccountApplication(applicationId, action, adminRemarks = "") {
  const response = await apiClient.patch(`/admin/accounts/applications/${applicationId}/review`, {
    action,
    adminRemarks
  });
  return response.data;
}

export async function fetchAdminClosureRequests(params = {}) {
  const response = await apiClient.get("/admin/accounts/closure-requests", { params });
  return response.data;
}

export async function reviewClosureRequest(requestId, action, adminRemarks = "") {
  const response = await apiClient.patch(`/admin/accounts/closure-requests/${requestId}/review`, {
    action,
    adminRemarks
  });
  return response.data;
}

/**
 * 4. Transaction Monitoring & Traceable Reversals
 */
export async function fetchAdminTransactions(params = {}) {
  const response = await apiClient.get("/admin/transactions", { params });
  return response.data;
}

export async function fetchAdminTransactionDetails(id) {
  const response = await apiClient.get(`/admin/transactions/${id}`);
  return response.data;
}

export async function reverseTransaction(id, reason) {
  const response = await apiClient.post(`/admin/transactions/${id}/reverse`, { reason });
  return response.data;
}

/**
 * 5. Support Ticket Management
 */
export async function fetchAdminTickets(params = {}) {
  const response = await apiClient.get("/admin/support/tickets", { params });
  return response.data;
}

export async function fetchAdminTicketDetails(id) {
  const response = await apiClient.get(`/admin/support/tickets/${id}`);
  return response.data;
}

export async function updateAdminTicket(id, payload) {
  const response = await apiClient.patch(`/admin/support/tickets/${id}`, payload);
  return response.data;
}

/**
 * 6. NexAI Analytics & Diagnostics
 */
export async function fetchNexAiAnalytics() {
  const response = await apiClient.get("/admin/nexai/analytics");
  return response.data;
}

/**
 * 7. Security Event Stream & Incident Metrics
 */
export async function fetchSecurityEvents(params = {}) {
  const response = await apiClient.get("/admin/security/events", { params });
  return response.data;
}

export async function fetchSecuritySummary() {
  const response = await apiClient.get("/admin/security/summary");
  return response.data;
}

/**
 * 8. System Health & Realtime Diagnostics
 */
export async function fetchSystemHealth() {
  const response = await apiClient.get("/admin/system/health");
  return response.data;
}
