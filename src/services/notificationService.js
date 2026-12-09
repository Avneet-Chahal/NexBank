import { getAuthToken } from "./authService.js";
import apiClient from "./apiClient.js";
import { getStorageItem, setStorageItem } from "../utils/storage.js";

const NOTIF_PREFS_KEY = "nexbank_notification_preferences";

async function requestNotifications(path = "", options = {}) {
  const token = getAuthToken();
  if (!token) throw new Error("Sign in to access your notifications.");

  const response = await apiClient.request({
    url: `/notifications${path}`,
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${token}`
    }
  });
  const result = response.data;
  if (!result || typeof result !== "object" || Array.isArray(result)) {
    throw new Error("The notification service returned an invalid response.");
  }
  if (result.success === false) {
    throw new Error(result.error?.message || result.message || "Notification request failed.");
  }
  return result;
}

export async function fetchNotifications({ before, limit = 20 } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (before) params.set("before", before);
  const result = await requestNotifications(`?${params.toString()}`);
  if (!Array.isArray(result.data)) {
    throw new Error("The notification service returned an invalid notification list.");
  }
  return {
    notifications: result.data,
    unreadCount: Number(result.unreadCount) || 0,
    count: Number(result.count) || 0,
    hasMore: Boolean(result.hasMore),
    nextCursor: result.nextCursor || null,
    source: result.source || "Authenticated notification service"
  };
}

export async function markNotificationRead(id) {
  await requestNotifications(`/${encodeURIComponent(id)}/read`, { method: "PATCH" });
  return true;
}

export async function markAllNotificationsRead() {
  await requestNotifications("/mark-all-read", { method: "PATCH" });
  return true;
}

export async function dismissNotification(id) {
  await requestNotifications(`/${encodeURIComponent(id)}`, { method: "DELETE" });
  return true;
}

export function getNotificationPreferences() {
  const defaults = {
    budgetAlerts: true,
    billReminders: true,
    securityNotices: true,
    accountActivity: true
  };
  const saved = getStorageItem(NOTIF_PREFS_KEY);
  return saved && typeof saved === "object" ? { ...defaults, ...saved } : defaults;
}

export function saveNotificationPreferences(preferences) {
  return setStorageItem(NOTIF_PREFS_KEY, preferences);
}
