import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { createNotificationEventId, createNotificationOnce } from "../src/services/notificationService.js";
import { calculateDaysRemaining, checkSavingsGoalReminders } from "../src/services/goalReminderScheduler.js";
import {
  createNotification,
  deleteNotification,
  getUserNotifications,
  markAllAsRead,
  markAsRead
} from "../src/data/notificationStore.js";

function createNotificationModel() {
  const records = [];
  return {
    records,
    async create(notification) {
      if (records.some((item) => item.user === notification.user && item.eventId === notification.eventId)) {
        const duplicateError = new Error("Duplicate notification event.");
        duplicateError.code = 11000;
        throw duplicateError;
      }
      const saved = { ...notification, _id: `notification-${records.length + 1}` };
      records.push(saved);
      return saved;
    },
    async findOne(query) {
      return records.find((item) => item.user === query.user && item.eventId === query.eventId) || null;
    }
  };
}

test("notification event IDs are stable and scoped by every event component", () => {
  assert.equal(createNotificationEventId("ticket", "TKT-1"), createNotificationEventId("ticket", "TKT-1"));
  assert.notEqual(createNotificationEventId("ticket", "TKT-1"), createNotificationEventId("ticket", "TKT-2"));
  assert.notEqual(createNotificationEventId("ticket", "TKT-1"), createNotificationEventId("bill", "TKT-1"));
});

test("createNotificationOnce persists one record per user and event across retries", async () => {
  const model = createNotificationModel();
  const eventId = createNotificationEventId("ticket-submitted", "TKT-1");
  const payload = {
    user: "user-a",
    title: "Support Ticket Submitted",
    message: "Ticket TKT-1 was submitted.",
    eventId
  };

  const first = await createNotificationOnce(payload, { model });
  const retry = await createNotificationOnce(payload, { model });
  const otherUser = await createNotificationOnce({ ...payload, user: "user-b" }, { model });

  assert.equal(first.created, true);
  assert.equal(retry.created, false);
  assert.equal(retry.notification._id, first.notification._id);
  assert.equal(otherUser.created, true);
  assert.equal(model.records.length, 2);
});

test("in-memory notifications keep read, dismiss, unread counts and ownership consistent", () => {
  const userId = `notification-test-${randomUUID()}`;
  const otherUserId = `${userId}-other`;
  const unread = createNotification(
    { title: "Unread", message: "First", eventId: "first-event" },
    userId
  );
  const read = createNotification(
    { title: "Read later", message: "Second", eventId: "second-event" },
    userId
  );
  createNotification(
    { title: "Other user's notification", message: "Private" },
    otherUserId
  );

  assert.equal(getUserNotifications(userId).length, 2);
  assert.equal(getUserNotifications(userId).filter((item) => !item.isRead).length, 2);
  assert.equal(markAsRead(unread.id, otherUserId), null);
  assert.equal(markAsRead(unread.id, userId).isRead, true);
  assert.equal(getUserNotifications(userId).filter((item) => !item.isRead).length, 1);
  markAllAsRead(userId);
  assert.equal(getUserNotifications(userId).filter((item) => !item.isRead).length, 0);
  assert.equal(deleteNotification(read.id, otherUserId), false);
  assert.equal(deleteNotification(read.id, userId), true);
  assert.equal(getUserNotifications(userId).length, 1);
});

test("notification persistence rejects incomplete events and surfaces database failures", async () => {
  await assert.rejects(
    createNotificationOnce({ user: "user-a", title: "Missing key", message: "No id" }),
    TypeError
  );
  const failure = new Error("database unavailable");
  await assert.rejects(
    createNotificationOnce(
      { user: "user-a", title: "Test", message: "Failure", eventId: "event" },
      { model: { create: async () => { throw failure; } } }
    ),
    failure
  );
});

test("goal reminders are personalized, catch up by status, skip completed goals and deduplicate", async () => {
  const referenceDate = new Date("2026-10-27T12:00:00.000Z");
  const goal = (id, name, targetDate, options = {}) => ({
    _id: id,
    user: "user-a",
    name,
    targetDate: new Date(targetDate),
    targetAmount: options.targetAmount ?? 10000,
    savedAmount: options.savedAmount ?? 2500,
    isCompleted: options.isCompleted ?? false
  });
  const goals = [
    goal("approaching", "Travel Fund", "2026-11-03T18:00:00.000Z"),
    goal("today", "Laptop Fund", "2026-10-27T20:00:00.000Z"),
    goal("overdue", "Course Fund", "2026-10-20T00:00:00.000Z"),
    goal("completed", "Completed Goal", "2026-10-27T00:00:00.000Z", { savedAmount: 10000, isCompleted: true }),
    goal("met-by-amount", "Target Met", "2026-10-27T00:00:00.000Z", { savedAmount: 10000 }),
    goal("not-yet-due", "Future Goal", "2026-11-20T00:00:00.000Z")
  ];
  const persistedEvents = new Map();
  const goalModel = { find: async () => goals };
  const notifyOnce = async (event) => {
    const key = `${event.user}:${event.eventId}`;
    if (persistedEvents.has(key)) return { created: false, notification: persistedEvents.get(key) };
    const notification = { ...event };
    persistedEvents.set(key, notification);
    return { created: true, notification };
  };

  const firstRun = await checkSavingsGoalReminders(referenceDate, {
    databaseConnected: true,
    goalModel,
    notifyOnce
  });
  assert.equal(firstRun.checked, goals.length);
  assert.equal(firstRun.remindersCreated, 3);

  const firstEvents = [...persistedEvents.values()];
  assert.equal(firstEvents.length, 3);
  assert.ok(firstEvents.some((event) => event.title.includes("Approaching: Travel Fund")));
  assert.ok(firstEvents.some((event) => event.title.includes("Due Today: Laptop Fund")));
  assert.ok(firstEvents.some((event) => event.title.includes("Overdue: Course Fund")));
  assert.ok(firstEvents.every((event) => event.message.includes("saved")));
  assert.ok(firstEvents.every((event) => event.user === "user-a"));

  const retry = await checkSavingsGoalReminders(referenceDate, {
    databaseConnected: true,
    goalModel,
    notifyOnce
  });
  assert.equal(retry.remindersCreated, 0);
  assert.equal(persistedEvents.size, 3);

  goals[0].targetDate = new Date("2026-11-10T00:00:00.000Z");
  const updatedTarget = await checkSavingsGoalReminders(referenceDate, {
    databaseConnected: true,
    goalModel,
    notifyOnce
  });
  assert.equal(updatedTarget.remindersCreated, 0);
  assert.equal(persistedEvents.size, 3);
});

test("goal reminder scheduler performs no scans or fallback-user notifications without MongoDB", async () => {
  let scanned = false;
  const result = await checkSavingsGoalReminders(new Date(), {
    databaseConnected: false,
    goalModel: { find: async () => { scanned = true; return []; } },
    notifyOnce: async () => { throw new Error("Must not create a reminder."); }
  });
  assert.equal(scanned, false);
  assert.equal(result.remindersCreated, 0);
  assert.match(result.source, /MongoDB unavailable/);
});

test("goal reminder day calculation uses calendar dates", () => {
  assert.equal(
    calculateDaysRemaining("2026-11-03T18:00:00.000Z", "2026-10-27T12:00:00.000Z"),
    7
  );
  assert.equal(calculateDaysRemaining("invalid-date", "2026-10-27T12:00:00.000Z"), null);
});
