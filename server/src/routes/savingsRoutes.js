import { Router } from "express";
import mongoose from "mongoose";
import { SavingsGoal } from "../models/SavingsGoal.js";
import { Notification } from "../models/Notification.js";
import { Transaction } from "../models/Transaction.js";
import { isDbConnected } from "../config/db.js";
import { requireAuth, optionalAuth, ensureActiveAccount } from "../middleware/authMiddleware.js";
import {
  getUserGoals,
  createGoal,
  updateGoal,
  deleteGoal
} from "../data/savingsStore.js";
import { createNotification } from "../data/notificationStore.js";
import { checkSavingsGoalReminders, calculateDaysRemaining } from "../services/goalReminderScheduler.js";
import { contributeToSavingsGoal } from "../services/savingsContributionService.js";

const router = Router();
const DEFAULT_CUSTOMER_ID = "NX-8801";

function getActiveUserId(req) {
  if (req.user) {
    return req.user._id ? req.user._id.toString() : req.user.id;
  }
  return DEFAULT_CUSTOMER_ID;
}

/**
 * @route   GET /api/goals
 * @desc    Retrieve savings goals for authenticated customer
 * @access  Public / Authenticated
 */
router.get("/", optionalAuth, async (req, res, next) => {
  try {
    const currentUserId = getActiveUserId(req);

    // MongoDB Atlas
    const userId = req.user ? (req.user._id ? req.user._id.toString() : req.user.id) : null;
    if (isDbConnected() && userId) {
      const dbGoals = await SavingsGoal.find({ user: userId }).sort({ targetDate: 1 });
      return res.status(200).json({
        success: true,
        count: dbGoals.length,
        source: "MongoDB Atlas",
        data: dbGoals,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const items = getUserGoals(currentUserId);
    res.status(200).json({
      success: true,
      count: items.length,
      source: "Development In-Memory Store",
      data: items,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/goals
 * @desc    Create a new savings goal
 * @access  Private
 */
router.post("/", requireAuth, ensureActiveAccount, async (req, res, next) => {
  try {
    const { name, targetAmount, savedAmount, targetDate, category } = req.body;
    const currentUserId = getActiveUserId(req);

    if (!name || typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Goal name is required.", statusCode: 400 }
      });
    }

    const target = Number(targetAmount);
    if (isNaN(target) || target <= 0) {
      return res.status(400).json({
        success: false,
        error: { message: "Target amount must be a positive number.", statusCode: 400 }
      });
    }

    const initialSavedAmount = savedAmount === undefined ? 0 : Number(savedAmount);
    if (!Number.isFinite(initialSavedAmount) || initialSavedAmount !== 0) {
      return res.status(400).json({
        success: false,
        error: {
          message: "New goals start at zero. Use a contribution to allocate account funds.",
          statusCode: 400
        }
      });
    }

    if (!targetDate) {
      return res.status(400).json({
        success: false,
        error: { message: "Target completion date is required.", statusCode: 400 }
      });
    }

    // MongoDB Atlas
    if (isDbConnected() && req.user && (req.user._id || req.user.id)) {
      const userId = req.user._id || req.user.id;
      const created = await SavingsGoal.create({
        user: userId,
        name: name.trim(),
        targetAmount: target,
        savedAmount: 0,
        targetDate: new Date(targetDate),
        category: (category || "General").trim(),
        isCompleted: false
      });

      // Feature 2: Automatically generate persistent in-app notification for the user
      try {
        const formattedTarget = `₹${target.toLocaleString("en-IN")}`;
        const targetDateObj = new Date(targetDate);
        const dateStr = !isNaN(targetDateObj.getTime())
          ? ` with target date ${targetDateObj.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
          : "";

        await Notification.create({
          user: userId,
          title: `Savings Goal Created: ${name.trim()}`,
          message: `Savings goal created! Your goal '${name.trim()}' has a target of ${formattedTarget}${dateStr}. Let's start saving!`,
          type: "goal_reminder",
          isRead: false
        });
      } catch (notifErr) {
        // Notification creation errors must fail gracefully without failing the savings goal response
        console.error("[SAVINGS] Notification creation error (handled gracefully):", notifErr.message);
      }

      return res.status(201).json({
        success: true,
        message: "Savings goal created in MongoDB.",
        source: "MongoDB Atlas",
        data: created,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const newGoal = createGoal(
      {
        name: name.trim(),
        targetAmount: target,
        savedAmount: 0,
        targetDate,
        category: (category || "General").trim()
      },
      currentUserId
    );

    try {
      const formattedTarget = `₹${target.toLocaleString("en-IN")}`;
      createNotification(
        {
          title: `Savings Goal Created: ${name.trim()}`,
          message: `Savings goal created! Your goal '${name.trim()}' has a target of ${formattedTarget}. Let's start saving!`,
          type: "goal_reminder"
        },
        currentUserId
      );
    } catch (notifErr) {
      console.error("[SAVINGS] In-memory notification generation error:", notifErr.message);
    }

    res.status(201).json({
      success: true,
      message: "Savings goal created successfully.",
      data: newGoal,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/goals/:id/contribute
 * @desc    Allocate account funds to a savings goal
 * @access  Private
 */
router.post("/:id/contribute", requireAuth, ensureActiveAccount, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { amount, reference } = req.body;
    const userId = req.user ? (req.user._id || req.user.id) : null;
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({
        success: false,
        error: { message: "Contribution amount must be greater than zero.", statusCode: 400 }
      });
    }
    if (!reference || typeof reference !== "string" || !reference.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "A unique contribution reference is required.", statusCode: 400 }
      });
    }
    if (!isDbConnected() || !userId) {
      return res.status(503).json({
        success: false,
        error: { message: "Savings contributions require a connected account ledger.", statusCode: 503 }
      });
    }

    const isObjectId = mongoose.Types.ObjectId.isValid(id);
    const query = isObjectId ? { _id: id } : { id };
    const goal = await SavingsGoal.findOne(query);
    if (!goal) {
      return res.status(404).json({
        success: false,
        error: { message: `Goal '${id}' not found.`, statusCode: 404 }
      });
    }
    if (goal.user.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        error: { message: "Access Denied: You do not own this savings goal.", statusCode: 403 }
      });
    }

    const result = await contributeToSavingsGoal({
      user: req.user,
      goalId: id,
      amount,
      reference
    });

    if (!result.duplicate && !result.goalWasCompleted && result.goal.isCompleted) {
      try {
        await Notification.create({
          user: result.goal.user,
          title: `Savings Goal Completed: ${result.goal.name}`,
          message: `Congratulations! You have achieved your savings target of ₹${result.goal.targetAmount.toLocaleString("en-IN")} for '${result.goal.name}'.`,
          type: "goal_reminder",
          isRead: false
        });
      } catch (err) {
        console.error("[SAVINGS] Milestone notification error:", err.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: result.duplicate ? "Contribution was already processed." : "Contribution allocated successfully.",
      data: result.goal,
      allocation: result.allocation,
      availableBalance: result.availableBalance,
      idempotent: result.duplicate,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/goals/:id
 * @desc    Update a savings goal
 * @access  Private
 */
router.patch("/:id", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const currentUserId = getActiveUserId(req);

    // MongoDB Atlas
    const userId = req.user ? (req.user._id ? req.user._id.toString() : req.user.id) : null;
    if (isDbConnected() && userId) {
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const query = isObjectId ? { _id: id } : { id };

      const goal = await SavingsGoal.findOne(query);
      if (!goal) {
        return res.status(404).json({
          success: false,
          error: { message: `Goal '${id}' not found.`, statusCode: 404 }
        });
      }

      if (goal.user.toString() !== userId.toString()) {
        return res.status(403).json({
          success: false,
          error: { message: "Access Denied: You do not own this savings goal.", statusCode: 403 }
        });
      }

      if (req.body.savedAmount !== undefined) {
        return res.status(400).json({
          success: false,
          error: { message: "Use a contribution to change the saved amount.", statusCode: 400 }
        });
      }

      const allowedFields = ["name", "targetAmount", "targetDate", "category"];
      allowedFields.forEach((field) => {
        if (req.body[field] !== undefined) {
          goal[field] = req.body[field];
        }
      });
      if (req.body.targetDate !== undefined) {
        const remaining = calculateDaysRemaining(goal.targetDate);
        if (remaining !== null && remaining > 10) {
          goal.reminderSent10Day = false;
        }
      }
      goal.isCompleted = goal.savedAmount >= goal.targetAmount;
      await goal.save();

      return res.status(200).json({
        success: true,
        message: "Goal updated successfully.",
        data: goal,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const { savedAmount: _savedAmount, ...editableFields } = req.body;
    if (_savedAmount !== undefined) {
      return res.status(400).json({
        success: false,
        error: { message: "Use a contribution to change the saved amount.", statusCode: 400 }
      });
    }
    const updated = updateGoal(id, editableFields, currentUserId);
    if (!updated) {
      return res.status(404).json({
        success: false,
        error: { message: `Goal '${id}' not found.`, statusCode: 404 }
      });
    }

    res.status(200).json({
      success: true,
      message: "Goal updated successfully.",
      data: updated,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/goals/:id
 * @desc    Delete a savings goal
 * @access  Private
 */
router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const currentUserId = getActiveUserId(req);

    // MongoDB Atlas
    const userId = req.user ? (req.user._id ? req.user._id.toString() : req.user.id) : null;
    if (isDbConnected() && userId) {
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const query = isObjectId ? { _id: id } : { id };

      const goal = await SavingsGoal.findOne(query);
      if (!goal) {
        return res.status(404).json({
          success: false,
          error: { message: `Goal '${id}' not found.`, statusCode: 404 }
        });
      }

      if (goal.user.toString() !== userId.toString()) {
        return res.status(403).json({
          success: false,
          error: { message: "Access Denied: You do not own this savings goal.", statusCode: 403 }
        });
      }

      const existingAllocation = await Transaction.exists({
        user: userId,
        goal: goal._id,
        allocationType: "savings_goal"
      });
      if (existingAllocation) {
        return res.status(409).json({
          success: false,
          error: {
            message: "This goal has allocated funds and cannot be deleted.",
            statusCode: 409
          }
        });
      }

      await SavingsGoal.findOneAndDelete(query);
      return res.status(200).json({
        success: true,
        message: `Goal '${id}' deleted successfully from MongoDB.`,
        deletedId: id,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const deleted = deleteGoal(id, currentUserId);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: { message: `Goal '${id}' not found.`, statusCode: 404 }
      });
    }

    res.status(200).json({
      success: true,
      message: `Goal '${id}' deleted successfully.`,
      deletedId: id,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/goals/check-reminders
 * @desc    Manually trigger 10-day milestone goal reminder check (for tests/admin)
 * @access  Public / Authenticated
 */
router.post("/check-reminders", optionalAuth, async (req, res, next) => {
  try {
    const { referenceDate } = req.body || {};
    const baseDate = referenceDate ? new Date(referenceDate) : new Date();
    const result = await checkSavingsGoalReminders(baseDate);
    res.status(200).json({
      success: true,
      message: "Savings goal reminder scan completed.",
      data: result,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

export default router;
