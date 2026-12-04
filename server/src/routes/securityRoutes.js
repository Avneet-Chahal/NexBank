import { Router } from "express";
import mongoose from "mongoose";
import User from "../models/User.js";
import Session from "../models/Session.js";
import SecurityLog from "../models/SecurityLog.js";
import { requireAuth, requireAdmin } from "../middleware/authMiddleware.js";
import { recordSecurityEvent, getClientIp } from "../utils/securityUtils.js";
import { isDbConnected } from "../config/db.js";

const router = Router();
export const adminSecurityRouter = Router();

// =============================================================================
// CUSTOMER SECURITY ENDPOINTS
// =============================================================================

/**
 * @route   GET /api/security/overview
 * @desc    Get account security posture, active session stats, and deterministic recommendations
 * @access  Private (Authenticated customer)
 */
router.get("/overview", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;

    if (isDbConnected()) {
      const user = await User.findById(userId).select("failedLoginAttempts lockUntil lastPasswordChange email name role");
      
      const activeSessionsCount = await Session.countDocuments({
        user: userId,
        status: "active",
        expiresAt: { $gt: new Date() }
      });

      const recentLogs = await SecurityLog.find({ user: userId })
        .sort({ timestamp: -1 })
        .limit(5);

      // Deterministic security recommendations (No fake AI claims)
      const recommendations = [];
      
      if (!user.lastPasswordChange) {
        recommendations.push({
          id: "rec-change-pass",
          level: "medium",
          title: "Update Initial Password",
          description: "You have not changed your default password yet. Updating to a unique password increases protection.",
          actionText: "Change Password",
          actionTarget: "password-tab"
        });
      } else {
        const daysSinceChange = Math.floor((Date.now() - new Date(user.lastPasswordChange).getTime()) / (1000 * 60 * 60 * 24));
        if (daysSinceChange > 90) {
          recommendations.push({
            id: "rec-pass-age",
            level: "medium",
            title: "Password Age Reminder",
            description: `Your password was last changed ${daysSinceChange} days ago. Regular updates are recommended for financial security.`,
            actionText: "Update Password",
            actionTarget: "password-tab"
          });
        }
      }

      if (user.failedLoginAttempts > 0) {
        recommendations.push({
          id: "rec-failed-attempts",
          level: "high",
          title: "Recent Failed Login Activity",
          description: `There are ${user.failedLoginAttempts} recorded unsuccessful login attempt(s). Review your activity logs below.`,
          actionText: "View Activity",
          actionTarget: "activity-tab"
        });
      }

      if (activeSessionsCount > 3) {
        recommendations.push({
          id: "rec-multiple-sessions",
          level: "low",
          title: "Multiple Active Device Sessions",
          description: `You have ${activeSessionsCount} active login sessions. Consider revoking devices you are no longer using.`,
          actionText: "Manage Devices",
          actionTarget: "sessions-tab"
        });
      }

      if (recommendations.length === 0) {
        recommendations.push({
          id: "rec-good-standing",
          level: "good",
          title: "Security Health Optimal",
          description: "All authentication controls and session limits are functioning within standard banking thresholds.",
          actionText: "View Logs",
          actionTarget: "activity-tab"
        });
      }

      // Security health score calculation (0 - 100)
      let score = 100;
      if (!user.lastPasswordChange) score -= 15;
      if (user.failedLoginAttempts > 0) score -= (user.failedLoginAttempts * 8);
      if (activeSessionsCount > 3) score -= 10;
      score = Math.max(30, Math.min(100, score));

      return res.status(200).json({
        success: true,
        data: {
          securityScore: score,
          status: user.isLocked() ? "LOCKED" : score >= 80 ? "STRONG" : "NEEDS_ATTENTION",
          failedLoginAttempts: user.failedLoginAttempts || 0,
          isLocked: user.isLocked(),
          lockUntil: user.lockUntil,
          lastPasswordChange: user.lastPasswordChange,
          activeSessionsCount,
          recentActivity: recentLogs,
          recommendations
        },
        timestamp: new Date().toISOString()
      });
    }

    // Local / fallback demo mode
    res.status(200).json({
      success: true,
      data: {
        securityScore: 85,
        status: "STRONG",
        failedLoginAttempts: 0,
        isLocked: false,
        lockUntil: null,
        lastPasswordChange: null,
        activeSessionsCount: 1,
        recentActivity: [],
        recommendations: [
          {
            id: "rec-demo",
            level: "good",
            title: "Security In Good Standing",
            description: "Session active in simulated environment.",
            actionText: "View Details",
            actionTarget: "sessions-tab"
          }
        ]
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/security/activity
 * @desc    Retrieve customer-scoped security audit activity with pagination & event filtering
 * @access  Private (Authenticated customer)
 */
router.get("/activity", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { eventType, status, startDate, endDate, page = 1, limit = 20 } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    if (isDbConnected()) {
      const query = { user: userId };

      if (eventType && eventType !== "ALL") {
        query.eventType = eventType;
      }
      if (status && status !== "ALL") {
        query.status = status;
      }
      if (startDate || endDate) {
        query.timestamp = {};
        if (startDate) query.timestamp.$gte = new Date(startDate);
        if (endDate) {
          const end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
          query.timestamp.$lte = end;
        }
      }

      const total = await SecurityLog.countDocuments(query);
      const logs = await SecurityLog.find(query)
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limitNum);

      return res.status(200).json({
        success: true,
        data: logs,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum) || 1
        },
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      data: [
        {
          id: "DEMO-SEC-1",
          eventType: "LOGIN_SUCCESS",
          status: "SUCCESS",
          timestamp: new Date().toISOString(),
          ipAddress: "127.0.0.1",
          userAgent: "Demo Browser",
          metadata: { note: "Simulated log entry" }
        }
      ],
      pagination: { total: 1, page: 1, limit: limitNum, totalPages: 1 },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/security/verify-password
 * @desc    Sensitive action re-authentication (Verifies password before critical operations)
 * @access  Private
 */
router.post("/verify-password", requireAuth, async (req, res, next) => {
  try {
    const { password, action = "Sensitive Action Authorization" } = req.body;
    const userId = req.user._id || req.user.id;

    if (!password) {
      return res.status(400).json({
        success: false,
        error: {
          message: "Current password is required for security re-authentication.",
          statusCode: 400,
          field: "password"
        },
        timestamp: new Date().toISOString()
      });
    }

    if (isDbConnected()) {
      const user = await User.findById(userId).select("+password");
      if (!user) {
        return res.status(404).json({
          success: false,
          error: { message: "User account not found.", statusCode: 404 }
        });
      }

      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        await recordSecurityEvent({
          user,
          eventType: "SENSITIVE_ACTION_VERIFIED",
          status: "FAILED",
          req,
          metadata: { action, reason: "Incorrect password verification attempt" }
        });

        return res.status(401).json({
          success: false,
          error: {
            message: "Authentication failed. The provided password is incorrect.",
            statusCode: 401,
            field: "password"
          },
          timestamp: new Date().toISOString()
        });
      }

      await recordSecurityEvent({
        user,
        eventType: "SENSITIVE_ACTION_VERIFIED",
        status: "SUCCESS",
        req,
        metadata: { action }
      });

      return res.status(200).json({
        success: true,
        verified: true,
        message: "Security re-authentication verified successfully.",
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      verified: true,
      message: "Security re-authentication verified (Demo mode).",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// ADMIN SECURITY AUDIT & CONTROL ENDPOINTS
// =============================================================================

/**
 * @route   GET /api/admin/security/activity
 * @desc    Admin audit log viewer across all customers with email/user filtering
 * @access  Private (Admin only)
 */
adminSecurityRouter.get("/activity", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { userId, userEmail, eventType, status, page = 1, limit = 50 } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit, 10) || 50));
    const skip = (pageNum - 1) * limitNum;

    if (isDbConnected()) {
      const query = {};

      if (userId && mongoose.isValidObjectId(userId)) {
        query.user = userId;
      }
      if (userEmail) {
        query.userEmail = { $regex: String(userEmail).trim(), $options: "i" };
      }
      if (eventType && eventType !== "ALL") {
        query.eventType = eventType;
      }
      if (status && status !== "ALL") {
        query.status = status;
      }

      const total = await SecurityLog.countDocuments(query);
      const logs = await SecurityLog.find(query)
        .populate("user", "name email accountNumber role")
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limitNum);

      return res.status(200).json({
        success: true,
        data: logs,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum) || 1
        },
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      data: [],
      pagination: { total: 0, page: 1, limit: limitNum, totalPages: 1 },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/admin/security/unlock-user
 * @desc    Admin unlock a temporarily locked customer account
 * @access  Private (Admin only)
 */
adminSecurityRouter.post("/unlock-user", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { userId, reason = "Administrative review and unlock" } = req.body;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        error: { message: "Valid userId is required.", statusCode: 400 }
      });
    }

    if (isDbConnected()) {
      const targetUser = await User.findById(userId);
      if (!targetUser) {
        return res.status(404).json({
          success: false,
          error: { message: "Target customer user not found.", statusCode: 404 }
        });
      }

      await targetUser.resetLoginAttempts();

      await recordSecurityEvent({
        user: targetUser,
        eventType: "ACCOUNT_UNLOCKED",
        status: "SUCCESS",
        req,
        metadata: {
          actorAdminId: req.user._id,
          actorAdminEmail: req.user.email,
          reason
        }
      });

      return res.status(200).json({
        success: true,
        message: `Account for ${targetUser.email} has been successfully unlocked.`,
        data: {
          userId: targetUser._id,
          email: targetUser.email,
          failedLoginAttempts: targetUser.failedLoginAttempts,
          lockUntil: targetUser.lockUntil
        },
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      message: "User unlocked (Demo mode).",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/admin/security/lock-user
 * @desc    Admin apply temporary lock/restriction on a customer account
 * @access  Private (Admin only)
 */
adminSecurityRouter.post("/lock-user", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { userId, durationMinutes = 15, reason = "Administrative security hold" } = req.body;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(400).json({
        success: false,
        error: { message: "Valid userId is required.", statusCode: 400 }
      });
    }

    if (isDbConnected()) {
      const targetUser = await User.findById(userId);
      if (!targetUser) {
        return res.status(404).json({
          success: false,
          error: { message: "Target customer user not found.", statusCode: 404 }
        });
      }

      const lockDurationMs = Math.max(1, parseInt(durationMinutes, 10)) * 60 * 1000;
      targetUser.lockUntil = new Date(Date.now() + lockDurationMs);
      await targetUser.save();

      await recordSecurityEvent({
        user: targetUser,
        eventType: "ACCOUNT_LOCKED",
        status: "WARNING",
        req,
        metadata: {
          actorAdminId: req.user._id,
          actorAdminEmail: req.user.email,
          durationMinutes,
          reason
        }
      });

      return res.status(200).json({
        success: true,
        message: `Account for ${targetUser.email} temporarily restricted until ${targetUser.lockUntil.toISOString()}.`,
        data: {
          userId: targetUser._id,
          email: targetUser.email,
          lockUntil: targetUser.lockUntil
        },
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      message: "User locked (Demo mode).",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

// Also mount admin sub-router on the main router for /api/security/admin/*
router.use("/admin", adminSecurityRouter);

export default router;
