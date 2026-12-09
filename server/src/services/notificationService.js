import { createHash } from "node:crypto";
import { Notification } from "../models/Notification.js";

export function createNotificationEventId(...parts) {
  const value = parts.map((part) => String(part ?? "")).join("\u001f");
  return `evt_${createHash("sha256").update(value).digest("hex")}`;
}

export async function createNotificationOnce(
  { user, title, message, type = "activity", eventId },
  { model = Notification } = {}
) {
  if (!user || !title || !message || !eventId) {
    throw new TypeError("Notification user, title, message, and eventId are required.");
  }

  try {
    const notification = await model.create({ user, title, message, type, eventId });
    return { notification, created: true };
  } catch (error) {
    if (error?.code !== 11000) throw error;

    const notification = await model.findOne({ user, eventId });
    if (!notification) throw error;
    return { notification, created: false };
  }
}
