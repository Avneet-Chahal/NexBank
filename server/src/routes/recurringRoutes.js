import { Router } from "express";
import RecurringPayment from "../models/RecurringPayment.js";
import { Notification } from "../models/Notification.js";
import { isDbConnected } from "../config/db.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

/**
 * Calculate next due date advancement
 */
function advanceDueDate(currentDate, frequency) {
  const d = new Date(currentDate);
  switch (frequency) {
    case "Daily":
      d.setDate(d.getDate() + 1);
      break;
    case "Weekly":
      d.setDate(d.getDate() + 7);
      break;
    case "Quarterly":
      d.setMonth(d.getMonth() + 3);
      break;
    case "Yearly":
      d.setFullYear(d.getFullYear() + 1);
      break;
    case "Monthly":
    default:
      d.setMonth(d.getMonth() + 1);
      break;
  }
  return d;
}

/**
 * @route   GET /api/recurring
 * @desc    Get user's recurring expenses and upcoming payment reminders
 * @access  Private
 */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id;

    if (!isDbConnected() || !userId) {
      return res.status(200).json({
        success: true,
        source: "In-Memory Demo (Offline)",
        data: {
          subscriptions: [],
          activeCount: 0,
          totalMonthlyCommitment: 0,
          upcoming7DaysCount: 0,
          upcomingList: []
        }
      });
    }

    const subscriptions = await RecurringPayment.find({ user: userId }).sort({ nextDueDate: 1 });

    const now = new Date();
    const sevenDaysFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    let activeCount = 0;
    let totalMonthly = 0;
    const upcomingList = [];

    subscriptions.forEach((sub) => {
      if (sub.status === "Active") {
        activeCount++;
        const amt = Number(sub.amount) || 0;
        if (sub.frequency === "Yearly") totalMonthly += amt / 12;
        else if (sub.frequency === "Weekly") totalMonthly += amt * 4.33;
        else if (sub.frequency === "Daily") totalMonthly += amt * 30;
        else if (sub.frequency === "Quarterly") totalMonthly += amt / 3;
        else totalMonthly += amt;

        const due = new Date(sub.nextDueDate);
        if (due >= now && due <= sevenDaysFromNow) {
          const daysLeft = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          upcomingList.push({
            id: sub._id,
            name: sub.name,
            amount: sub.amount,
            nextDueDate: sub.nextDueDate,
            daysLeft,
            category: sub.category
          });
        }
      }
    });

    return res.status(200).json({
      success: true,
      source: "MongoDB Atlas",
      data: {
        subscriptions,
        activeCount,
        totalMonthlyCommitment: Math.round(totalMonthly * 100) / 100,
        upcoming7DaysCount: upcomingList.length,
        upcomingList
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/recurring
 * @desc    Record a new recurring expense / subscription
 * @access  Private
 */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id;
    const {
      name,
      amount,
      frequency = "Monthly",
      category = "Subscriptions",
      nextDueDate,
      paymentMethod = "Debit Card",
      accountNumber = "",
      cardId = null,
      autoReminder = true,
      reminderDaysBefore = 3
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: "Subscription name is required." });
    }
    const parsedAmount = Number(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({ success: false, message: "Amount must be a positive number." });
    }
    if (!nextDueDate) {
      return res.status(400).json({ success: false, message: "Next due date is required." });
    }

    if (!isDbConnected() || !userId) {
      return res.status(201).json({
        success: true,
        message: "Recurring payment saved (Demo fallback).",
        data: { name, amount: parsedAmount, frequency, nextDueDate, status: "Active" }
      });
    }

    const sub = await RecurringPayment.create({
      user: userId,
      name: String(name).trim(),
      amount: parsedAmount,
      frequency,
      category,
      nextDueDate: new Date(nextDueDate),
      paymentMethod,
      accountNumber,
      card: cardId || null,
      autoReminder: Boolean(autoReminder),
      reminderDaysBefore: Number(reminderDaysBefore) || 3,
      status: "Active"
    });

    // Check if due soon and create initial reminder
    const dueDate = new Date(nextDueDate);
    const daysUntilDue = Math.ceil((dueDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    if (daysUntilDue <= 3 && daysUntilDue >= 0) {
      await Notification.create({
        user: userId,
        title: `Upcoming Payment: ${name}`,
        message: `Your ${frequency} subscription of ₹${parsedAmount} for ${name} is due in ${daysUntilDue} day(s).`,
        type: "bill_reminder"
      }).catch(() => {});
    }

    return res.status(201).json({
      success: true,
      message: "Recurring payment record created successfully.",
      data: sub,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/recurring/:id
 * @desc    Update subscription details or status (Active, Paused, Cancelled)
 * @access  Private
 */
router.patch("/:id", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    if (!isDbConnected() || !userId) {
      return res.status(200).json({
        success: true,
        message: "Subscription updated (Demo mode).",
        data: req.body
      });
    }

    const sub = await RecurringPayment.findOne({ _id: id, user: userId });
    if (!sub) {
      return res.status(404).json({ success: false, message: "Subscription not found or access denied." });
    }

    const { name, amount, frequency, category, nextDueDate, status, autoReminder } = req.body;
    if (name) sub.name = String(name).trim();
    if (amount !== undefined && Number(amount) > 0) sub.amount = Number(amount);
    if (frequency) sub.frequency = frequency;
    if (category) sub.category = category;
    if (nextDueDate) sub.nextDueDate = new Date(nextDueDate);
    if (status && ["Active", "Paused", "Cancelled"].includes(status)) sub.status = status;
    if (autoReminder !== undefined) sub.autoReminder = Boolean(autoReminder);

    await sub.save();

    return res.status(200).json({
      success: true,
      message: "Subscription updated successfully.",
      data: sub,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/recurring/:id
 * @desc    Delete recurring payment record
 * @access  Private
 */
router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    if (!isDbConnected() || !userId) {
      return res.status(200).json({
        success: true,
        message: "Subscription deleted (Demo mode)."
      });
    }

    const deleted = await RecurringPayment.findOneAndDelete({ _id: id, user: userId });
    if (!deleted) {
      return res.status(404).json({ success: false, message: "Subscription not found or access denied." });
    }

    return res.status(200).json({
      success: true,
      message: "Subscription record deleted.",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/recurring/:id/log-payment
 * @desc    Simulate and log recurring payment occurrence, advancing nextDueDate
 * @access  Private
 */
router.post("/:id/log-payment", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    if (!isDbConnected() || !userId) {
      return res.status(200).json({
        success: true,
        message: "Payment logged successfully (Demo mode)."
      });
    }

    const sub = await RecurringPayment.findOne({ _id: id, user: userId });
    if (!sub) {
      return res.status(404).json({ success: false, message: "Subscription not found or access denied." });
    }

    const ref = `REC-${Date.now()}`;
    sub.history.unshift({
      date: new Date(),
      amount: sub.amount,
      status: "Paid",
      reference: ref
    });

    // Advance next due date
    sub.nextDueDate = advanceDueDate(sub.nextDueDate, sub.frequency);
    await sub.save();

    await Notification.create({
      user: userId,
      title: `Recurring Payment Recorded: ${sub.name}`,
      message: `Simulated payment of ₹${sub.amount} logged for ${sub.name}. Next due date advanced to ${sub.nextDueDate.toISOString().slice(0, 10)}.`,
      type: "bill_reminder"
    }).catch(() => {});

    return res.status(200).json({
      success: true,
      message: `Simulated payment recorded for ${sub.name}.`,
      data: sub,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

export default router;
