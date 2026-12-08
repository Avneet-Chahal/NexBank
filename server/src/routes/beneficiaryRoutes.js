import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth } from "../middleware/authMiddleware.js";
import { Beneficiary } from "../models/Beneficiary.js";
import { User } from "../models/User.js";
import { Notification } from "../models/Notification.js";
import { isDbConnected } from "../config/db.js";

const router = Router();

// In-memory development store fallback
let inMemoryBeneficiaries = [
  {
    _id: "ben-101",
    id: "ben-101",
    user: "NX-8801",
    name: "Priya Sharma",
    bankName: "NexBank",
    accountNumber: "NB7129034",
    maskedAccountNumber: "•••• 9034",
    ifsc: "NXBK0001001",
    accountType: "Savings",
    nickname: "Priya Personal",
    isNexBank: true,
    status: "Active",
    dailyLimit: 50000,
    coolingUntil: null,
    createdAt: new Date("2026-08-01").toISOString()
  },
  {
    _id: "ben-102",
    id: "ben-102",
    user: "NX-8801",
    name: "Vikram Malhotra",
    bankName: "State Bank of India",
    accountNumber: "SBI20491823901",
    maskedAccountNumber: "•••• 3901",
    ifsc: "SBIN0001234",
    accountType: "Current",
    nickname: "Malhotra Consultancy",
    isNexBank: false,
    status: "Active",
    dailyLimit: 100000,
    coolingUntil: null,
    createdAt: new Date("2026-08-10").toISOString()
  }
];

/**
 * @route   GET /api/beneficiaries
 * @desc    Retrieve all beneficiaries saved by the authenticated customer
 * @access  Private (Bearer token)
 */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const { search, status } = req.query;

    if (isDbConnected() && req.user && req.user._id) {
      const query = { user: req.user._id };

      if (status && status !== "all") {
        query.status = status;
      }

      if (search && search.trim()) {
        const regex = new RegExp(search.trim(), "i");
        query.$or = [{ name: regex }, { bankName: regex }, { nickname: regex }];
      }

      const list = await Beneficiary.find(query).sort({ createdAt: -1 });

      return res.status(200).json({
        success: true,
        count: list.length,
        data: list,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    let results = inMemoryBeneficiaries.filter((b) => b.user === userId || b.user === "NX-8801");

    if (status && status !== "all") {
      results = results.filter((b) => b.status.toLowerCase() === status.toLowerCase());
    }

    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      results = results.filter(
        (b) =>
          b.name.toLowerCase().includes(q) ||
          b.bankName.toLowerCase().includes(q) ||
          (b.nickname && b.nickname.toLowerCase().includes(q))
      );
    }

    res.status(200).json({
      success: true,
      count: results.length,
      data: results,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/beneficiaries
 * @desc    Add a new beneficiary payee with rigorous account and IFSC validation
 * @access  Private (Bearer token)
 */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id ? req.user._id : req.user.id;
    const {
      name,
      bankName,
      accountNumber,
      confirmAccountNumber,
      ifsc,
      accountType = "Savings",
      nickname = "",
      dailyLimit = 50000
    } = req.body;

    // 1. Field presence validation
    if (!name || !name.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Beneficiary account holder name is required.", statusCode: 400, field: "name" }
      });
    }

    if (!bankName || !bankName.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Bank name is required.", statusCode: 400, field: "bankName" }
      });
    }

    if (!accountNumber || !accountNumber.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Account number is required.", statusCode: 400, field: "accountNumber" }
      });
    }

    if (!confirmAccountNumber || accountNumber.trim() !== confirmAccountNumber.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Account number and confirmation do not match.", statusCode: 400, field: "confirmAccountNumber" }
      });
    }

    const cleanAcc = accountNumber.trim().toUpperCase();
    const cleanIfsc = (ifsc || "").trim().toUpperCase();

    // 2. Account number format: 8 to 22 alphanumeric characters
    if (cleanAcc.length < 8 || cleanAcc.length > 22) {
      return res.status(400).json({
        success: false,
        error: { message: "Account number must be between 8 and 22 characters.", statusCode: 400, field: "accountNumber" }
      });
    }

    // 3. IFSC format validation: standard 11-char pattern
    const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
    if (!ifscRegex.test(cleanIfsc)) {
      return res.status(400).json({
        success: false,
        error: {
          message: "Invalid IFSC format. Must be 11 characters (e.g., NXBK0001001, SBIN0001234).",
          statusCode: 400,
          field: "ifsc"
        }
      });
    }

    // 4. Prevent adding user's own account as beneficiary
    if (req.user && req.user.accountNumber && req.user.accountNumber.toUpperCase() === cleanAcc) {
      return res.status(400).json({
        success: false,
        error: {
          message: "You cannot add your own NexBank account as a beneficiary.",
          statusCode: 400,
          field: "accountNumber"
        }
      });
    }

    const isNexBank = cleanIfsc.startsWith("NXBK") || bankName.trim().toLowerCase().includes("nexbank");
    // 30-minute simulated security cooling period
    const coolingUntil = new Date(Date.now() + 30 * 60 * 1000);

    // MongoDB Atlas
    if (isDbConnected() && req.user && req.user._id) {
      // Check for duplicate beneficiary
      const existing = await Beneficiary.findOne({
        user: req.user._id,
        accountNumber: cleanAcc
      });

      if (existing) {
        return res.status(409).json({
          success: false,
          error: {
            message: `A beneficiary with account number ending in ${cleanAcc.slice(-4)} already exists in your payees list.`,
            statusCode: 409
          }
        });
      }

      const created = await Beneficiary.create({
        user: req.user._id,
        name: name.trim(),
        bankName: isNexBank ? "NexBank" : bankName.trim(),
        accountNumber: cleanAcc,
        ifsc: cleanIfsc,
        accountType,
        nickname: nickname.trim(),
        isNexBank,
        status: "Active",
        dailyLimit: Number(dailyLimit) || 50000,
        coolingUntil
      });

      // Create in-app notification
      try {
        const masked = `•••• ${cleanAcc.slice(-4)}`;
        await Notification.create({
          user: req.user._id,
          title: "Beneficiary Added Successfully",
          message: `${created.name} (${masked}) has been added to your payees. 30-minute security cooling period is active.`,
          type: "activity",
          isRead: false
        });
      } catch (notifErr) {
        console.error("[BENEFICIARY] Failed to create notification:", notifErr.message);
      }

      return res.status(201).json({
        success: true,
        message: "Beneficiary registered successfully.",
        data: created,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const newBen = {
      _id: `ben-${Date.now().toString().slice(-6)}`,
      id: `ben-${Date.now().toString().slice(-6)}`,
      user: userId.toString(),
      name: name.trim(),
      bankName: isNexBank ? "NexBank" : bankName.trim(),
      accountNumber: cleanAcc,
      maskedAccountNumber: `•••• ${cleanAcc.slice(-4)}`,
      ifsc: cleanIfsc,
      accountType,
      nickname: nickname.trim(),
      isNexBank,
      status: "Active",
      dailyLimit: Number(dailyLimit) || 50000,
      coolingUntil: coolingUntil.toISOString(),
      createdAt: new Date().toISOString()
    };

    inMemoryBeneficiaries.unshift(newBen);

    res.status(201).json({
      success: true,
      message: "Beneficiary registered successfully (Development fallback).",
      data: newBen,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/beneficiaries/:id
 * @desc    Update an existing beneficiary (nickname, dailyLimit, or status)
 * @access  Private (Bearer token)
 */
router.patch("/:id", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const { nickname, dailyLimit, status } = req.body;

    if (isDbConnected() && req.user && req.user._id) {
      const ben = await Beneficiary.findOne({ _id: id, user: req.user._id });
      if (!ben) {
        return res.status(404).json({
          success: false,
          error: { message: "Beneficiary not found or unauthorized.", statusCode: 404 }
        });
      }

      if (nickname !== undefined) ben.nickname = nickname.trim();
      if (dailyLimit !== undefined) ben.dailyLimit = Number(dailyLimit);
      if (status !== undefined && ["Active", "Inactive"].includes(status)) ben.status = status;

      await ben.save();

      return res.status(200).json({
        success: true,
        message: "Beneficiary updated successfully.",
        data: ben,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const target = inMemoryBeneficiaries.find((b) => b._id === id || b.id === id);
    if (!target) {
      return res.status(404).json({
        success: false,
        error: { message: "Beneficiary not found.", statusCode: 404 }
      });
    }

    if (nickname !== undefined) target.nickname = nickname.trim();
    if (dailyLimit !== undefined) target.dailyLimit = Number(dailyLimit);
    if (status !== undefined) target.status = status;

    res.status(200).json({
      success: true,
      message: "Beneficiary updated successfully.",
      data: target,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/beneficiaries/:id
 * @desc    Delete a beneficiary payee
 * @access  Private (Bearer token)
 */
router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;

    if (isDbConnected() && req.user && req.user._id) {
      const deleted = await Beneficiary.findOneAndDelete({ _id: id, user: req.user._id });
      if (!deleted) {
        return res.status(404).json({
          success: false,
          error: { message: "Beneficiary not found or unauthorized.", statusCode: 404 }
        });
      }

      return res.status(200).json({
        success: true,
        message: "Beneficiary removed from payees list.",
        data: { id: deleted._id },
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const initialLen = inMemoryBeneficiaries.length;
    inMemoryBeneficiaries = inMemoryBeneficiaries.filter((b) => b._id !== id && b.id !== id);

    if (inMemoryBeneficiaries.length === initialLen) {
      return res.status(404).json({
        success: false,
        error: { message: "Beneficiary not found.", statusCode: 404 }
      });
    }

    res.status(200).json({
      success: true,
      message: "Beneficiary removed from payees list.",
      data: { id },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

export default router;
