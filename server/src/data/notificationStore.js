/**
 * NexBank – User-scoped in-memory notification store for database-unavailable development mode.
 */

import { randomUUID } from "node:crypto";

let notifications = [];

export function getUserNotifications(userId) {
  return notifications
    .filter((n) => n.userId === userId)
    .sort((a, b) => {
      const dateOrder = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return dateOrder || String(b.id).localeCompare(String(a.id));
    });
}

export function markAsRead(id, userId) {
  const item = notifications.find((n) => n.id === id && n.userId === userId);
  if (item) {
    item.isRead = true;
    return item;
  }
  return null;
}

export function markAllAsRead(userId) {
  notifications.forEach((n) => {
    if (n.userId === userId) {
      n.isRead = true;
    }
  });
  return true;
}

export function deleteNotification(id, userId) {
  const idx = notifications.findIndex((n) => n.id === id && n.userId === userId);
  if (idx !== -1) {
    notifications.splice(idx, 1);
    return true;
  }
  return false;
}

export function createNotification({ title, message, type = "activity", eventId }, userId) {
  if (eventId) {
    const existing = notifications.find((n) => n.userId === userId && n.eventId === eventId);
    if (existing) return existing;
  }

  const newNotif = {
    id: randomUUID(),
    userId,
    title,
    message,
    type,
    ...(eventId ? { eventId } : {}),
    isRead: false,
    createdAt: new Date().toISOString()
  };
  notifications.unshift(newNotif);
  return newNotif;
}
