import { SavingsGoal } from "../models/SavingsGoal.js";
import { isDbConnected } from "../config/db.js";
import { createNotificationEventId, createNotificationOnce } from "./notificationService.js";

const UPCOMING_REMINDER_DAYS = 7;
let schedulerInterval = null;

export function calculateDaysRemaining(targetDate, baseDate = new Date()) {
  const target = new Date(targetDate);
  const base = new Date(baseDate);
  if (Number.isNaN(target.getTime()) || Number.isNaN(base.getTime())) return null;

  const targetUtc = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
  const baseUtc = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate());
  return Math.round((targetUtc - baseUtc) / (24 * 60 * 60 * 1000));
}

function getReminderType(daysRemaining) {
  if (daysRemaining < 0) return "overdue";
  if (daysRemaining === 0) return "target-date";
  if (daysRemaining <= UPCOMING_REMINDER_DAYS) return "approaching";
  return null;
}

function formatCurrency(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function getReminderContent(goal, daysRemaining, reminderType) {
  const savedAmount = Number(goal.savedAmount || 0);
  const targetAmount = Number(goal.targetAmount || 0);
  const targetLabel = new Date(goal.targetDate).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
  const progress = `${formatCurrency(savedAmount)} of ${formatCurrency(targetAmount)} saved`;

  if (reminderType === "overdue") {
    return {
      title: `Savings Goal Overdue: ${goal.name}`,
      message: `The target date ${targetLabel} has passed. ${progress} for '${goal.name}'.`
    };
  }
  if (reminderType === "target-date") {
    return {
      title: `Savings Goal Due Today: ${goal.name}`,
      message: `'${goal.name}' reaches its target date today. ${progress}.`
    };
  }
  return {
    title: `Savings Goal Approaching: ${goal.name}`,
    message: `'${goal.name}' is due in ${daysRemaining} day${daysRemaining === 1 ? "" : "s"} (${targetLabel}). ${progress}.`
  };
}

export async function checkSavingsGoalReminders(
  baseDate = new Date(),
  {
    databaseConnected = isDbConnected(),
    goalModel = SavingsGoal,
    notifyOnce = createNotificationOnce
  } = {}
) {
  if (!databaseConnected) {
    return {
      checked: 0,
      remindersCreated: 0,
      source: "MongoDB unavailable; persistent reminders are not scheduled",
      timestamp: new Date().toISOString()
    };
  }

  const goals = await goalModel.find({ isCompleted: { $ne: true } });
  let remindersCreated = 0;
  for (const goal of goals) {
    const savedAmount = Number(goal.savedAmount || 0);
    const targetAmount = Number(goal.targetAmount);
    if (
      goal.isCompleted ||
      !goal.user ||
      !Number.isFinite(savedAmount) ||
      !Number.isFinite(targetAmount) ||
      savedAmount >= targetAmount
    ) {
      continue;
    }

    const daysRemaining = calculateDaysRemaining(goal.targetDate, baseDate);
    if (daysRemaining === null) continue;
    const reminderType = getReminderType(daysRemaining);
    if (!reminderType) continue;

    const targetDateKey = new Date(goal.targetDate).toISOString().slice(0, 10);
    const content = getReminderContent(goal, daysRemaining, reminderType);
    const result = await notifyOnce({
      user: goal.user,
      ...content,
      type: "goal_reminder",
      eventId: createNotificationEventId("savings-goal-reminder", goal._id || goal.id, reminderType, targetDateKey)
    });
    if (result.created) remindersCreated++;
  }

  return {
    checked: goals.length,
    remindersCreated,
    source: "MongoDB Atlas",
    timestamp: new Date().toISOString()
  };
}

export function startGoalReminderScheduler(intervalMs = 3600000) {
  if (schedulerInterval) clearInterval(schedulerInterval);
  checkSavingsGoalReminders().catch((error) => {
    console.error("[SAVINGS_REMINDER] Initial scheduler check failed:", error.message);
  });
  schedulerInterval = setInterval(() => {
    checkSavingsGoalReminders().catch((error) => {
      console.error("[SAVINGS_REMINDER] Background scheduled check failed:", error.message);
    });
  }, intervalMs);
  if (typeof schedulerInterval.unref === "function") schedulerInterval.unref();
  console.log(`[SAVINGS_REMINDER] Goal reminder scheduler active (interval: ${intervalMs}ms).`);
}

export function stopGoalReminderScheduler() {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
    console.log("[SAVINGS_REMINDER] Goal reminder scheduler stopped.");
  }
}
