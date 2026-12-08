import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth, ensureActiveAccount } from "../middleware/authMiddleware.js";
import { Transfer } from "../models/Transfer.js";
import { Transaction } from "../models/Transaction.js";
import { User } from "../models/User.js";
import { Notification } from "../models/Notification.js";
import { Account } from "../models/Account.js";
import { isDbConnected } from "../config/db.js";
import { isEligibleFinancialTransaction } from "../../../shared/financialTransactionRules.js";

const router = Router();

// Cache for simulated OTPs: sessionKey -> { otp, expiresAt }
const simulatedOtpStore = new Map();

// Helper to determine authoritative balance for a customer
async function getAuthoritativeBalance(userId, baseDefault = 84250.75) {
  if (isDbConnected()) {
    const userDoc = await User.findById(userId);
    const initialBase = userDoc && userDoc.balance !== undefined ? userDoc.balance : baseDefault;
    const userTxs = await Transaction.find({ user: userId });

    const totalIncome = userTxs
      .filter((tx) => isEligibleFinancialTransaction(tx) && tx.type === "income")
      .reduce((acc, tx) => acc + Number(tx.amount || 0), 0);

    const totalExpenses = userTxs
      .filter((tx) => isEligibleFinancialTransaction(tx) && tx.type === "expense")
      .reduce((acc, tx) => acc + Number(tx.amount || 0), 0);

    return Math.max(0, initialBase + totalIncome - totalExpenses);
  }

  return baseDefault;
}

/**
 * @route   POST /api/transfers/verify-recipient
 * @desc    Look up recipient account details (internal NexBank validation or external IFSC routing)
 * @access  Private (Bearer token)
 */
router.post("/verify-recipient", requireAuth, async (req, res, next) => {
  try {
    const { accountNumber, ifsc } = req.body;

    if (!accountNumber || !accountNumber.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Account number is required to verify recipient.", statusCode: 400 }
      });
    }

    const cleanAcc = accountNumber.trim().toUpperCase();
    const cleanIfsc = (ifsc || "NXBK0001001").trim().toUpperCase();

    // Prevent verifying own account
    if (req.user && req.user.accountNumber && req.user.accountNumber.toUpperCase() === cleanAcc) {
      return res.status(400).json({
        success: false,
        error: { message: "You cannot transfer funds to your own account via this channel.", statusCode: 400 }
      });
    }

    const isNexBank = cleanIfsc.startsWith("NXBK");

    if (isNexBank && isDbConnected()) {
      const recipientUser = await User.findOne({ accountNumber: cleanAcc });
      if (!recipientUser) {
        return res.status(404).json({
          success: false,
          error: {
            message: `No active NexBank customer found with account number ending in ${cleanAcc.slice(-4)}.`,
            statusCode: 404
          }
        });
      }

      return res.status(200).json({
        success: true,
        data: {
          isInternal: true,
          recipientId: recipientUser._id,
          name: recipientUser.name,
          accountNumber: cleanAcc,
          maskedAccount: `•••• ${cleanAcc.slice(-4)}`,
          bankName: "NexBank",
          ifsc: cleanIfsc,
          accountType: recipientUser.accountType || "Savings Account"
        }
      });
    }

    // External bank simulation
    res.status(200).json({
      success: true,
      data: {
        isInternal: false,
        recipientId: null,
        name: req.body.recipientName ? req.body.recipientName.trim() : "External Beneficiary",
        accountNumber: cleanAcc,
        maskedAccount: `•••• ${cleanAcc.slice(-4)}`,
        bankName: req.body.bankName ? req.body.bankName.trim() : "Other Bank (Simulation)",
        ifsc: cleanIfsc,
        accountType: "Savings Account"
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/transfers/simulate-otp
 * @desc    Generate a simulated 6-digit transaction authorization OTP for educational testing
 * @access  Private (Bearer token)
 */
router.post("/simulate-otp", requireAuth, (req, res) => {
  const userId = req.user._id ? req.user._id.toString() : req.user.id;
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const expiresAt = Date.now() + 5 * 60 * 1000; // 5 minutes

  simulatedOtpStore.set(userId, { otp, expiresAt });

  res.status(200).json({
    success: true,
    message: "Educational Sandbox OTP generated successfully.",
    data: {
      simulatedOtp: otp,
      expiresInSeconds: 300,
      disclaimer: "EDUCATIONAL SIMULATION: Use this 6-digit code or default '123456' to authorize the transfer."
    },
    timestamp: new Date().toISOString()
  });
});

/**
 * @route   POST /api/transfers
 * @desc    Execute fund transfer with idempotency, balance verification, double-entry ledger, and notifications
 * @access  Private (Bearer token)
 */
router.post("/", requireAuth, ensureActiveAccount, async (req, res, next) => {
  try {
    const senderId = req.user._id ? req.user._id : req.user.id;
    const {
      sourceAccount,
      destinationAccount,
      recipientName,
      amount,
      type = "Internal",
      bankName = "NexBank",
      ifsc = "NXBK0001001",
      remarks = "",
      otp,
      idempotencyKey
    } = req.body;

    // 1. Basic validation
    if (!destinationAccount || !destinationAccount.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Destination account number is required.", statusCode: 400, field: "destinationAccount" }
      });
    }

    if (!recipientName || !recipientName.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Recipient name is required.", statusCode: 400, field: "recipientName" }
      });
    }

    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        error: { message: "Transfer amount must be greater than zero.", statusCode: 400, field: "amount" }
      });
    }

    const cleanDestAcc = destinationAccount.trim().toUpperCase();
    const cleanSrcAcc = sourceAccount ? sourceAccount.trim().toUpperCase() : (req.user.accountNumber || "NB8577145");

    if (cleanDestAcc === cleanSrcAcc) {
      return res.status(400).json({
        success: false,
        error: { message: "Transfer to the same account is not permitted.", statusCode: 400, field: "destinationAccount" }
      });
    }

    // 2. Authoritative Balance Verification
    const currentBalance = await getAuthoritativeBalance(senderId);
    if (currentBalance < numericAmount) {
      return res.status(400).json({
        success: false,
        error: {
          message: `Insufficient funds. Transfer amount ₹${numericAmount.toLocaleString("en-IN")} exceeds current available balance of ₹${currentBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}.`,
          statusCode: 400,
          availableBalance: currentBalance,
          attemptedAmount: numericAmount
        }
      });
    }

    // 3. Dynamic Account Limits Check (Phase 4 requirement)
    let accountLimits = {
      perTransactionLimit: 50000,
      dailyTransferLimit: 100000,
      dailyTransactionCount: 20
    };

    if (isDbConnected()) {
      const srcAccountDoc = await Account.findOne({ accountNumber: cleanSrcAcc });
      if (srcAccountDoc && srcAccountDoc.limits) {
        accountLimits = {
          perTransactionLimit: srcAccountDoc.limits.perTransactionLimit || 50000,
          dailyTransferLimit: srcAccountDoc.limits.dailyTransferLimit || 100000,
          dailyTransactionCount: srcAccountDoc.limits.dailyTransactionCount || 20
        };
      }
    }

    // A. Per-Transaction Limit
    if (numericAmount > accountLimits.perTransactionLimit) {
      return res.status(400).json({
        success: false,
        error: {
          message: `Transfer exceeds the per-transaction limit of ₹${accountLimits.perTransactionLimit.toLocaleString("en-IN")} for account ${cleanSrcAcc}.`,
          statusCode: 400,
          field: "amount"
        }
      });
    }

    // B. Daily Cumulative Amount & Count Limits
    if (isDbConnected()) {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const todayTransfers = await Transfer.find({
        sender: senderId,
        sourceAccount: cleanSrcAcc,
        status: "Completed",
        createdAt: { $gte: startOfDay }
      });

      const todayAmountSum = todayTransfers.reduce((acc, t) => acc + (t.amount || 0), 0);
      if (todayAmountSum + numericAmount > accountLimits.dailyTransferLimit) {
        return res.status(400).json({
          success: false,
          error: {
            message: `Transfer would exceed your daily transfer limit of ₹${accountLimits.dailyTransferLimit.toLocaleString("en-IN")}. You have already transferred ₹${todayAmountSum.toLocaleString("en-IN")} today.`,
            statusCode: 400,
            field: "amount"
          }
        });
      }

      if (todayTransfers.length >= accountLimits.dailyTransactionCount) {
        return res.status(400).json({
          success: false,
          error: {
            message: `Daily transaction count limit reached (Maximum ${accountLimits.dailyTransactionCount} transfers allowed per day).`,
            statusCode: 400,
            field: "amount"
          }
        });
      }
    }

    // 2. Simulated OTP verification
    const providedOtp = (otp || "").toString().trim();
    const storedOtpObj = simulatedOtpStore.get(senderId.toString());
    const validSandboxOtp = "123456";

    const isOtpValid =
      providedOtp === validSandboxOtp ||
      (storedOtpObj && storedOtpObj.otp === providedOtp && Date.now() <= storedOtpObj.expiresAt);

    if (!isOtpValid) {
      return res.status(400).json({
        success: false,
        error: {
          message: "Invalid simulation OTP or authorization PIN. Please enter '123456' or the code shown in the simulation helper.",
          statusCode: 400,
          field: "otp"
        }
      });
    }

    // Clear used OTP
    simulatedOtpStore.delete(senderId.toString());

    // 3. Idempotency Check (Prevent duplicate submissions)
    if (idempotencyKey && isDbConnected()) {
      const existingTransfer = await Transfer.findOne({
        idempotencyKey: idempotencyKey.trim(),
        sender: senderId
      });

      if (existingTransfer) {
        return res.status(200).json({
          success: true,
          message: "Transfer already completed (Idempotent response).",
          data: existingTransfer,
          isDuplicatePrevented: true,
          timestamp: new Date().toISOString()
        });
      }
    }

    // 5. Generate unique financial identifiers
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomSuffix = Math.floor(10000 + Math.random() * 90000);
    const transferRef = `TRF-${dateStamp}-${randomSuffix}`;
    const utrNumber = `UTR-${dateStamp}-${Math.floor(100000 + Math.random() * 900000)}`;

    const isInternal =
      type === "Internal" ||
      ifsc.startsWith("NXBK") ||
      bankName.trim().toLowerCase().includes("nexbank");

    // 6. Execute atomic double-entry operations
    let recipientUser = null;
    let creditTx = null;

    if (isDbConnected()) {
      // Find recipient user if internal transfer
      if (isInternal) {
        recipientUser = await User.findOne({ accountNumber: cleanDestAcc });
      }

      // Create DEBIT transaction for Sender
      const debitTx = await Transaction.create({
        user: senderId,
        transactionId: `TX-DR-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
        title: isInternal ? `Transfer to ${recipientName.trim()}` : `Outward IMPS: ${recipientName.trim()}`,
        category: "Transfer",
        type: "expense",
        amount: numericAmount,
        paymentMethod: isInternal ? "NexBank Instant Transfer" : "IMPS / NEFT Sandbox",
        description: remarks.trim()
          ? `${remarks.trim()} [Ref: ${transferRef}]`
          : `Fund transfer to ${recipientName.trim()} [Ref: ${transferRef}]`,
        date: new Date(),
        status: "Completed"
      });

      // If internal recipient exists, create CREDIT transaction
      if (recipientUser) {
        creditTx = await Transaction.create({
          user: recipientUser._id,
          transactionId: `TX-CR-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
          title: `Transfer from ${req.user.name}`,
          category: "Transfer",
          type: "income",
          amount: numericAmount,
          paymentMethod: "NexBank Instant Transfer",
          description: remarks.trim()
            ? `${remarks.trim()} [Ref: ${transferRef}]`
            : `Inward transfer from ${req.user.name} [Ref: ${transferRef}]`,
          date: new Date(),
          status: "Completed"
        });

        // In-app Notification for Recipient
        try {
          await Notification.create({
            user: recipientUser._id,
            title: "Money Received via Fund Transfer",
            message: `₹${numericAmount.toLocaleString("en-IN")} received from ${req.user.name}. Reference: ${transferRef}.`,
            type: "transaction",
            isRead: false
          });
        } catch (notifErr) {
          console.error("[TRANSFER] Recipient notification error:", notifErr.message);
        }
      }

      // Record Transfer Document
      const transferRecord = await Transfer.create({
        sender: senderId,
        recipient: recipientUser ? recipientUser._id : null,
        transferId: transferRef,
        type: isInternal ? "Internal" : "External Simulation",
        sourceAccount: cleanSrcAcc,
        destinationAccount: cleanDestAcc,
        recipientName: recipientName.trim(),
        bankName: isInternal ? "NexBank" : bankName.trim(),
        ifsc: ifsc.trim().toUpperCase(),
        amount: numericAmount,
        fee: 0,
        totalDebited: numericAmount,
        remarks: remarks.trim(),
        utr: utrNumber,
        status: "Completed",
        idempotencyKey: idempotencyKey ? idempotencyKey.trim() : null,
        debitTransaction: debitTx._id,
        creditTransaction: creditTx ? creditTx._id : null
      });

      // In-app Notification for Sender
      try {
        const maskedDest = `•••• ${cleanDestAcc.slice(-4)}`;
        await Notification.create({
          user: senderId,
          title: "Fund Transfer Successful",
          message: `₹${numericAmount.toLocaleString("en-IN")} transferred successfully to ${recipientName.trim()} (${maskedDest}). Reference: ${transferRef}.`,
          type: "transaction",
          isRead: false
        });
      } catch (notifErr) {
        console.error("[TRANSFER] Sender notification error:", notifErr.message);
      }

      const updatedBalance = await getAuthoritativeBalance(senderId);

      return res.status(201).json({
        success: true,
        message: "Fund transfer completed successfully.",
        data: {
          transferId: transferRef,
          utr: utrNumber,
          amount: numericAmount,
          recipientName: recipientName.trim(),
          sourceAccount: cleanSrcAcc,
          destinationAccount: cleanDestAcc,
          maskedDestinationAccount: `•••• ${cleanDestAcc.slice(-4)}`,
          bankName: isInternal ? "NexBank" : bankName.trim(),
          ifsc: ifsc.trim().toUpperCase(),
          status: "Completed",
          timestamp: transferRecord.createdAt,
          newBalance: updatedBalance,
          type: isInternal ? "Internal Transfer" : "External Sandbox Transfer"
        }
      });
    }

    // In-memory fallback
    const fallbackTransfer = {
      transferId: transferRef,
      utr: utrNumber,
      amount: numericAmount,
      recipientName: recipientName.trim(),
      sourceAccount: cleanSrcAcc,
      destinationAccount: cleanDestAcc,
      maskedDestinationAccount: `•••• ${cleanDestAcc.slice(-4)}`,
      bankName: isInternal ? "NexBank" : bankName.trim(),
      ifsc: ifsc.trim().toUpperCase(),
      status: "Completed",
      timestamp: new Date().toISOString(),
      newBalance: Math.max(0, currentBalance - numericAmount),
      type: isInternal ? "Internal Transfer" : "External Sandbox Transfer"
    };

    res.status(201).json({
      success: true,
      message: "Fund transfer completed successfully (Development fallback).",
      data: fallbackTransfer
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/transfers
 * @desc    Retrieve transfer history for authenticated user
 * @access  Private (Bearer token)
 */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id ? req.user._id : req.user.id;
    const { type, search, limit = 50 } = req.query;

    if (isDbConnected() && req.user && req.user._id) {
      const query = { $or: [{ sender: req.user._id }, { recipient: req.user._id }] };

      if (type && type !== "all") {
        query.type = type;
      }

      if (search && search.trim()) {
        const regex = new RegExp(search.trim(), "i");
        query.$and = [{ $or: [{ transferId: regex }, { utr: regex }, { recipientName: regex }] }];
      }

      const transfers = await Transfer.find(query)
        .sort({ createdAt: -1 })
        .limit(Number(limit));

      return res.status(200).json({
        success: true,
        count: transfers.length,
        data: transfers,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      count: 0,
      data: [],
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/transfers/:id
 * @desc    Get single transfer receipt details
 * @access  Private (Bearer token)
 */
router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;

    if (isDbConnected() && req.user && req.user._id) {
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const query = isObjectId ? { _id: id } : { transferId: id.toUpperCase() };

      const transfer = await Transfer.findOne({
        ...query,
        $or: [{ sender: req.user._id }, { recipient: req.user._id }]
      });

      if (!transfer) {
        return res.status(404).json({
          success: false,
          error: { message: "Transfer receipt not found or unauthorized.", statusCode: 404 }
        });
      }

      return res.status(200).json({
        success: true,
        data: transfer,
        timestamp: new Date().toISOString()
      });
    }

    res.status(404).json({
      success: false,
      error: { message: "Transfer record not found.", statusCode: 404 }
    });
  } catch (error) {
    next(error);
  }
});

export default router;
