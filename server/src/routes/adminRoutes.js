import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth, requireAdmin, getDesignatedAdminEmail } from "../middleware/authMiddleware.js";
import { isDbConnected } from "../config/db.js";

// Models
import User from "../models/User.js";
import { Account } from "../models/Account.js";
import { Transaction } from "../models/Transaction.js";
import { SupportTicket } from "../models/SupportTicket.js";
import { Notification } from "../models/Notification.js";
import { Card } from "../models/Card.js";
import ImportBatch from "../models/ImportBatch.js";
import NexAIMessage from "../models/NexAIMessage.js";
import SecurityLog from "../models/SecurityLog.js";
import Session from "../models/Session.js";
import { AccountApplication } from "../models/AccountApplication.js";
import { AccountClosureRequest } from "../models/AccountClosureRequest.js";
import { getActiveTransactionQuery } from "../utils/activeTransactionQuery.js";

// Utilities & Services
import { recordSecurityEvent, validatePasswordStrength } from "../utils/securityUtils.js";
import { getActiveAiProvider } from "../services/aiProvider.js";
import {
  listFallbackUsers,
  findUserByEmail as findFallbackUserByEmail,
  findUserById as findFallbackUserById,
  createUser as createFallbackUser,
  updateFallbackUser,
  deactivateFallbackUser
} from "../data/userStore.js";

const router = Router();

// Strict RBAC Enforcement: Every endpoint in adminRoutes requires authenticated admin role
router.use(requireAuth);
router.use(requireAdmin);

// =============================================================================
// 1. ADMIN DASHBOARD & EXECUTIVE METRICS
// =============================================================================

/**
 * @route   GET /api/admin/dashboard
 * @desc    Retrieve real MongoDB-derived operational metrics
 * @access  Private (Admin only)
 */
router.get("/dashboard", async (req, res, next) => {
  try {
    if (!isDbConnected()) {
      const fbUsers = listFallbackUsers();
      return res.status(200).json({
        success: true,
        source: "In-Memory Simulation",
        data: {
          users: {
            totalUsers: fbUsers.length,
            activeUsers: fbUsers.filter((u) => u.accountStatus === "Active").length,
            suspendedUsers: fbUsers.filter((u) => u.accountStatus === "Suspended").length,
            customers: fbUsers.filter((u) => u.role === "customer").length,
            admins: fbUsers.filter((u) => u.role === "admin").length
          },
          accounts: { totalAccounts: 2, internalAccounts: 2, externalAccounts: 0, totalInternalBalance: 125000 },
          transactions: { totalTransactions: 5, completedTransactions: 5, pendingTransactions: 0, totalVolume: 45000, monthlyTrends: [] },
          imports: { totalBatches: 0, totalImportedRows: 0 },
          support: { totalTickets: 0, openTickets: 0, inReviewTickets: 0, resolvedTickets: 0 },
          nexai: { totalQueries: 0, blockedQueries: 0, activeProvider: "Deterministic Rule Engine", dailyTrends: [] }
        }
      });
    }

    // 1. User metrics
    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      customersCount,
      adminsCount
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ accountStatus: "Active" }),
      User.countDocuments({ accountStatus: "Suspended" }),
      User.countDocuments({ role: "customer" }),
      User.countDocuments({ role: "admin" })
    ]);

    // 2. Account metrics
    const [
      totalAccounts,
      internalAccounts,
      externalAccounts,
      balanceAgg
    ] = await Promise.all([
      Account.countDocuments(),
      Account.countDocuments({ isExternal: false }),
      Account.countDocuments({ isExternal: true }),
      Account.aggregate([
        { $match: { isExternal: false } },
        { $group: { _id: null, total: { $sum: "$balance" } } }
      ])
    ]);
    const totalInternalBalance = balanceAgg[0]?.total || 0;

    const { startDate, endDate } = req.query;
    const txFilter = {};
    if (startDate || endDate) {
      txFilter.date = {};
      if (startDate) txFilter.date.$gte = new Date(startDate);
      if (endDate) {
        const eDate = new Date(endDate);
        eDate.setHours(23, 59, 59, 999);
        txFilter.date.$lte = eDate;
      }
    }

    // 3. Transaction metrics
    const [
      totalTransactions,
      completedTransactions,
      pendingTransactions,
      reversedOrFailedTransactions,
      txVolumeAgg,
      monthlyTrendsAgg
    ] = await Promise.all([
      Transaction.countDocuments(txFilter),
      Transaction.countDocuments({ ...txFilter, status: "Completed" }),
      Transaction.countDocuments({ ...txFilter, status: "Pending" }),
      Transaction.countDocuments({ ...txFilter, status: { $in: ["Failed", "Cancelled", "Reversed"] } }),
      Transaction.aggregate([
        { $match: { ...txFilter, ...getActiveTransactionQuery() } },
        { $group: { _id: null, total: { $sum: "$amount" } } }
      ]),
      // Past 6 months transaction volume trends
      Transaction.aggregate([
        { $match: { ...txFilter, ...getActiveTransactionQuery() } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$date" } },
            volume: { $sum: "$amount" },
            count: { $sum: 1 }
          }
        },
        { $sort: { _id: 1 } },
        { $limit: 6 }
      ])
    ]);

    const totalVolume = txVolumeAgg[0]?.total || 0;
    const monthlyTrends = monthlyTrendsAgg.map((item) => ({
      month: item._id,
      volume: Math.round(item.volume * 100) / 100,
      count: item.count
    }));

    // 4. Statement Import metrics
    const [totalBatches, importRowsAgg] = await Promise.all([
      ImportBatch.countDocuments(),
      ImportBatch.aggregate([
        { $group: { _id: null, total: { $sum: "$importedRows" } } }
      ])
    ]);
    const totalImportedRows = importRowsAgg[0]?.total || 0;

    // 5. Support Ticket metrics
    const [
      totalTickets,
      openTickets,
      inReviewTickets,
      resolvedTickets
    ] = await Promise.all([
      SupportTicket.countDocuments(),
      SupportTicket.countDocuments({ status: "Open" }),
      SupportTicket.countDocuments({ status: { $in: ["In Review", "In Progress"] } }),
      SupportTicket.countDocuments({ status: { $in: ["Resolved", "Closed"] } })
    ]);

    // 6. NexAI metrics
    const [totalQueries, blockedQueries, nexAiDayAgg] = await Promise.all([
      NexAIMessage.countDocuments({ role: "user" }),
      SecurityLog.countDocuments({ eventType: "PROMPT_INJECTION_BLOCKED" }),
      NexAIMessage.aggregate([
        { $match: { role: "user" } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            count: { $sum: 1 }
          }
        },
        { $sort: { _id: -1 } },
        { $limit: 7 }
      ])
    ]);

    const providerInfo = getActiveAiProvider();

    res.status(200).json({
      success: true,
      source: "MongoDB Atlas Live",
      data: {
        users: {
          totalUsers,
          activeUsers,
          suspendedUsers,
          customers: customersCount,
          admins: adminsCount
        },
        accounts: {
          totalAccounts,
          internalAccounts,
          externalAccounts,
          totalInternalBalance: Math.round(totalInternalBalance * 100) / 100
        },
        transactions: {
          totalTransactions,
          completedTransactions,
          pendingTransactions,
          reversedOrFailedTransactions,
          totalVolume: Math.round(totalVolume * 100) / 100,
          monthlyTrends
        },
        imports: {
          totalBatches,
          totalImportedRows
        },
        support: {
          totalTickets,
          openTickets,
          inReviewTickets,
          resolvedTickets
        },
        nexai: {
          totalQueries,
          blockedQueries,
          activeProvider: providerInfo.providerLabel,
          isLiveLLM: providerInfo.isLiveLLM,
          dailyTrends: nexAiDayAgg.reverse().map((d) => ({ date: d._id, count: d.count }))
        }
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// 2. USER MANAGEMENT
// =============================================================================

/**
 * @route   GET /api/admin/users
 * @desc    Paginated customer and staff user roster with search and status filters
 * @access  Private (Admin only)
 */
router.get("/users", async (req, res, next) => {
  try {
    const { search, status, role, page = 1, limit = 20, sortBy = "createdAt", sortOrder = "desc" } = req.query;

    const allowedSortFields = ["createdAt", "lastLoginAt", "name", "email", "role", "accountStatus", "balance"];
    const safeSortBy = allowedSortFields.includes(sortBy) ? sortBy : "createdAt";
    const safeSortDir = sortOrder === "asc" ? 1 : -1;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const filter = {};

    if (status && status !== "all") {
      filter.accountStatus = status;
    }

    if (role && role !== "all") {
      filter.role = role;
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { name: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } },
        { accountNumber: { $regex: q, $options: "i" } },
        { mobile: { $regex: q, $options: "i" } }
      ];
    }

    if (isDbConnected()) {
      const total = await User.countDocuments(filter);
      const users = await User.find(filter)
        .select("-password -__v") // Never expose passwords, hashes, or secrets
        .sort({ [safeSortBy]: safeSortDir })
        .skip(skip)
        .limit(limitNum);

      return res.status(200).json({
        success: true,
        count: users.length,
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum) || 1,
        data: users
      });
    }

    const fallbackList = listFallbackUsers({ search, status, role });
    const pagedFallback = fallbackList.slice(skip, skip + limitNum);
    res.status(200).json({
      success: true,
      count: pagedFallback.length,
      total: fallbackList.length,
      page: pageNum,
      totalPages: Math.ceil(fallbackList.length / limitNum) || 1,
      data: pagedFallback
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/admin/users/:id
 * @desc    Retrieve full customer dossier including linked accounts and recent statistics
 * @access  Private (Admin only)
 */
router.get("/users/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        error: { message: "Invalid user identifier specified.", statusCode: 400 }
      });
    }

    if (isDbConnected()) {
      const user = await User.findById(id).select("-password -__v");
      if (!user) {
        return res.status(404).json({
          success: false,
          error: { message: "User not found.", statusCode: 404 }
        });
      }

      const [accounts, cardCount, txCount, ticketCount, recentLogs] = await Promise.all([
        Account.find({ user: id }).select("-__v"),
        Card.countDocuments({ user: id }),
        Transaction.countDocuments({ user: id }),
        SupportTicket.countDocuments({ user: id }),
        SecurityLog.find({ user: id }).sort({ timestamp: -1 }).limit(5)
      ]);

      return res.status(200).json({
        success: true,
        data: {
          user,
          accounts,
          summary: {
            cardCount,
            txCount,
            ticketCount
          },
          recentSecurityEvents: recentLogs
        }
      });
    }

    res.status(404).json({ success: false, error: { message: "Database offline", statusCode: 503 } });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/admin/users/:id/status
 * @desc    Suspend or reactivate user account with audit trail
 * @access  Private (Admin only)
 */
router.patch("/users/:id/status", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, reason } = req.body;

    if (!["Active", "Suspended", "Deactivated"].includes(status)) {
      return res.status(400).json({
        success: false,
        error: { message: "Status must be 'Active', 'Suspended', or 'Deactivated'.", statusCode: 400 }
      });
    }

    // Guard: Prevent admin from suspending themselves
    if (req.user && (req.user._id?.toString() === id || req.user.id?.toString() === id)) {
      return res.status(400).json({
        success: false,
        error: { message: "Administrative safeguard: You cannot suspend or deactivate your own administrative account.", statusCode: 400 }
      });
    }

    if (isDbConnected()) {
      const user = await User.findById(id);
      if (!user) {
        return res.status(404).json({
          success: false,
          error: { message: "Target user not found.", statusCode: 404 }
        });
      }

      const previousStatus = user.accountStatus;
      user.accountStatus = status;
      await user.save();

      // Record administrative audit trail in SecurityLog
      await recordSecurityEvent({
        user: req.user,
        eventType: "ADMIN_ACTION",
        status: "SUCCESS",
        req,
        metadata: {
          action: status === "Suspended" ? "USER_SUSPENSION" : "USER_REACTIVATION",
          targetUserId: user._id.toString(),
          targetEmail: user.email,
          previousStatus,
          newStatus: status,
          reason: reason || "Administrative action executed by admin console"
        }
      });

      // Send in-app notification to customer
      await Notification.create({
        user: user._id,
        title: status === "Suspended" ? "Account Access Suspended" : "Account Reactivated",
        message:
          status === "Suspended"
            ? `Your banking access has been suspended. Reason: ${reason || "Administrative review"}. Please contact customer support.`
            : "Your account access has been reactivated. You may now perform normal banking operations.",
        type: "security"
      }).catch(() => { });

      const sanitizedUser = user.toJSON();
      delete sanitizedUser.password;

      return res.status(200).json({
        success: true,
        message: `User account successfully marked as ${status}.`,
        data: sanitizedUser
      });
    }

    res.status(200).json({
      success: true,
      message: `User status updated to ${status} (demo mode).`
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/admin/users/:id/role
 * @desc    Update user authorization role (customer vs admin) with self-modification prevention
 * @access  Private (Admin only)
 */
router.patch("/users/:id/role", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { role, reason } = req.body;

    if (!["customer", "admin"].includes(role)) {
      return res.status(400).json({
        success: false,
        error: { message: "Role must be either 'customer' or 'admin'.", statusCode: 400 }
      });
    }

    // Safeguard: Prevent admin from modifying their own role
    if (req.user && (req.user._id?.toString() === id || req.user.id?.toString() === id)) {
      return res.status(400).json({
        success: false,
        error: { message: "Administrative safeguard: You cannot modify your own administrative role.", statusCode: 400 }
      });
    }

    if (isDbConnected()) {
      const user = await User.findById(id);
      if (!user) {
        return res.status(404).json({
          success: false,
          error: { message: "Target user not found.", statusCode: 404 }
        });
      }

      const previousRole = user.role;
      user.role = role;
      await user.save();

      // Record administrative audit trail
      await recordSecurityEvent({
        user: req.user,
        eventType: "ADMIN_ACTION",
        status: "SUCCESS",
        req,
        metadata: {
          action: "USER_ROLE_CHANGE",
          targetUserId: user._id.toString(),
          targetEmail: user.email,
          previousRole,
          newRole: role,
          reason: reason || "Role updated via admin console"
        }
      });

      return res.status(200).json({
        success: true,
        message: `User role successfully updated to ${role}.`,
        data: { id: user._id, role: user.role }
      });
    }

    res.status(200).json({ success: true, message: `User role updated to ${role} (demo mode).` });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/admin/users
 * @desc    Create a new user account securely (hashes password via Mongoose pre-save hook)
 * @access  Private (Admin only)
 */
router.post("/users", async (req, res, next) => {
  try {
    const {
      name,
      email,
      password,
      role = "customer",
      accountStatus = "Active",
      mobile = "",
      accountType = "Savings Account"
    } = req.body || {};

    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "").trim().toLowerCase();

    if (cleanName.length < 2 || cleanName.length > 100) {
      return res.status(400).json({
        success: false,
        error: { message: "Full name must be between 2 and 100 characters.", statusCode: 400 }
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        error: { message: "Please provide a valid email address.", statusCode: 400 }
      });
    }

    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      return res.status(400).json({
        success: false,
        error: { message: strength.message, statusCode: 400 }
      });
    }

    if (!["customer", "admin"].includes(role)) {
      return res.status(400).json({
        success: false,
        error: { message: "Role must be either 'customer' or 'admin'.", statusCode: 400 }
      });
    }

    const designatedEmail = getDesignatedAdminEmail();
    if (role === "admin" && cleanEmail !== designatedEmail) {
      return res.status(400).json({
        success: false,
        error: {
          message: `Privilege safeguard: Admin Panel role can only be assigned to the designated administrator email (${designatedEmail}).`,
          statusCode: 400
        }
      });
    }

    if (!["Active", "Suspended", "Deactivated"].includes(accountStatus)) {
      return res.status(400).json({
        success: false,
        error: { message: "Account status must be 'Active', 'Suspended', or 'Deactivated'.", statusCode: 400 }
      });
    }

    if (!isDbConnected()) {
      const existingFallback = findFallbackUserByEmail(cleanEmail);
      if (existingFallback) {
        return res.status(409).json({
          success: false,
          error: { message: "A user with this email address already exists.", statusCode: 409 }
        });
      }
      const created = await createFallbackUser({
        fullName: cleanName,
        email: cleanEmail,
        password,
        mobile: String(mobile || "").trim(),
        accountType,
        role,
        accountStatus
      });
      return res.status(201).json({
        success: true,
        message: `User '${created.name}' created successfully.`,
        data: created
      });
    }

    const existing = await User.findOne({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: { message: "A user with this email address already exists.", statusCode: 409 }
      });
    }

    // Generate unique account number
    let accountNumber = `NB${Math.floor(100000 + Math.random() * 900000)}`;
    for (let i = 0; i < 5; i++) {
      const clash = await User.findOne({ accountNumber });
      if (!clash) break;
      accountNumber = `NB${Math.floor(100000 + Math.random() * 900000)}`;
    }

    const avatar =
      cleanName
        .split(/\s+/)
        .map((p) => p[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "NX";

    const createdUser = await User.create({
      name: cleanName,
      email: cleanEmail,
      password,
      mobile: String(mobile || "").trim(),
      accountNumber,
      accountType: ["Savings Account", "Current Account", "Checking Account", "Premier Checking Account"].includes(accountType)
        ? accountType
        : "Savings Account",
      accountStatus,
      balance: 0,
      currency: "INR",
      avatar,
      role
    });

    await Account.create({
      user: createdUser._id,
      accountNumber: createdUser.accountNumber,
      accountType: createdUser.accountType,
      nickname: "Primary Account",
      balance: createdUser.balance,
      currency: createdUser.currency,
      accountStatus: createdUser.accountStatus,
      isPrimary: true,
      isExternal: false
    }).catch(() => { });

    await recordSecurityEvent({
      user: req.user,
      eventType: "ADMIN_ACTION",
      status: "SUCCESS",
      req,
      metadata: {
        action: "USER_CREATED",
        targetUserId: createdUser._id.toString(),
        targetEmail: createdUser.email,
        assignedRole: createdUser.role,
        accountStatus: createdUser.accountStatus
      }
    });

    const sanitizedUser = createdUser.toJSON();
    delete sanitizedUser.password;

    return res.status(201).json({
      success: true,
      message: `User '${createdUser.name}' created successfully.`,
      data: sanitizedUser
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/admin/users/:id
 * @desc    Update user profile, role, and account status with safety guards
 * @access  Private (Admin only)
 */
router.patch("/users/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { name, email, mobile, role, accountStatus, reason } = req.body || {};

    const currentAdminId = req.user?._id?.toString() || req.user?.id?.toString();
    const isSelf = currentAdminId === id;

    if (!isDbConnected()) {
      const fbUser = findFallbackUserById(id);
      if (!fbUser) {
        return res.status(404).json({
          success: false,
          error: { message: "Target user not found.", statusCode: 404 }
        });
      }
      if (isSelf && ((role && role !== fbUser.role) || (accountStatus && accountStatus !== "Active"))) {
        return res.status(400).json({
          success: false,
          error: { message: "Administrative safeguard: You cannot modify your own role or status.", statusCode: 400 }
        });
      }
      const cleanEmail = email !== undefined ? String(email).trim().toLowerCase() : fbUser.email;
      if (cleanEmail !== fbUser.email && findFallbackUserByEmail(cleanEmail)) {
        return res.status(409).json({
          success: false,
          error: { message: "Another user is already registered with this email address.", statusCode: 409 }
        });
      }
      const updated = updateFallbackUser(id, {
        ...(name !== undefined ? { name: String(name).trim() } : {}),
        ...(email !== undefined ? { email: cleanEmail } : {}),
        ...(mobile !== undefined ? { mobile: String(mobile).trim() } : {}),
        ...(role !== undefined ? { role } : {}),
        ...(accountStatus !== undefined ? { accountStatus } : {})
      });
      return res.status(200).json({
        success: true,
        message: `User '${updated.name}' updated successfully.`,
        data: updated
      });
    }

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        error: { message: "Invalid user identifier specified.", statusCode: 400 }
      });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { message: "Target user not found.", statusCode: 404 }
      });
    }

    // Validate & apply name
    if (name !== undefined) {
      const cleanName = String(name).trim();
      if (cleanName.length < 2 || cleanName.length > 100) {
        return res.status(400).json({
          success: false,
          error: { message: "Full name must be between 2 and 100 characters.", statusCode: 400 }
        });
      }
      user.name = cleanName;
    }

    // Validate & apply email uniqueness
    if (email !== undefined) {
      const cleanEmail = String(email).trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return res.status(400).json({
          success: false,
          error: { message: "Please provide a valid email address.", statusCode: 400 }
        });
      }
      if (cleanEmail !== user.email) {
        const duplicate = await User.findOne({ email: cleanEmail, _id: { $ne: id } });
        if (duplicate) {
          return res.status(409).json({
            success: false,
            error: { message: "Another user is already registered with this email address.", statusCode: 409 }
          });
        }
        user.email = cleanEmail;
      }
    }

    if (mobile !== undefined) {
      user.mobile = String(mobile).trim();
    }

    const nextRole = role !== undefined ? role : user.role;
    const nextStatus = accountStatus !== undefined ? accountStatus : user.accountStatus;

    if (!["customer", "admin"].includes(nextRole)) {
      return res.status(400).json({
        success: false,
        error: { message: "Role must be either 'customer' or 'admin'.", statusCode: 400 }
      });
    }

    if (!["Active", "Suspended", "Deactivated"].includes(nextStatus)) {
      return res.status(400).json({
        success: false,
        error: { message: "Account status must be 'Active', 'Suspended', or 'Deactivated'.", statusCode: 400 }
      });
    }

    const designatedEmail = getDesignatedAdminEmail();
    if (nextRole === "admin" && user.email.toLowerCase() !== designatedEmail) {
      return res.status(400).json({
        success: false,
        error: {
          message: `Privilege safeguard: Admin role is restricted to the designated administrator email (${designatedEmail}).`,
          statusCode: 400
        }
      });
    }

    // Self-protection guards
    if (isSelf && nextRole !== user.role) {
      return res.status(400).json({
        success: false,
        error: { message: "Administrative safeguard: You cannot modify your own role.", statusCode: 400 }
      });
    }
    if (isSelf && nextStatus !== "Active") {
      return res.status(400).json({
        success: false,
        error: { message: "Administrative safeguard: You cannot suspend or deactivate your own account.", statusCode: 400 }
      });
    }

    // Last-active-admin protection
    const wasActiveAdmin = user.role === "admin" && user.accountStatus === "Active";
    const willBeActiveAdmin = nextRole === "admin" && nextStatus === "Active";
    if (wasActiveAdmin && !willBeActiveAdmin) {
      const otherActiveAdmins = await User.countDocuments({
        role: "admin",
        accountStatus: "Active",
        _id: { $ne: id }
      });
      if (otherActiveAdmins === 0) {
        return res.status(400).json({
          success: false,
          error: { message: "Administrative safeguard: Cannot demote or deactivate the last active administrator.", statusCode: 400 }
        });
      }
    }

    const previousState = {
      name: user.name,
      email: user.email,
      role: user.role,
      accountStatus: user.accountStatus
    };

    user.role = nextRole;
    user.accountStatus = nextStatus;
    await user.save();

    if (nextStatus !== "Active") {
      await Session.updateMany({ user: id, status: "active" }, { $set: { status: "revoked" } }).catch(() => { });
    }

    await recordSecurityEvent({
      user: req.user,
      eventType: "ADMIN_ACTION",
      status: "SUCCESS",
      req,
      metadata: {
        action: "USER_UPDATED",
        targetUserId: user._id.toString(),
        targetEmail: user.email,
        previousState,
        newRole: user.role,
        newStatus: user.accountStatus,
        reason: reason || "User record updated via Admin Panel"
      }
    });

    const sanitizedUser = user.toJSON();
    delete sanitizedUser.password;

    return res.status(200).json({
      success: true,
      message: `User '${user.name}' updated successfully.`,
      data: sanitizedUser
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/admin/users/:id
 * @desc    Safely deactivate (soft-delete) a user while preserving financial ledger and audit history
 * @access  Private (Admin only)
 */
router.delete("/users/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body || {};

    const currentAdminId = req.user?._id?.toString() || req.user?.id?.toString();
    if (currentAdminId === id) {
      return res.status(400).json({
        success: false,
        error: { message: "Administrative safeguard: You cannot delete or deactivate your own administrator account.", statusCode: 400 }
      });
    }

    if (!isDbConnected()) {
      const fbUser = findFallbackUserById(id);
      if (!fbUser) {
        return res.status(404).json({
          success: false,
          error: { message: "Target user not found.", statusCode: 404 }
        });
      }
      const deactivated = deactivateFallbackUser(id);
      return res.status(200).json({
        success: true,
        message: `User '${deactivated.name}' has been safely deactivated. Financial and audit records remain intact.`,
        data: deactivated
      });
    }

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        error: { message: "Invalid user identifier specified.", statusCode: 400 }
      });
    }

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        error: { message: "Target user not found.", statusCode: 404 }
      });
    }

    if (user.role === "admin" && user.accountStatus === "Active") {
      const otherActiveAdmins = await User.countDocuments({
        role: "admin",
        accountStatus: "Active",
        _id: { $ne: id }
      });
      if (otherActiveAdmins === 0) {
        return res.status(400).json({
          success: false,
          error: { message: "Administrative safeguard: Cannot delete or deactivate the last active administrator.", statusCode: 400 }
        });
      }
    }

    const previousStatus = user.accountStatus;
    user.accountStatus = "Deactivated";
    await user.save();

    // Revoke active sessions for the deactivated user
    await Session.updateMany({ user: id, status: "active" }, { $set: { status: "revoked" } }).catch(() => { });

    await recordSecurityEvent({
      user: req.user,
      eventType: "ADMIN_ACTION",
      status: "SUCCESS",
      req,
      metadata: {
        action: "USER_DEACTIVATED",
        targetUserId: user._id.toString(),
        targetEmail: user.email,
        previousStatus,
        newStatus: "Deactivated",
        reason: reason || "User safely deactivated via Admin Panel (financial records preserved)"
      }
    });

    const sanitizedUser = user.toJSON();
    delete sanitizedUser.password;

    return res.status(200).json({
      success: true,
      message: `User '${user.name}' has been safely deactivated. Financial and audit records remain intact.`,
      data: sanitizedUser
    });
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// 3. TRANSACTION MONITORING & IMMUTABLE REVERSAL WORKFLOW
// =============================================================================

/**
 * @route   GET /api/admin/transactions
 * @desc    Global transaction firehose with search, filter, and audit information
 * @access  Private (Admin only)
 */
router.get("/transactions", async (req, res, next) => {
  try {
    const {
      search,
      status,
      type,
      sourceType,
      startDate,
      endDate,
      minAmount,
      maxAmount,
      page = 1,
      limit = 20
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const filter = {};

    if (status && status !== "all") {
      filter.status = status;
    }

    if (type && type !== "all") {
      filter.type = type.toLowerCase();
    }

    if (sourceType && sourceType !== "all") {
      filter.sourceType = sourceType;
    }

    if (startDate || endDate) {
      filter.date = {};
      if (startDate) filter.date.$gte = new Date(startDate);
      if (endDate) {
        const eDate = new Date(endDate);
        eDate.setHours(23, 59, 59, 999);
        filter.date.$lte = eDate;
      }
    }

    if (minAmount || maxAmount) {
      filter.amount = {};
      if (minAmount) filter.amount.$gte = Number(minAmount);
      if (maxAmount) filter.amount.$lte = Number(maxAmount);
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { transactionId: { $regex: q, $options: "i" } },
        { title: { $regex: q, $options: "i" } },
        { category: { $regex: q, $options: "i" } },
        { description: { $regex: q, $options: "i" } },
        { sourceAccount: { $regex: q, $options: "i" } }
      ];
    }

    if (isDbConnected()) {
      const total = await Transaction.countDocuments(filter);
      const transactions = await Transaction.find(filter)
        .populate("user", "name email accountNumber")
        .sort({ date: -1 })
        .skip(skip)
        .limit(limitNum);

      const enriched = transactions.map((tx) => {
        const item = tx.toObject ? tx.toObject() : { ...tx };
        const flags = [];
        if (Number(item.amount) >= 50000) {
          flags.push({ code: "HIGH_VALUE", label: "High Value (≥ ₹50,000)", severity: "warning" });
        }
        if (item.isReversed || item.status === "Reversed") {
          flags.push({ code: "REVERSED", label: "Reversed Transaction", severity: "info" });
        }
        if (item.status === "Failed" || item.status === "Cancelled") {
          flags.push({ code: "FAILED", label: "Failed / Cancelled", severity: "danger" });
        }
        if (item.sourceType === "statement_import") {
          flags.push({ code: "IMPORTED", label: "Imported Statement Row", severity: "neutral" });
        }
        item.suspiciousFlags = flags;
        return item;
      });

      return res.status(200).json({
        success: true,
        count: enriched.length,
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum) || 1,
        data: enriched
      });
    }

    const fallbackList = listFallbackUsers({ search, status, role });
    const pagedFallback = fallbackList.slice(skip, skip + limitNum);
    res.status(200).json({
      success: true,
      count: pagedFallback.length,
      total: fallbackList.length,
      page: pageNum,
      totalPages: Math.ceil(fallbackList.length / limitNum) || 1,
      data: pagedFallback
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/admin/transactions/:id
 * @desc    Get detailed transaction record with audit and reversal information
 * @access  Private (Admin only)
 */
router.get("/transactions/:id", async (req, res, next) => {
  try {
    const { id } = req.params;

    if (isDbConnected()) {
      let tx = null;
      if (mongoose.isValidObjectId(id)) {
        tx = await Transaction.findById(id).populate("user", "name email accountNumber");
      }
      if (!tx) {
        tx = await Transaction.findOne({ transactionId: id }).populate("user", "name email accountNumber");
      }

      if (!tx) {
        return res.status(404).json({
          success: false,
          error: { message: "Transaction record not found.", statusCode: 404 }
        });
      }

      return res.status(200).json({
        success: true,
        data: tx
      });
    }

    res.status(404).json({ success: false, error: { message: "Database offline", statusCode: 503 } });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/admin/transactions/:id/reverse
 * @desc    Execute traceable reversal for a transaction without deleting ledger records
 * @access  Private (Admin only)
 */
router.post("/transactions/:id/reverse", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "An administrative reason is required to execute a ledger reversal.", statusCode: 400 }
      });
    }

    if (isDbConnected()) {
      let originalTx = null;
      if (mongoose.isValidObjectId(id)) {
        originalTx = await Transaction.findById(id);
      }
      if (!originalTx) {
        originalTx = await Transaction.findOne({ transactionId: id });
      }

      if (!originalTx) {
        return res.status(404).json({
          success: false,
          error: { message: "Target transaction record not found.", statusCode: 404 }
        });
      }

      if (originalTx.isReversed) {
        return res.status(400).json({
          success: false,
          error: {
            message: `Transaction ${originalTx.transactionId} has already been reversed on ${originalTx.reversedAt}.`,
            statusCode: 400
          }
        });
      }

      // 1. Generate unique reversal transaction identifier
      const reversalTxId = `REV-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

      // 2. Mark original transaction as reversed
      originalTx.isReversed = true;
      originalTx.status = "Reversed";
      originalTx.reversalReason = reason.trim();
      originalTx.reversedBy = req.user._id || req.user.id;
      originalTx.reversedAt = new Date();
      originalTx.reversalTransactionId = reversalTxId;
      await originalTx.save();

      // 3. Create compensating reversal transaction record in ledger
      const isOriginalExpense = originalTx.type === "expense" || originalTx.type === "debit";
      const reversalType = isOriginalExpense ? "income" : "expense";

      const reversalTx = await Transaction.create({
        user: originalTx.user,
        account: originalTx.account,
        sourceAccount: originalTx.sourceAccount,
        destinationAccount: originalTx.destinationAccount || null,
        transactionId: reversalTxId,
        originalTransactionId: originalTx.transactionId,
        title: `Reversal: ${originalTx.title}`,
        category: "Adjustment",
        type: reversalType,
        amount: originalTx.amount,
        status: "Completed",
        paymentMethod: "Administrative Reversal",
        sourceType: originalTx.sourceType,
        description: `Administrative adjustment for transaction ${originalTx.transactionId}. Reason: ${reason.trim()}`,
        date: new Date()
      });

      // 4. Update customer balance on User / Account if native
      const userDoc = await User.findById(originalTx.user);
      if (userDoc) {
        if (reversalType === "income") {
          userDoc.balance = (userDoc.balance || 0) + originalTx.amount;
        } else {
          userDoc.balance = Math.max(0, (userDoc.balance || 0) - originalTx.amount);
        }
        await userDoc.save();
      }

      // 5. Record Administrative Security Audit Log
      await recordSecurityEvent({
        user: req.user,
        eventType: "ADMIN_ACTION",
        status: "SUCCESS",
        req,
        metadata: {
          action: "TRANSACTION_REVERSAL",
          originalTransactionId: originalTx.transactionId,
          reversalTransactionId: reversalTxId,
          amount: originalTx.amount,
          targetUser: originalTx.user.toString(),
          reason: reason.trim()
        }
      });

      // 6. Notify Customer
      await Notification.create({
        user: originalTx.user,
        title: `Transaction Reversal: ${originalTx.transactionId}`,
        message: `Your transaction of ₹${originalTx.amount} (${originalTx.title}) was reversed by bank administration. Reversal Ref: ${reversalTxId}.`,
        type: "transaction"
      }).catch(() => { });

      return res.status(200).json({
        success: true,
        message: `Ledger entry successfully reversed via compensatory transaction ${reversalTxId}.`,
        originalTransaction: originalTx,
        reversalTransaction: reversalTx
      });
    }

    res.status(200).json({
      success: true,
      message: "Transaction reversed (demo mode)."
    });
  } catch (error) {
    next(error);
  }
});

/**
 * Ledger Immutability Guard: Reject direct deletion or modification of financial ledger entries
 */
router.all("/transactions/:id/delete", (req, res) => {
  return res.status(405).json({
    success: false,
    error: {
      message: "Direct deletion of transaction records is strictly prohibited by core banking audit compliance. Use the traceable reversal workflow (POST /api/admin/transactions/:id/reverse).",
      statusCode: 405
    }
  });
});

router.delete("/transactions/:id", (req, res) => {
  return res.status(405).json({
    success: false,
    error: {
      message: "Direct deletion of transaction records is strictly prohibited by core banking audit compliance. Use the traceable reversal workflow (POST /api/admin/transactions/:id/reverse).",
      statusCode: 405
    }
  });
});

// =============================================================================
// 4. ACCOUNT MANAGEMENT & APPLICATION WORKFLOWS
// =============================================================================

/**
 * @route   GET /api/admin/accounts
 * @desc    Paginated list of all customer accounts with search, filter, and balance summaries
 * @access  Private (Admin only)
 */
router.get("/accounts", async (req, res, next) => {
  try {
    const { search, status, accountType, isExternal, page = 1, limit = 20, sortBy = "createdAt" } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const filter = {};

    if (status && status !== "all") {
      filter.accountStatus = status;
    }

    if (accountType && accountType !== "all") {
      filter.accountType = accountType;
    }

    if (isExternal !== undefined && isExternal !== "all") {
      filter.isExternal = isExternal === "true";
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { accountNumber: { $regex: q, $options: "i" } },
        { nickname: { $regex: q, $options: "i" } },
        { institutionName: { $regex: q, $options: "i" } }
      ];
    }

    if (isDbConnected()) {
      // Sync primary Account documents for any users that only have User-level account fields
      const existingAccountUserIds = await Account.distinct("user");
      const usersWithoutAccount = await User.find({
        _id: { $nin: existingAccountUserIds }
      }).select("name accountNumber accountType balance currency accountStatus");

      if (usersWithoutAccount.length > 0) {
        const docsToInsert = usersWithoutAccount.map((u) => ({
          user: u._id,
          accountNumber: u.accountNumber || `NB${Math.floor(1000000 + Math.random() * 9000000)}`,
          accountType: u.accountType || "Savings Account",
          nickname: "Primary Account",
          balance: u.balance !== undefined ? u.balance : 0,
          currency: u.currency || "INR",
          accountStatus: u.accountStatus || "Active",
          isPrimary: true,
          isExternal: false
        }));
        await Account.insertMany(docsToInsert, { ordered: false }).catch(() => { });
      }

      const total = await Account.countDocuments(filter);
      const accounts = await Account.find(filter)
        .populate("user", "name email accountNumber role")
        .sort({ [sortBy]: -1 })
        .skip(skip)
        .limit(limitNum);

      return res.status(200).json({
        success: true,
        count: accounts.length,
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum) || 1,
        data: accounts
      });
    }

    const fallbackUsers = listFallbackUsers({ search, status });
    const fallbackAccounts = fallbackUsers.map((u) => ({
      _id: `ACC-${u.id}`,
      accountNumber: u.accountNumber,
      accountType: u.accountType || "Savings Account",
      nickname: "Primary Account",
      balance: u.balance ?? 0,
      currency: u.currency || "INR",
      accountStatus: u.accountStatus || "Active",
      isPrimary: true,
      isExternal: false,
      user: {
        _id: u.id,
        name: u.name,
        email: u.email,
        accountNumber: u.accountNumber,
        role: u.role
      },
      createdAt: u.createdAt
    }));
    const pagedFallback = fallbackAccounts.slice(skip, skip + limitNum);
    res.status(200).json({
      success: true,
      count: pagedFallback.length,
      total: fallbackAccounts.length,
      page: pageNum,
      totalPages: Math.ceil(fallbackAccounts.length / limitNum) || 1,
      data: pagedFallback
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/admin/accounts/applications
 * @desc    Retrieve all customer account opening applications
 * @access  Private (Admin only)
 */
router.get("/accounts/applications", async (req, res, next) => {
  try {
    const { status, search, page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const filter = {};
    if (status && status !== "all") {
      filter.status = status;
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { applicationId: { $regex: q, $options: "i" } },
        { occupation: { $regex: q, $options: "i" } },
        { purpose: { $regex: q, $options: "i" } }
      ];
    }

    if (isDbConnected()) {
      const total = await AccountApplication.countDocuments(filter);
      const applications = await AccountApplication.find(filter)
        .populate("user", "name email accountNumber role")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum);

      return res.status(200).json({
        success: true,
        count: applications.length,
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum) || 1,
        data: applications
      });
    }

    res.status(200).json({ success: true, count: 0, total: 0, page: 1, totalPages: 1, data: [] });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/admin/accounts/applications/:applicationId/review
 * @desc    Approve or reject customer account opening application
 * @access  Private (Admin only)
 */
router.patch("/accounts/applications/:applicationId/review", async (req, res, next) => {
  try {
    const { applicationId } = req.params;
    const { action, status, adminRemarks } = req.body;
    const reviewStatus = action || status;

    if (!["Approved", "Rejected", "Under Review"].includes(reviewStatus)) {
      return res.status(400).json({
        success: false,
        error: { message: "Review action must be 'Approved', 'Rejected', or 'Under Review'.", statusCode: 400 }
      });
    }

    if (isDbConnected()) {
      let appDoc = null;
      if (mongoose.isValidObjectId(applicationId)) {
        appDoc = await AccountApplication.findById(applicationId);
      }
      if (!appDoc) {
        appDoc = await AccountApplication.findOne({ applicationId });
      }

      if (!appDoc) {
        return res.status(404).json({
          success: false,
          error: { message: "Account opening application not found.", statusCode: 404 }
        });
      }

      appDoc.status = reviewStatus;
      appDoc.adminRemarks = adminRemarks || "";
      appDoc.reviewedBy = req.user.name || "Administrator";
      appDoc.reviewedAt = new Date();

      let createdAccount = null;

      // If approved, create the new Account for customer
      if (reviewStatus === "Approved" && !appDoc.resultingAccountId) {
        const uniqueSuffix = `${Date.now().toString().slice(-4)}${Math.floor(100 + Math.random() * 900)}`;
        const generatedAccNumber = `NB${uniqueSuffix}`;

        createdAccount = await Account.create({
          user: appDoc.user,
          accountNumber: generatedAccNumber,
          accountType: appDoc.accountType || "Savings Account",
          nickname: `${appDoc.accountType} (${generatedAccNumber.slice(-4)})`,
          balance: Number(appDoc.initialDeposit || 1000),
          openingBalance: Number(appDoc.initialDeposit || 1000),
          isPrimary: false,
          accountStatus: "Active"
        });

        appDoc.resultingAccountNumber = generatedAccNumber;
        appDoc.resultingAccountId = createdAccount._id;
      }

      await appDoc.save();

      // Record administrative audit trail
      await recordSecurityEvent({
        user: req.user,
        eventType: "ADMIN_ACTION",
        status: "SUCCESS",
        req,
        metadata: {
          action: "APPLICATION_REVIEW",
          applicationId: appDoc.applicationId,
          targetUser: appDoc.user.toString(),
          reviewStatus,
          resultingAccountNumber: appDoc.resultingAccountNumber,
          adminRemarks: adminRemarks || ""
        }
      });

      // Notify customer
      await Notification.create({
        user: appDoc.user,
        title: `Account Application ${reviewStatus}`,
        message: reviewStatus === "Approved"
          ? `Congratulations! Your application for a ${appDoc.accountType} was approved. Your new account number is ${appDoc.resultingAccountNumber}.`
          : `Your account application (${appDoc.applicationId}) status is now ${reviewStatus}. Remarks: ${adminRemarks || "None"}.`,
        type: "system"
      }).catch(() => { });

      return res.status(200).json({
        success: true,
        message: `Account application marked as ${reviewStatus}.`,
        data: {
          application: appDoc,
          account: createdAccount
        }
      });
    }

    res.status(200).json({ success: true, message: `Application ${applicationId} marked as ${reviewStatus} (simulation).` });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/admin/accounts/closure-requests
 * @desc    Retrieve customer account closure requests
 * @access  Private (Admin only)
 */
router.get("/accounts/closure-requests", async (req, res, next) => {
  try {
    const { status, search, page = 1, limit = 20 } = req.query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const filter = {};
    if (status && status !== "all") {
      filter.status = status;
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { requestId: { $regex: q, $options: "i" } },
        { accountNumber: { $regex: q, $options: "i" } },
        { reason: { $regex: q, $options: "i" } }
      ];
    }

    if (isDbConnected()) {
      const total = await AccountClosureRequest.countDocuments(filter);
      const requests = await AccountClosureRequest.find(filter)
        .populate("user", "name email accountNumber role")
        .populate("account")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum);

      return res.status(200).json({
        success: true,
        count: requests.length,
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum) || 1,
        data: requests
      });
    }

    res.status(200).json({ success: true, count: 0, total: 0, page: 1, totalPages: 1, data: [] });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/admin/accounts/closure-requests/:requestId/review
 * @desc    Review and approve/reject account closure request
 * @access  Private (Admin only)
 */
router.patch("/accounts/closure-requests/:requestId/review", async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { action, status, adminRemarks } = req.body;
    const reviewStatus = action || status;

    if (!["Approved", "Rejected", "Under Review"].includes(reviewStatus)) {
      return res.status(400).json({
        success: false,
        error: { message: "Review action must be 'Approved', 'Rejected', or 'Under Review'.", statusCode: 400 }
      });
    }

    if (isDbConnected()) {
      let closureReq = null;
      if (mongoose.isValidObjectId(requestId)) {
        closureReq = await AccountClosureRequest.findById(requestId);
      }
      if (!closureReq) {
        closureReq = await AccountClosureRequest.findOne({ requestId });
      }

      if (!closureReq) {
        return res.status(404).json({
          success: false,
          error: { message: "Closure request not found.", statusCode: 404 }
        });
      }

      closureReq.status = reviewStatus;
      closureReq.adminRemarks = adminRemarks || "";
      closureReq.reviewedAt = new Date();

      if (reviewStatus === "Approved") {
        const targetAccount = await Account.findById(closureReq.account);
        if (targetAccount) {
          targetAccount.accountStatus = "Closed";
          targetAccount.closureReason = closureReq.reason;
          targetAccount.closedAt = new Date();
          await targetAccount.save();
        }
      }

      await closureReq.save();

      // Record administrative audit trail
      await recordSecurityEvent({
        user: req.user,
        eventType: "ADMIN_ACTION",
        status: "SUCCESS",
        req,
        metadata: {
          action: "CLOSURE_REQUEST_REVIEW",
          requestId: closureReq.requestId,
          accountNumber: closureReq.accountNumber,
          targetUser: closureReq.user.toString(),
          reviewStatus,
          adminRemarks: adminRemarks || ""
        }
      });

      // Notify customer
      await Notification.create({
        user: closureReq.user,
        title: `Account Closure Request ${reviewStatus}`,
        message: reviewStatus === "Approved"
          ? `Your account (${closureReq.accountNumber}) has been closed. Historical ledger records remain safely archived.`
          : `Your account closure request (${closureReq.requestId}) was ${reviewStatus}. Remarks: ${adminRemarks || "None"}.`,
        type: "system"
      }).catch(() => { });

      return res.status(200).json({
        success: true,
        message: `Account closure request marked as ${reviewStatus}.`,
        data: closureReq
      });
    }

    res.status(200).json({ success: true, message: `Closure request ${requestId} marked as ${reviewStatus} (simulation).` });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/admin/accounts/:id
 * @desc    Get detailed customer account record
 * @access  Private (Admin only)
 */
router.get("/accounts/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    if (isDbConnected()) {
      let account = null;
      if (mongoose.isValidObjectId(id)) {
        account = await Account.findById(id).populate("user", "name email accountNumber role");
      }
      if (!account) {
        account = await Account.findOne({ accountNumber: id }).populate("user", "name email accountNumber role");
      }
      if (!account) {
        return res.status(404).json({ success: false, error: { message: "Account not found.", statusCode: 404 } });
      }
      return res.status(200).json({ success: true, data: account });
    }
    res.status(404).json({ success: false, error: { message: "Database offline", statusCode: 503 } });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/admin/accounts/:id/status
 * @desc    Freeze, unfreeze, or update customer account status with audit logging
 * @access  Private (Admin only)
 */
router.patch("/accounts/:id/status", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, reason } = req.body;

    if (!["Active", "Suspended", "Closed", "Dormant"].includes(status)) {
      return res.status(400).json({
        success: false,
        error: { message: "Status must be 'Active', 'Suspended', 'Closed', or 'Dormant'.", statusCode: 400 }
      });
    }

    if (isDbConnected()) {
      let account = null;
      if (mongoose.isValidObjectId(id)) {
        account = await Account.findById(id);
      }
      if (!account) {
        account = await Account.findOne({ accountNumber: id });
      }

      if (!account) {
        return res.status(404).json({ success: false, error: { message: "Account not found.", statusCode: 404 } });
      }

      const previousStatus = account.accountStatus;
      account.accountStatus = status;
      if (status === "Closed") {
        account.closedAt = new Date();
        account.closureReason = reason || "Administrative Closure";
      }
      await account.save();

      // Record administrative audit trail
      await recordSecurityEvent({
        user: req.user,
        eventType: "ADMIN_ACTION",
        status: "SUCCESS",
        req,
        metadata: {
          action: "ACCOUNT_STATUS_CHANGE",
          accountId: account._id.toString(),
          accountNumber: account.accountNumber,
          targetUser: account.user.toString(),
          previousStatus,
          newStatus: status,
          reason: reason || "Administrative action"
        }
      });

      // Notify customer
      await Notification.create({
        user: account.user,
        title: `Account Status Updated`,
        message: `Your account (${account.maskedAccountNumber || account.accountNumber}) status was updated to ${status}. Reason: ${reason || "Administrative review"}.`,
        type: "system"
      }).catch(() => { });

      return res.status(200).json({
        success: true,
        message: `Account status updated to ${status}.`,
        data: account
      });
    }

    res.status(200).json({ success: true, message: `Account status updated to ${status} (simulation).` });
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// 5. SUPPORT TICKET MANAGEMENT
// =============================================================================

/**
 * @route   GET /api/admin/support/tickets
 * @desc    Retrieve all customer support tickets with filters & assignment details
 * @access  Private (Admin only)
 */
const handleGetSupportTickets = async (req, res, next) => {
  try {
    const { status, priority, category, search, page = 1, limit = 20 } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const filter = {};

    if (status && status !== "all") {
      filter.status = status;
    }

    if (priority && priority !== "all") {
      filter.priority = priority;
    }

    if (category && category !== "all") {
      filter.category = category;
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { ticketId: { $regex: q, $options: "i" } },
        { subject: { $regex: q, $options: "i" } },
        { description: { $regex: q, $options: "i" } }
      ];
    }

    if (isDbConnected()) {
      const total = await SupportTicket.countDocuments(filter);
      const tickets = await SupportTicket.find(filter)
        .populate("user", "name email accountNumber")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum);

      return res.status(200).json({
        success: true,
        count: tickets.length,
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum) || 1,
        data: tickets
      });
    }

    const fallbackList = listFallbackUsers({ search, status, role });
    const pagedFallback = fallbackList.slice(skip, skip + limitNum);
    res.status(200).json({
      success: true,
      count: pagedFallback.length,
      total: fallbackList.length,
      page: pageNum,
      totalPages: Math.ceil(fallbackList.length / limitNum) || 1,
      data: pagedFallback
    });
  } catch (error) {
    next(error);
  }
};
router.get("/support/tickets", handleGetSupportTickets);
router.get("/support", handleGetSupportTickets);

const handleGetSupportTicketById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (isDbConnected()) {
      let ticket = null;
      if (mongoose.isValidObjectId(id)) {
        ticket = await SupportTicket.findById(id).populate("user", "name email accountNumber");
      }
      if (!ticket) {
        ticket = await SupportTicket.findOne({ ticketId: id }).populate("user", "name email accountNumber");
      }

      if (!ticket) {
        return res.status(404).json({
          success: false,
          error: { message: "Support ticket not found.", statusCode: 404 }
        });
      }

      return res.status(200).json({
        success: true,
        data: ticket
      });
    }

    res.status(404).json({ success: false, error: { message: "Database offline", statusCode: 503 } });
  } catch (error) {
    next(error);
  }
};
router.get("/support/tickets/:id", handleGetSupportTicketById);
router.get("/support/:id", handleGetSupportTicketById);

const handlePatchSupportTicket = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, adminResponse, assignedAdmin, assignedAdminName } = req.body;

    if (isDbConnected()) {
      let ticket = null;
      if (mongoose.isValidObjectId(id)) {
        ticket = await SupportTicket.findById(id);
      }
      if (!ticket) {
        ticket = await SupportTicket.findOne({ ticketId: id });
      }

      if (!ticket) {
        return res.status(404).json({
          success: false,
          error: { message: "Support ticket not found.", statusCode: 404 }
        });
      }

      if (status) {
        ticket.status = status;
        if (status === "Resolved" || status === "Closed") {
          ticket.resolvedAt = new Date();
        }
      }

      if (adminResponse && adminResponse.trim()) {
        ticket.adminResponse = adminResponse.trim();
      }

      if (assignedAdmin) {
        ticket.assignedAdmin = assignedAdmin;
      }
      if (assignedAdminName) {
        ticket.assignedAdminName = assignedAdminName;
      } else if (!ticket.assignedAdminName && req.user) {
        ticket.assignedAdminName = req.user.name || "Administrator";
      }

      await ticket.save();

      // Notify customer of administrative update
      if (adminResponse || status) {
        await Notification.create({
          user: ticket.user,
          title: `Ticket ${ticket.ticketId} Updated`,
          message: adminResponse
            ? `Admin response: "${adminResponse.trim().slice(0, 120)}..." (Status: ${ticket.status})`
            : `Your support ticket status has been updated to "${ticket.status}".`,
          type: "system"
        }).catch(() => { });
      }

      // Log action in SecurityLog
      await recordSecurityEvent({
        user: req.user,
        eventType: "ADMIN_ACTION",
        status: "SUCCESS",
        req,
        metadata: {
          action: "TICKET_RESOLUTION",
          ticketId: ticket.ticketId,
          newStatus: ticket.status,
          hasAdminResponse: Boolean(adminResponse)
        }
      });

      return res.status(200).json({
        success: true,
        message: "Support ticket successfully updated.",
        data: ticket
      });
    }

    res.status(200).json({
      success: true,
      message: "Support ticket updated (demo mode)."
    });
  } catch (error) {
    next(error);
  }
};
router.patch("/support/tickets/:id", handlePatchSupportTicket);
router.patch("/support/:id", handlePatchSupportTicket);

// =============================================================================
// 5. NEXAI INTELLIGENT ASSISTANT MONITORING
// =============================================================================

/**
 * @route   GET /api/admin/nexai/analytics
 * @desc    Retrieve administrative usage overview for NexAI without exposing private chats
 * @access  Private (Admin only)
 */
const handleGetNexAiAnalytics = async (req, res, next) => {
  try {
    const providerInfo = getActiveAiProvider();

    if (isDbConnected()) {
      const [
        totalUserQueries,
        totalAssistantResponses,
        queryTypeBreakdown,
        dailyUsageAgg,
        blockedInjectionsCount
      ] = await Promise.all([
        NexAIMessage.countDocuments({ role: "user" }),
        NexAIMessage.countDocuments({ role: "assistant" }),
        // Group by query type (aggregation only - no customer financial leakage)
        NexAIMessage.aggregate([
          { $match: { role: "assistant" } },
          { $group: { _id: "$queryType", count: { $sum: 1 } } },
          { $sort: { count: -1 } }
        ]),
        // Daily queries past 7 days
        NexAIMessage.aggregate([
          { $match: { role: "user" } },
          {
            $group: {
              _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
              count: { $sum: 1 }
            }
          },
          { $sort: { _id: 1 } },
          { $limit: 7 }
        ]),
        SecurityLog.countDocuments({ eventType: "PROMPT_INJECTION_BLOCKED" })
      ]);

      const queryTypes = queryTypeBreakdown.map((q) => ({
        type: q._id || "GENERAL",
        count: q.count
      }));

      const dailyUsage = dailyUsageAgg.map((d) => ({
        date: d._id,
        queries: d.count
      }));

      return res.status(200).json({
        success: true,
        data: {
          totalQueries: totalUserQueries,
          totalResponses: totalAssistantResponses,
          blockedRequests: blockedInjectionsCount,
          activeProvider: providerInfo.providerLabel,
          modelName: providerInfo.modelName,
          isLiveLLM: providerInfo.isLiveLLM,
          providerAvailability: "Operational",
          estimatedAvgLatencyMs: providerInfo.isLiveLLM ? 720 : 18,
          queryTypes,
          dailyUsage
        },
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      data: {
        totalQueries: 0,
        totalResponses: 0,
        blockedRequests: 0,
        activeProvider: providerInfo.providerLabel,
        modelName: providerInfo.modelName,
        isLiveLLM: providerInfo.isLiveLLM,
        providerAvailability: "Operational",
        estimatedAvgLatencyMs: 25,
        queryTypes: [],
        dailyUsage: []
      }
    });
  } catch (error) {
    next(error);
  }
};
router.get("/nexai/analytics", handleGetNexAiAnalytics);
router.get("/nexai/metrics", handleGetNexAiAnalytics);

// =============================================================================
// 6. SECURITY AUDIT LOGS & EVENT MONITORING
// =============================================================================

/**
 * @route   GET /api/admin/security/events
 * @desc    Paginated security audit trail with filtering across login failures, lockouts, and admin actions
 * @access  Private (Admin only)
 */
const handleGetSecurityEvents = async (req, res, next) => {
  try {
    const { eventType, status, search, page = 1, limit = 25 } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const skip = (pageNum - 1) * limitNum;

    const filter = {};

    if (eventType && eventType !== "all") {
      filter.eventType = eventType;
    }

    if (status && status !== "all") {
      filter.status = status;
    }

    if (search && search.trim()) {
      const q = search.trim();
      filter.$or = [
        { userEmail: { $regex: q, $options: "i" } },
        { ipAddress: { $regex: q, $options: "i" } },
        { "metadata.action": { $regex: q, $options: "i" } }
      ];
    }

    if (isDbConnected()) {
      const total = await SecurityLog.countDocuments(filter);
      const events = await SecurityLog.find(filter)
        .populate("user", "name email role")
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limitNum);

      return res.status(200).json({
        success: true,
        count: events.length,
        total,
        page: pageNum,
        totalPages: Math.ceil(total / limitNum) || 1,
        data: events
      });
    }

    const fallbackList = listFallbackUsers({ search, status, role });
    const pagedFallback = fallbackList.slice(skip, skip + limitNum);
    res.status(200).json({
      success: true,
      count: pagedFallback.length,
      total: fallbackList.length,
      page: pageNum,
      totalPages: Math.ceil(fallbackList.length / limitNum) || 1,
      data: pagedFallback
    });
  } catch (error) {
    next(error);
  }
};
router.get("/security/events", handleGetSecurityEvents);
router.get("/security/activity", handleGetSecurityEvents);

/**
 * @route   GET /api/admin/security/summary
 * @desc    High-level security incident breakdown
 * @access  Private (Admin only)
 */
router.get("/security/summary", async (req, res, next) => {
  try {
    if (isDbConnected()) {
      const [
        loginFailures,
        accountLocks,
        sessionRevocations,
        passwordChanges,
        promptInjections,
        adminActions
      ] = await Promise.all([
        SecurityLog.countDocuments({ eventType: "LOGIN_FAILED" }),
        SecurityLog.countDocuments({ eventType: "ACCOUNT_LOCKED" }),
        SecurityLog.countDocuments({ eventType: { $in: ["SESSION_REVOKED", "LOGOUT_ALL"] } }),
        SecurityLog.countDocuments({ eventType: { $in: ["PASSWORD_CHANGED", "PASSWORD_RESET_COMPLETED"] } }),
        SecurityLog.countDocuments({ eventType: "PROMPT_INJECTION_BLOCKED" }),
        SecurityLog.countDocuments({ eventType: "ADMIN_ACTION" })
      ]);

      return res.status(200).json({
        success: true,
        data: {
          loginFailures,
          accountLocks,
          sessionRevocations,
          passwordChanges,
          promptInjections,
          adminActions
        }
      });
    }

    res.status(200).json({
      success: true,
      data: {
        loginFailures: 0,
        accountLocks: 0,
        sessionRevocations: 0,
        passwordChanges: 0,
        promptInjections: 0,
        adminActions: 0
      }
    });
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// 7. SYSTEM HEALTH & DIAGNOSTICS (Zero Secret Leakage)
// =============================================================================

/**
 * @route   GET /api/admin/system/health
 * @desc    Retrieve server health, database ping, memory usage without leaking secrets
 * @access  Private (Admin only)
 */
router.get("/system/health", async (req, res, next) => {
  try {
    const mem = process.memoryUsage();
    let dbPingMs = null;
    let dbConnected = false;

    if (isDbConnected()) {
      try {
        const start = Date.now();
        await mongoose.connection.db.admin().ping();
        dbPingMs = Date.now() - start;
        dbConnected = true;
      } catch (pingErr) {
        console.warn("DB ping failed:", pingErr.message);
      }
    }

    const uptimeSeconds = Math.floor(process.uptime());
    const hours = Math.floor(uptimeSeconds / 3600);
    const minutes = Math.floor((uptimeSeconds % 3600) / 60);
    const seconds = uptimeSeconds % 60;
    const formattedUptime = `${hours}h ${minutes}m ${seconds}s`;

    // Strictly sanitize and exclude sensitive environment variables:
    // NEVER expose JWT_SECRET, MONGO_URI, passwords, or internal API tokens
    const safeDiagnostics = {
      status: dbConnected ? "healthy" : "degraded",
      uptimeSeconds,
      formattedUptime,
      serverTime: new Date().toISOString(),
      nodeVersion: process.version,
      platform: process.platform,
      arch: process.arch,
      database: {
        connected: dbConnected,
        databaseName: mongoose.connection?.name || "test",
        pingLatencyMs: dbPingMs
      },
      memory: {
        rssMB: Math.round((mem.rss / (1024 * 1024)) * 100) / 100,
        heapUsedMB: Math.round((mem.heapUsed / (1024 * 1024)) * 100) / 100,
        heapTotalMB: Math.round((mem.heapTotal / (1024 * 1024)) * 100) / 100
      },
      environment: {
        mode: process.env.NODE_ENV || "development",
        port: process.env.PORT || 5000,
        // Secret protection confirmation:
        hasJwtSecretConfigured: Boolean(process.env.JWT_SECRET),
        hasMongoUriConfigured: Boolean(process.env.MONGO_URI)
      },
      registeredModels: Object.keys(mongoose.models)
    };

    res.status(200).json({
      success: true,
      data: safeDiagnostics
    });
  } catch (error) {
    next(error);
  }
});

export default router;
