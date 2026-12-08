import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth, ensureActiveAccount } from "../middleware/authMiddleware.js";
import { BillPayment } from "../models/BillPayment.js";
import { Transaction } from "../models/Transaction.js";
import { User } from "../models/User.js";
import { Notification } from "../models/Notification.js";
import { isDbConnected } from "../config/db.js";
import { isEligibleFinancialTransaction } from "../../../shared/financialTransactionRules.js";

const router = Router();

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

// Helper to determine authoritative balance for customer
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
    const userId = req.user._id ? req.user._id : req.user.id;
    const {
      category,
      billerName,
      consumerNumber,
      billNumber,
      amount,
      paymentAccount,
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

    // Authoritative balance verification
    const currentBalance = await getAuthoritativeBalance(userId);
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
    const cleanAccount = paymentAccount || req.user.accountNumber || "NB8577145";

    if (isDbConnected() && req.user && req.user._id) {
      // 1. Create Transaction (Type: expense)
      const tx = await Transaction.create({
        user: req.user._id,
        transactionId: `TX-BP-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
        title: `${billerName.trim()} (${category})`,
        category: "Bills & Utilities",
        type: "expense",
        amount: numericAmount,
        paymentMethod: "NexBank Direct Debit",
        description: `Utility bill payment for consumer #${consumerNumber.trim()} [Ref: ${paymentRef}]`,
        date: new Date(),
        status: "Completed"
      });

      // 2. Create BillPayment record
      const billRecord = await BillPayment.create({
        user: req.user._id,
        paymentId: paymentRef,
        category,
        billerName: billerName.trim(),
        consumerNumber: consumerNumber.trim(),
        billNumber: billNumber || paymentRef,
        billingPeriod: "Current Billing Cycle",
        dueDate: new Date(),
        amount: numericAmount,
        paymentAccount: cleanAccount,
        status: "Paid",
        paymentMethod: "NexBank Direct Debit",
        transactionReference: paymentRef,
        transaction: tx._id
      });

      // 3. Create In-App Notification
      try {
        await Notification.create({
          user: req.user._id,
          title: "Utility Bill Payment Successful",
          message: `₹${numericAmount.toLocaleString("en-IN")} paid towards ${billerName.trim()} (${category}) for consumer #${consumerNumber.trim()}. Reference: ${paymentRef}.`,
          type: "transaction",
          isRead: false
        });
      } catch (notifErr) {
        console.error("[BILLPAY] Notification error:", notifErr.message);
      }

      const updatedBalance = await getAuthoritativeBalance(req.user._id);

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
          transactionReference: paymentRef,
          paidAt: billRecord.createdAt,
          newBalance: updatedBalance
        }
      });
    }

    // In-memory fallback
    res.status(201).json({
      success: true,
      message: "Bill payment processed successfully (Development fallback).",
      data: {
        paymentId: paymentRef,
        category,
        billerName: billerName.trim(),
        consumerNumber: consumerNumber.trim(),
        billNumber: billNumber || paymentRef,
        amount: numericAmount,
        status: "Paid",
        paymentAccount: cleanAccount,
        transactionReference: paymentRef,
        paidAt: new Date().toISOString(),
        newBalance: Math.max(0, currentBalance - numericAmount)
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
      const history = await BillPayment.find({ user: req.user._id }).sort({ createdAt: -1 });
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
