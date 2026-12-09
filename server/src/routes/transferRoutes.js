import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth, ensureActiveAccount } from "../middleware/authMiddleware.js";
import { Transfer } from "../models/Transfer.js";
import { Transaction } from "../models/Transaction.js";
import { User } from "../models/User.js";
import { Account } from "../models/Account.js";
import { isDbConnected } from "../config/db.js";
import { computeAccountBalance } from "../services/accountBalanceService.js";
import { createNotificationEventId, createNotificationOnce } from "../services/notificationService.js";

const router = Router();

// Cache for simulated OTPs: sessionKey -> { otp, expiresAt }
const simulatedOtpStore = new Map();

function createTransferError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function isTransactionUnavailableError(error) {
  return /transaction numbers are only allowed|transactions are not supported|replica set|transaction support/i
    .test(error?.message || "");
}

function matchesTransferRequest(transfer, { sourceAccount, destinationAccount, amount }) {
  return transfer.sourceAccount === sourceAccount &&
    transfer.destinationAccount === destinationAccount &&
    Number(transfer.amount) === amount;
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
    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        error: {
          message: "Transfers require an active owned account and an authoritative database balance.",
          statusCode: 503
        }
      });
    }

    const senderId = req.user._id ? req.user._id : req.user.id;
    const {
      sourceAccountId,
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
    let sourceAccountDoc = null;
    let cleanSrcAcc = sourceAccount ? sourceAccount.trim().toUpperCase() : "";

    if (isDbConnected()) {
      const sourceAccountQuery = {
        user: senderId,
        accountStatus: "Active"
      };
      if (sourceAccountId) {
        if (!mongoose.isValidObjectId(sourceAccountId)) {
          return res.status(400).json({
            success: false,
            error: { message: "A valid source account is required.", statusCode: 400, field: "sourceAccountId" }
          });
        }
        sourceAccountQuery._id = sourceAccountId;
      } else if (cleanSrcAcc) {
        sourceAccountQuery.accountNumber = cleanSrcAcc;
      } else {
        return res.status(400).json({
          success: false,
          error: { message: "A source account is required.", statusCode: 400, field: "sourceAccountId" }
        });
      }

      sourceAccountDoc = await Account.findOne(sourceAccountQuery);
      if (!sourceAccountDoc) {
        return res.status(404).json({
          success: false,
          error: { message: "Active source account not found or access denied.", statusCode: 404, field: "sourceAccountId" }
        });
      }
      if (cleanSrcAcc && cleanSrcAcc !== sourceAccountDoc.accountNumber.toUpperCase()) {
        return res.status(400).json({
          success: false,
          error: { message: "Source account details do not match the selected account.", statusCode: 400, field: "sourceAccountId" }
        });
      }
      cleanSrcAcc = sourceAccountDoc.accountNumber.toUpperCase();
    } else if (!cleanSrcAcc) {
      cleanSrcAcc = req.user.accountNumber || "";
    }

    if (!cleanSrcAcc) {
      return res.status(400).json({
        success: false,
        error: { message: "A source account is required.", statusCode: 400, field: "sourceAccountId" }
      });
    }

    if (cleanDestAcc === cleanSrcAcc) {
      return res.status(400).json({
        success: false,
        error: { message: "Transfer to the same account is not permitted.", statusCode: 400, field: "destinationAccount" }
      });
    }

    if (idempotencyKey && isDbConnected()) {
      const existingTransfer = await Transfer.findOne({
        idempotencyKey: idempotencyKey.trim(),
        sender: senderId
      });

      if (existingTransfer) {
        if (!matchesTransferRequest(existingTransfer, {
          sourceAccount: cleanSrcAcc,
          destinationAccount: cleanDestAcc,
          amount: numericAmount
        })) {
          return res.status(409).json({
            success: false,
            error: {
              message: "This idempotency key was already used for a different transfer.",
              statusCode: 409
            }
          });
        }
        return res.status(200).json({
          success: true,
          message: "Transfer already completed (Idempotent response).",
          data: existingTransfer,
          isDuplicatePrevented: true,
          timestamp: new Date().toISOString()
        });
      }
    }

    // 2. Authoritative Balance Verification
    const currentBalance = await computeAccountBalance(
      { ...req.user, _id: senderId },
      sourceAccountDoc,
      undefined,
      { requireDatabase: true }
    );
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
      if (sourceAccountDoc?.limits) {
        accountLimits = {
          perTransactionLimit: sourceAccountDoc.limits.perTransactionLimit || 50000,
          dailyTransferLimit: sourceAccountDoc.limits.dailyTransferLimit || 100000,
          dailyTransactionCount: sourceAccountDoc.limits.dailyTransactionCount || 20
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

    // 5. Generate unique financial identifiers
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomSuffix = Math.floor(10000 + Math.random() * 90000);
    const transferRef = `TRF-${dateStamp}-${randomSuffix}`;
    const utrNumber = `UTR-${dateStamp}-${Math.floor(100000 + Math.random() * 900000)}`;

    const isInternal =
      type === "Internal" ||
      ifsc.startsWith("NXBK") ||
      bankName.trim().toLowerCase().includes("nexbank");

    // 6. Execute the ledger entries and transfer record atomically.
    let recipientUser = null;
    let recipientAccount = null;
    let debitTx = null;
    let creditTx = null;
    let transferRecord = null;
    let updatedBalance = currentBalance;
    let duplicateTransfer = null;

    if (isDbConnected()) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          if (idempotencyKey) {
            duplicateTransfer = await Transfer.findOne({
              idempotencyKey: idempotencyKey.trim(),
              sender: senderId
            }).session(session);
            if (duplicateTransfer) {
              if (!matchesTransferRequest(duplicateTransfer, {
                sourceAccount: cleanSrcAcc,
                destinationAccount: cleanDestAcc,
                amount: numericAmount
              })) {
                throw createTransferError(409, "This idempotency key was already used for a different transfer.");
              }
              return;
            }
          }

          const lockedSourceAccount = await Account.findOne({
            _id: sourceAccountDoc._id,
            user: senderId,
            accountStatus: "Active"
          }).session(session);
          if (!lockedSourceAccount) {
            throw createTransferError(404, "Active source account not found or access denied.");
          }

          const lockedBalance = await computeAccountBalance(
            { ...req.user, _id: senderId },
            lockedSourceAccount,
            session,
            { requireDatabase: true }
          );
          if (lockedBalance < numericAmount) {
            throw createTransferError(
              400,
              `Insufficient funds. Transfer amount ₹${numericAmount.toLocaleString("en-IN")} exceeds current available balance of ₹${lockedBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}.`
            );
          }

          const sourceLock = await Account.updateOne(
            { _id: lockedSourceAccount._id, user: senderId, accountStatus: "Active" },
            { $inc: { ledgerRevision: 1 } },
            { session }
          );
          if (sourceLock.matchedCount !== 1) {
            throw createTransferError(409, "The selected source account changed before the transfer could be completed.");
          }

          const transactionDate = new Date();
          const startOfDay = new Date(transactionDate);
          startOfDay.setHours(0, 0, 0, 0);
          const todayTransfers = await Transfer.find({
            sender: senderId,
            sourceAccount: cleanSrcAcc,
            status: "Completed",
            createdAt: { $gte: startOfDay }
          }).session(session);
          const todayAmountSum = todayTransfers.reduce((sum, transfer) => sum + (transfer.amount || 0), 0);
          if (todayAmountSum + numericAmount > accountLimits.dailyTransferLimit) {
            throw createTransferError(
              400,
              `Transfer would exceed your daily transfer limit of ₹${accountLimits.dailyTransferLimit.toLocaleString("en-IN")}. You have already transferred ₹${todayAmountSum.toLocaleString("en-IN")} today.`
            );
          }
          if (todayTransfers.length >= accountLimits.dailyTransactionCount) {
            throw createTransferError(
              400,
              `Daily transaction count limit reached (Maximum ${accountLimits.dailyTransactionCount} transfers allowed per day).`
            );
          }

          if (isInternal) {
            recipientUser = await User.findOne({ accountNumber: cleanDestAcc }).session(session);
            if (recipientUser) {
              recipientAccount = await Account.findOne({
                user: recipientUser._id,
                accountNumber: cleanDestAcc
              }).session(session);
              if (recipientAccount && recipientAccount.accountStatus !== "Active") {
                throw createTransferError(409, "The recipient's NexBank account is not active.");
              }
              if (recipientAccount) {
                const recipientLock = await Account.updateOne(
                  { _id: recipientAccount._id, user: recipientUser._id, accountStatus: "Active" },
                  { $inc: { ledgerRevision: 1 } },
                  { session }
                );
                if (recipientLock.matchedCount !== 1) {
                  throw createTransferError(409, "The recipient account changed before the transfer could be completed.");
                }
              }
            }
          }

          const debitDocuments = await Transaction.create([{
            user: senderId,
            account: lockedSourceAccount._id,
            accountNumber: cleanSrcAcc,
            transactionId: `TX-DR-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
            title: isInternal ? `Transfer to ${recipientName.trim()}` : `Outward IMPS: ${recipientName.trim()}`,
            category: "Transfer",
            type: "expense",
            amount: numericAmount,
            paymentMethod: isInternal ? "NexBank Instant Transfer" : "IMPS / NEFT Sandbox",
            description: remarks.trim()
              ? `${remarks.trim()} [Ref: ${transferRef}]`
              : `Fund transfer to ${recipientName.trim()} [Ref: ${transferRef}]`,
            date: transactionDate,
            status: "Completed"
          }], { session });
          debitTx = debitDocuments[0];

          if (recipientUser) {
            const creditDocuments = await Transaction.create([{
              user: recipientUser._id,
              account: recipientAccount?._id || null,
              accountNumber: cleanDestAcc,
              transactionId: `TX-CR-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
              title: `Transfer from ${req.user.name}`,
              category: "Transfer",
              type: "income",
              amount: numericAmount,
              paymentMethod: "NexBank Instant Transfer",
              description: remarks.trim()
                ? `${remarks.trim()} [Ref: ${transferRef}]`
                : `Inward transfer from ${req.user.name} [Ref: ${transferRef}]`,
              date: transactionDate,
              status: "Completed"
            }], { session });
            creditTx = creditDocuments[0];
          }

          const transferDocuments = await Transfer.create([{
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
          }], { session });
          transferRecord = transferDocuments[0];
          updatedBalance = await computeAccountBalance(
            { ...req.user, _id: senderId },
            lockedSourceAccount,
            session,
            { requireDatabase: true }
          );
        });
      } catch (error) {
        if (isTransactionUnavailableError(error)) {
          return res.status(503).json({
            success: false,
            error: {
              message: "Transfers require transaction-capable MongoDB; no ledger entries were committed.",
              statusCode: 503
            }
          });
        }
        return next(error);
      } finally {
        await session.endSession();
      }

      if (duplicateTransfer) {
        try {
          const maskedDest = `•••• ${String(duplicateTransfer.destinationAccount || cleanDestAcc).slice(-4)}`;
          await createNotificationOnce({
            user: senderId,
            title: "Fund Transfer Successful",
            message: `₹${Number(duplicateTransfer.amount || numericAmount).toLocaleString("en-IN")} transferred successfully to ${duplicateTransfer.recipientName || recipientName.trim()} (${maskedDest}). Reference: ${duplicateTransfer.transferId}.`,
            type: "transaction",
            eventId: createNotificationEventId("transfer-sent", duplicateTransfer.transferId)
          });
        } catch (notificationError) {
          console.error("[TRANSFER] Retry notification error:", notificationError.message);
        }
        return res.status(200).json({
          success: true,
          message: "Transfer already completed (Idempotent response).",
          data: duplicateTransfer,
          isDuplicatePrevented: true,
          timestamp: new Date().toISOString()
        });
      }

      if (recipientUser) {
        try {
          await createNotificationOnce({
            user: recipientUser._id,
            title: "Money Received via Fund Transfer",
            message: `₹${numericAmount.toLocaleString("en-IN")} received from ${req.user.name}. Reference: ${transferRef}.`,
            type: "transaction",
            eventId: createNotificationEventId("transfer-received", transferRef)
          });
        } catch (notifErr) {
          console.error("[TRANSFER] Recipient notification error:", notifErr.message);
        }
      }

      try {
        const maskedDest = `•••• ${cleanDestAcc.slice(-4)}`;
        await createNotificationOnce({
          user: senderId,
          title: "Fund Transfer Successful",
          message: `₹${numericAmount.toLocaleString("en-IN")} transferred successfully to ${recipientName.trim()} (${maskedDest}). Reference: ${transferRef}.`,
          type: "transaction",
          eventId: createNotificationEventId("transfer-sent", transferRef)
        });
      } catch (notifErr) {
        console.error("[TRANSFER] Sender notification error:", notifErr.message);
      }

      return res.status(201).json({
        success: true,
        message: "Fund transfer completed successfully.",
        data: {
          transferId: transferRef,
          utr: utrNumber,
          amount: numericAmount,
          recipientName: recipientName.trim(),
          sourceAccount: cleanSrcAcc,
          sourceAccountId: sourceAccountDoc._id,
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
