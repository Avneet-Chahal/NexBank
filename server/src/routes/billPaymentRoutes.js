import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth, ensureActiveAccount } from "../middleware/authMiddleware.js";
import { BillPayment } from "../models/BillPayment.js";
import { Transaction } from "../models/Transaction.js";
import { Account } from "../models/Account.js";
import { Card } from "../models/Card.js";
import { isDbConnected } from "../config/db.js";
import { computeAccountBalance } from "../services/accountBalanceService.js";
import { createNotificationEventId, createNotificationOnce } from "../services/notificationService.js";

const router = Router();

function createBillPaymentError(statusCode, message, availableBalance) {
  const error = new Error(message);
  error.statusCode = statusCode;
  if (availableBalance !== undefined) error.availableBalance = availableBalance;
  return error;
}

function isTransactionUnavailableError(error) {
  return /transaction numbers are only allowed|transactions are not supported|replica set|transaction support/i
    .test(error?.message || "");
}

// Utility categories and provider registry
const BILL_CATEGORIES = [
  {
    id: "electricity",
    name: "Electricity",
    icon: "⚡",
    providers: [
      { id: "bses-rajdhani", name: "BSES Rajdhani Power Limited", sampleAmount: 2450 },
      { id: "tata-power-delhi", name: "Tata Power-DDL", sampleAmount: 3120 },
      { id: "bescom-bengaluru", name: "BESCOM Bengaluru", sampleAmount: 1890 },
      { id: "adani-mumbai", name: "Adani Electricity Mumbai", sampleAmount: 2850 },
      { id: "tneb-tamilnadu", name: "TANGEDCO Tamil Nadu", sampleAmount: 1640 }
    ]
  },
  {
    id: "water",
    name: "Water",
    icon: "💧",
    providers: [
      { id: "delhi-jal-board", name: "Delhi Jal Board", sampleAmount: 540 },
      { id: "bwssb-bengaluru", name: "Bangalore Water Supply (BWSSB)", sampleAmount: 680 },
      { id: "mcgm-mumbai", name: "Municipal Corporation of Greater Mumbai", sampleAmount: 790 },
      { id: "hmws-hyderabad", name: "HMWSSB Hyderabad", sampleAmount: 430 }
    ]
  },
  {
    id: "broadband",
    name: "Broadband",
    icon: "🌐",
    providers: [
      { id: "airtel-xstream", name: "Airtel Xstream Fiber", sampleAmount: 1179 },
      { id: "jio-fiber", name: "JioFiber Broadband", sampleAmount: 1060 },
      { id: "act-fibernet", name: "ACT Fibernet", sampleAmount: 943 },
      { id: "tata-play-fiber", name: "Tata Play Fiber", sampleAmount: 1120 }
    ]
  },
  {
    id: "mobile",
    name: "Mobile Recharge",
    icon: "📱",
    providers: [
      { id: "jio-prepaid", name: "Jio Prepaid / Postpaid", sampleAmount: 749 },
      { id: "airtel-prepaid", name: "Airtel Mobile Services", sampleAmount: 859 },
      { id: "vi-india", name: "Vodafone Idea (Vi)", sampleAmount: 719 },
      { id: "bsnl-prepaid", name: "BSNL Mobile", sampleAmount: 399 }
    ]
  },
  {
    id: "gas",
    name: "Gas",
    icon: "🔥",
    providers: [
      { id: "igl-delhi", name: "Indraprastha Gas Limited (IGL)", sampleAmount: 890 },
      { id: "mgl-mumbai", name: "Mahanagar Gas Limited (MGL)", sampleAmount: 940 },
      { id: "gujarat-gas", name: "Gujarat Gas Company Limited", sampleAmount: 810 },
      { id: "hp-gas", name: "HP Gas (LPG Cylinder)", sampleAmount: 865 }
    ]
  }
];

/**
 * @route   GET /api/bills/categories
 * @desc    Get all supported bill payment categories and registered biller providers
 * @access  Public / Private
 */
router.get("/categories", (req, res) => {
  res.status(200).json({
    success: true,
    data: BILL_CATEGORIES,
    timestamp: new Date().toISOString()
  });
});

/**
 * @route   POST /api/bills/fetch-bill
 * @desc    Simulate fetching bill details for a consumer account
 * @access  Private (Bearer token)
 */
router.post("/fetch-bill", requireAuth, (req, res) => {
  const { category, billerName, consumerNumber } = req.body;

  if (!category || !billerName || !consumerNumber) {
    return res.status(400).json({
      success: false,
      error: { message: "Category, Biller Name, and Consumer Number are required.", statusCode: 400 }
    });
  }

  // Find provider default amount or randomize slightly
  let baseAmount = 1450;
  for (const cat of BILL_CATEGORIES) {
    const match = cat.providers.find((p) => p.name === billerName);
    if (match) {
      baseAmount = match.sampleAmount;
      break;
    }
  }

  const billId = `BILL-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
  const dueDate = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  res.status(200).json({
    success: true,
    message: "Bill retrieved successfully from provider sandbox.",
    data: {
      billNumber: billId,
      category,
      billerName,
      consumerNumber: consumerNumber.trim(),
      consumerName: req.user.name || "Customer Account",
      billingPeriod: "01 Oct 2026 - 31 Oct 2026",
      dueDate,
      amount: baseAmount,
      currency: "INR",
      status: "Unpaid",
      disclaimer: "EDUCATIONAL SANDBOX: Simulated utility bill record."
    },
    timestamp: new Date().toISOString()
  });
});

/**
 * @route   POST /api/bills/pay
 * @desc    Execute utility bill payment with ledger expense creation and notifications
 * @access  Private (Bearer token)
 */
router.post("/pay", requireAuth, ensureActiveAccount, async (req, res, next) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        error: {
          message: "Utility payments require an active owned account and an authoritative database balance.",
          statusCode: 503
        }
      });
    }

    const userId = req.user._id ? req.user._id : req.user.id;
    const {
      category,
      billerName,
      consumerNumber,
      billNumber,
      amount,
      paymentAccountId,
      paymentAccount,
      cardId,
      otp
    } = req.body;

    if (!category || !billerName || !consumerNumber || !amount) {
      return res.status(400).json({
        success: false,
        error: { message: "Category, Biller, Consumer Number, and Amount are required.", statusCode: 400 }
      });
    }

    const numericAmount = Number(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        success: false,
        error: { message: "Valid payment amount is required.", statusCode: 400 }
      });
    }

    const accountNumber = paymentAccount ? paymentAccount.trim().toUpperCase() : "";
    const sourceAccountQuery = {
      user: userId,
      accountStatus: "Active"
    };
    if (paymentAccountId) {
      if (!mongoose.isValidObjectId(paymentAccountId)) {
        return res.status(400).json({
          success: false,
          error: { message: "A valid payment source account is required.", statusCode: 400 }
        });
      }
      sourceAccountQuery._id = paymentAccountId;
    } else if (accountNumber) {
      sourceAccountQuery.accountNumber = accountNumber;
    } else {
      return res.status(400).json({
        success: false,
        error: { message: "Select an active payment source account.", statusCode: 400 }
      });
    }

    const sourceAccount = await Account.findOne(sourceAccountQuery);
    if (!sourceAccount) {
      return res.status(404).json({
        success: false,
        error: { message: "Active payment source account not found or access denied.", statusCode: 404 }
      });
    }
    if (accountNumber && accountNumber !== sourceAccount.accountNumber.toUpperCase()) {
      return res.status(400).json({
        success: false,
        error: { message: "Payment source account details do not match the selected account.", statusCode: 400 }
      });
    }

    let linkedCard = null;
    if (cardId) {
      if (!mongoose.isValidObjectId(cardId)) {
        return res.status(400).json({
          success: false,
          error: { message: "A valid card ID is required.", statusCode: 400 }
        });
      }
      linkedCard = await Card.findOne({ _id: cardId, user: userId });
      if (!linkedCard) {
        return res.status(404).json({
          success: false,
          error: { message: "Selected card not found or access denied.", statusCode: 404 }
        });
      }
    }

    // OTP / PIN validation (Sandbox default: 123456)
    const validSandboxOtp = "123456";
    if (otp && otp.toString().trim() !== validSandboxOtp) {
      return res.status(400).json({
        success: false,
        error: {
          message: "Invalid transaction authorization PIN/OTP. Enter '123456' for simulation approval.",
          statusCode: 400
        }
      });
    }

    const currentBalance = await computeAccountBalance(
      { ...req.user, _id: userId },
      sourceAccount,
      undefined,
      { requireDatabase: true }
    );
    if (currentBalance < numericAmount) {
      return res.status(400).json({
        success: false,
        error: {
          message: `Insufficient funds. Bill payment ₹${numericAmount.toLocaleString("en-IN")} exceeds available balance of ₹${currentBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}.`,
          statusCode: 400,
          availableBalance: currentBalance
        }
      });
    }

    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const paymentRef = `BP-${dateStamp}-${randomSuffix}`;
    const cleanAccount = sourceAccount.accountNumber;
    let billRecord;
    let updatedBalance = currentBalance;
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const lockedAccount = await Account.findOne({
          _id: sourceAccount._id,
          user: userId,
          accountStatus: "Active"
        }).session(session);
        if (!lockedAccount) {
          throw createBillPaymentError(404, "Active payment source account not found or access denied.");
        }

        const lockedBalance = await computeAccountBalance(
          { ...req.user, _id: userId },
          lockedAccount,
          session,
          { requireDatabase: true }
        );
        if (lockedBalance < numericAmount) {
          throw createBillPaymentError(
            400,
            `Insufficient funds. Bill payment ₹${numericAmount.toLocaleString("en-IN")} exceeds available balance of ₹${lockedBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}.`,
            lockedBalance
          );
        }

        const accountLock = await Account.updateOne(
          { _id: lockedAccount._id, user: userId, accountStatus: "Active" },
          { $inc: { ledgerRevision: 1 } },
          { session }
        );
        if (accountLock.matchedCount !== 1) {
          throw createBillPaymentError(409, "The selected payment account changed before payment could be completed.");
        }

        const transactionDate = new Date();
        const [tx] = await Transaction.create([{
          user: userId,
          account: lockedAccount._id,
          accountNumber: cleanAccount,
          cardId: linkedCard?._id || null,
          transactionId: `TX-BP-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
          title: `${billerName.trim()} (${category})`,
          category: "Bills & Utilities",
          type: "expense",
          amount: numericAmount,
          paymentMethod: "NexBank Direct Debit",
          description: `Utility bill payment for consumer #${consumerNumber.trim()} [Ref: ${paymentRef}]`,
          date: transactionDate,
          status: "Completed"
        }], { session });

        [billRecord] = await BillPayment.create([{
          user: userId,
          paymentId: paymentRef,
          category,
          billerName: billerName.trim(),
          consumerNumber: consumerNumber.trim(),
          billNumber: billNumber || paymentRef,
          billingPeriod: "Current Billing Cycle",
          dueDate: transactionDate,
          amount: numericAmount,
          paymentAccount: cleanAccount,
          card: linkedCard?._id || null,
          status: "Paid",
          paymentMethod: "NexBank Direct Debit",
          transactionReference: paymentRef,
          transaction: tx._id
        }], { session });

        updatedBalance = await computeAccountBalance(
          { ...req.user, _id: userId },
          lockedAccount,
          session,
          { requireDatabase: true }
        );
      });
    } catch (error) {
      if (isTransactionUnavailableError(error)) {
        return res.status(503).json({
          success: false,
          error: {
            message: "Utility payments require transaction-capable MongoDB; no payment was recorded.",
            statusCode: 503
          }
        });
      }
      if (error.statusCode) {
        return res.status(error.statusCode).json({
          success: false,
          error: {
            message: error.message,
            statusCode: error.statusCode,
            ...(error.availableBalance !== undefined ? { availableBalance: error.availableBalance } : {})
          }
        });
      }
      return next(error);
    } finally {
      await session.endSession();
    }

    try {
      await createNotificationOnce({
        user: userId,
        title: "Utility Bill Payment Successful",
        message: `₹${numericAmount.toLocaleString("en-IN")} paid towards ${billerName.trim()} (${category}) for consumer #${consumerNumber.trim()}. Reference: ${paymentRef}.`,
        type: "transaction",
        eventId: createNotificationEventId("utility-bill-paid", paymentRef)
      });
    } catch (notifErr) {
      console.error("[BILLPAY] Notification error:", notifErr.message);
    }

    return res.status(201).json({
      success: true,
      message: "Bill payment processed successfully.",
      data: {
        paymentId: paymentRef,
        category,
        billerName: billerName.trim(),
        consumerNumber: consumerNumber.trim(),
        billNumber: billNumber || paymentRef,
        amount: numericAmount,
        status: "Paid",
        paymentAccount: cleanAccount,
        paymentAccountId: sourceAccount._id,
        transactionReference: paymentRef,
        paidAt: billRecord.createdAt,
        newBalance: updatedBalance
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/bills/history
 * @desc    Retrieve bill payment history for the authenticated user
 * @access  Private (Bearer token)
 */
router.get("/history", requireAuth, async (req, res, next) => {
  try {
    if (isDbConnected() && req.user && req.user._id) {
      const requestedCardId = String(req.query.cardId || "").trim();
      let historyQuery = { user: req.user._id };

      if (requestedCardId) {
        if (!mongoose.isValidObjectId(requestedCardId)) {
          return res.status(400).json({
            success: false,
            error: { message: "Invalid card ID.", statusCode: 400 }
          });
        }
        const selectedCard = await Card.findOne({ _id: requestedCardId, user: req.user._id });
        if (!selectedCard) {
          return res.status(404).json({
            success: false,
            error: { message: "Selected card not found or access denied.", statusCode: 404 }
          });
        }
        historyQuery = selectedCard.isPrimary
          ? {
              user: req.user._id,
              $or: [{ card: selectedCard._id }, { card: null }]
            }
          : { user: req.user._id, card: selectedCard._id };
      }

      const history = await BillPayment.find(historyQuery).sort({ createdAt: -1 });
      return res.status(200).json({
        success: true,
        count: history.length,
        data: history,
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

export default router;
