import { getAuthToken } from "./authService.js";
import { API_BASE_URL } from "./apiConfig.js";

/**
 * Fetch all recurring payments & subscriptions
 */
export async function fetchRecurringPayments(cardId = null) {
  try {
    const token = getAuthToken();
    const headers = { Accept: "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const query = cardId ? `?cardId=${encodeURIComponent(cardId)}` : "";
    const res = await fetch(`${API_BASE_URL}/recurring${query}`, { headers });
    if (res.ok) {
      const json = await res.json();
      return json.data;
    }
  } catch (err) {
    console.warn("Recurring payments API unreachable:", err.message);
  }

  return {
    subscriptions: [],
    activeCount: 0,
    totalMonthlyCommitment: 0,
    upcoming7DaysCount: 0,
    upcomingList: []
  };
}

/**
 * Create a new recurring expense / subscription record
 */
export async function createRecurringPayment(payload) {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/recurring`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to create recurring payment.");
  return json.data;
}

/**
 * Update recurring payment details or status
 */
export async function updateRecurringPayment(id, payload) {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/recurring/${id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify(payload)
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to update subscription.");
  return json.data;
}

/**
 * Delete recurring payment record
 */
export async function deleteRecurringPayment(id) {
  const token = getAuthToken();
  const headers = { Accept: "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/recurring/${id}`, {
    method: "DELETE",
    headers
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || "Failed to delete subscription.");
  return json;
}

/**
 * Record a simulated ledger payment and advance the next due date
 */
export async function logRecurringPayment(id, expectedNextDueDate) {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE_URL}/recurring/${id}/log-payment`, {
    method: "POST",
    headers,
    body: JSON.stringify({ expectedNextDueDate })
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json.message || json.error?.message || "Failed to log subscription payment.");
  }
  return json;
}
