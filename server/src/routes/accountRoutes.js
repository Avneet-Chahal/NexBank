import { Router } from "express";
import fs from "fs";
import path from "path";
import { Readable, pipeline } from "stream";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";
import mongoose from "mongoose";

import { requireAuth } from "../middleware/authMiddleware.js";
import { getAllTransactions } from "../data/transactionStore.js";
import { Transaction } from "../models/Transaction.js";
import { User } from "../models/User.js";
import { Account } from "../models/Account.js";
import { Card } from "../models/Card.js";
import { findUserByEmail } from "../data/userStore.js";
import { AccountApplication } from "../models/AccountApplication.js";
import { AccountClosureRequest } from "../models/AccountClosureRequest.js";
import { Notification } from "../models/Notification.js";
import { Transfer } from "../models/Transfer.js";
import { isDbConnected } from "../config/db.js";
import { computeAccountBalance } from "../services/accountBalanceService.js";
import {
  buildStatementView,
  createStatementCsv
} from "../services/accountStatementService.js";
import {
  isCreditTransaction,
  isDebitTransaction,
  isEligibleFinancialTransaction,
  isReversedTransaction
} from "../../../shared/financialTransactionRules.js";
import { createNotification } from "../data/notificationStore.js";
import { createNotificationEventId, createNotificationOnce } from "../services/notificationService.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = Router();

function getStatementTypeValues(type) {
  const normalizedType = String(type || "").toLowerCase();
  if (!normalizedType || normalizedType === "all") return [];
  if (normalizedType === "income" || normalizedType === "credit") return ["income", "credit"];
  if (normalizedType === "expense" || normalizedType === "debit") return ["expense", "debit"];
  return normalizedType ? [normalizedType] : [];
}

async function loadStatementLedger(user, requestedCardId = "") {
  const userId = user._id || user.id;
  if (isDbConnected() && userId) {
    let cardFilter = {};
    let accountFilter = { user: userId };
    if (requestedCardId) {
      if (!mongoose.isValidObjectId(requestedCardId)) {
        const error = new Error("Invalid selected card.");
        error.statusCode = 400;
        throw error;
      }
      const selectedCard = await Card.findOne({ _id: requestedCardId, user: userId });
      if (!selectedCard) {
        const error = new Error("Selected card not found or access denied.");
        error.statusCode = 404;
        throw error;
      }
      if (!selectedCard.isPrimary) {
        cardFilter = { cardId: selectedCard._id };
        accountFilter = selectedCard.account
          ? { user: userId, _id: selectedCard.account }
          : { user: userId, accountNumber: selectedCard.accountNumber };
      }
    }
    const [accounts, transactions] = await Promise.all([
      Account.find(accountFilter).sort({ isPrimary: -1, createdAt: 1 }),
      Transaction.find({ user: userId, ...cardFilter }).sort({ date: -1 })
    ]);
    return { accounts, transactions, source: "MongoDB Atlas" };
  }

  const demoUser = findUserByEmail(user.email);
  if (!demoUser) {
    const error = new Error("An authoritative statement ledger is unavailable.");
    error.statusCode = 503;
    throw error;
  }

  const account = {
    _id: "ACC-DEMO-001",
    accountNumber: demoUser.accountNumber,
    accountType: demoUser.accountType,
    balance: Number(demoUser.balance || 0),
    isPrimary: true,
    ifsc: "NXBK0001001",
    branchName: "Development Store"
  };
  return {
    accounts: [account],
    transactions: getAllTransactions({ userId: demoUser.id, sortBy: "newest" }),
    source: "Development Store"
  };
}

function statementAccountPayload(account, req) {
  if (!account) {
    return {
      id: "all",
      accountNumber: "All owned accounts",
      accountType: "Consolidated",
      holder: req.user.name
    };
  }

  return {
    id: account._id,
    accountNumber: account.maskedNumber || account.accountNumber,
    accountType: account.accountType,
    holder: req.user.name,
    ifsc: account.ifsc,
    branch: account.branchName
  };
}

async function notifyStatementGenerated(req, format, accountId) {
  const userId = req.user._id || req.user.id;
  const period = `${req.query.from || "All records"} to ${req.query.to || "Today"}`;
  const title = "Account Statement Generated";
  const message = `Your ${format.toUpperCase()} statement for ${period} is ready.`;
  const eventId = createNotificationEventId(
    "statement-generated",
    format,
    accountId || "all",
    req.query.from || "",
    req.query.to || "",
    req.query.type || "all",
    req.query.status || "all"
  );
  if (isDbConnected()) {
    await createNotificationOnce({
      user: userId,
      title,
      message,
      type: "activity",
      eventId
    });
  } else {
    createNotification({ title, message, type: "activity", eventId }, String(userId));
  }
}

/**
 * Ensures user has at least one primary account in MongoDB Atlas matching their registered account
 */
async function ensurePrimaryAccount(user) {
  if (!isDbConnected() || !user || !user._id) return null;

  let existing = await Account.findOne({ user: user._id, isPrimary: true });
  if (!existing) {
    existing = await Account.findOne({ user: user._id });
    if (existing) {
      existing.isPrimary = true;
      await existing.save();
      return existing;
    }
  }

  if (!existing) {
    const accNumber = user.accountNumber || `NB${Math.floor(1000000 + Math.random() * 9000000)}`;
    existing = await Account.create({
      user: user._id,
      accountNumber: accNumber,
      accountType: user.accountType || "Savings Account",
      nickname: "Primary Checking",
      balance: user.balance !== undefined ? user.balance : 84250.75,
      currency: user.currency || "INR",
      accountStatus: user.accountStatus || "Active",
      isPrimary: true,
      ifsc: "NXBK0001001",
      branchName: "Connaught Place Flagship Branch, New Delhi [SIMULATED]",
      branchCode: "NXBK-DEL-01",
      limits: {
        perTransactionLimit: 50000,
        dailyTransferLimit: 100000,
        dailyTransactionCount: 20
      },
      preferences: {
        statementFrequency: "Monthly",
        emailAlerts: true,
        smsAlerts: true,
        internationalTransfers: false
      }
    });
  }

  return existing;
}

// =============================================================================
// 1. Existing Legacy Routes (Preserved for compatibility)
// =============================================================================

const ACCOUNT_SUMMARY_RECORD = {
  accountHolder: "Demo Customer",
  accountNumber: "NB8577145",
  accountType: "Savings Account",
  balance: 84250.75,
  currency: "INR",
  accountStatus: "Active",
  metrics: {
    totalIncome: 67000.0,
    totalExpenses: 9718.0,
    netSavings: 57282.0,
    availableBalance: 84250.75,
    expensePercentage: 14,
    savingsPercentage: 86
  },
  lastAuditTimestamp: new Date().toISOString()
};

router.get("/summary", async (req, res, next) => {
  try {
    await new Promise((resolve) => setTimeout(resolve, 60));
    const requestedCurrency = req.query.currency || ACCOUNT_SUMMARY_RECORD.currency;

    const summaryData = {
      ...ACCOUNT_SUMMARY_RECORD,
      currency: requestedCurrency,
      retrievedAt: new Date().toISOString()
    };

    res.status(200).json({
      success: true,
      message: "Account financial summary retrieved successfully",
      data: summaryData,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

router.get("/statement/sample", (req, res, next) => {
  const statementPath = path.resolve(__dirname, "../data/sample_statement.csv");

  if (!fs.existsSync(statementPath)) {
    return res.status(404).json({
      success: false,
      message: "Sample statement file not found"
    });
  }

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="nexbank_sample_statement.csv"'
  );

  const readStream = fs.createReadStream(statementPath);

  pipeline(readStream, res, (err) => {
    if (err) {
      if (!readStream.destroyed) readStream.destroy();
      if (!res.headersSent) {
        return res.status(500).json({
          success: false,
          message: "Stream pipeline error occurred while downloading statement",
          error: err.message
        });
      }
    }
  });
});

router.get("/statement/export", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id ? req.user._id.toString() : req.user.id;
    const { accounts, transactions } = await loadStatementLedger(req.user, req.query.cardId);
    const view = buildStatementView({
      accounts,
      transactions,
      accountId: req.query.accountId || "all",
      from: req.query.from,
      to: req.query.to,
      type: req.query.type,
      status: req.query.status,
      includeAll: true
    });

    const filename = `nexbank_statement_${userId}_${Date.now()}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    const stream = Readable.from([createStatementCsv(view.filteredTransactions)]);
    pipeline(stream, res, (err) => {
      if (err) {
        if (!stream.destroyed) stream.destroy();
        if (!res.headersSent) {
          return res.status(500).json({
            success: false,
            message: "Stream pipeline error while exporting statement",
            error: err.message
          });
        }
      } else {
        notifyStatementGenerated(req, "csv", req.query.accountId || "all").catch((notificationError) => {
          console.error("[STATEMENT] CSV export notification error:", notificationError.message);
        });
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get("/statement", requireAuth, async (req, res, next) => {
  try {
    const { accounts, transactions, source } = await loadStatementLedger(req.user, req.query.cardId);
    const view = buildStatementView({
      accounts,
      transactions,
      accountId: req.query.accountId || "all",
      from: req.query.from,
      to: req.query.to,
      type: req.query.type,
      status: req.query.status,
      page: req.query.page,
      limit: req.query.limit,
      includeAll: req.query.all === "true"
    });

    return res.status(200).json({
      success: true,
      data: {
        account: statementAccountPayload(view.account, req),
        period: view.period,
        openingBalance: view.openingBalance,
        totalCredits: view.totalCredits,
        totalDebits: view.totalDebits,
        closingBalance: view.closingBalance,
        transactionCount: view.transactionCount,
        transactions: view.transactions
      },
      pagination: view.pagination,
      source,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

router.get("/statement/pdf", requireAuth, async (req, res, next) => {
  try {
    const { accounts, transactions } = await loadStatementLedger(req.user, req.query.cardId);
    const view = buildStatementView({
      accounts,
      transactions,
      accountId: req.query.accountId || "all",
      from: req.query.from,
      to: req.query.to,
      type: req.query.type,
      status: req.query.status,
      includeAll: true
    });
    const account = view.account;
    const accountLabel = account
      ? `${account.maskedNumber || account.accountNumber} (${account.accountType})`
      : "All owned accounts (consolidated)";

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="nexbank_statement_${Date.now()}.pdf"`
    );

    const doc = new PDFDocument({ margin: 40, size: "A4", bufferPages: true });
    doc.pipe(res);
    doc.rect(40, 40, 515, 60).fill("#0F172A");
    doc.fillColor("#FFFFFF").fontSize(22).font("Helvetica-Bold").text("NexBank", 55, 52);
    doc.fontSize(10).font("Helvetica").fillColor("#94A3B8")
      .text("CORE BANKING MANAGEMENT SYSTEM [SIMULATED]", 55, 78);
    doc.fontSize(10).font("Helvetica-Bold").fillColor("#38BDF8")
      .text("ACCOUNT STATEMENT", 405, 64);

    doc.rect(40, 115, 515, 80).fillAndStroke("#F8FAFC", "#E2E8F0");
    doc.fillColor("#0F172A").fontSize(9).font("Helvetica-Bold");
    doc.text(`Account Holder: ${req.user.name || "Account Holder"}`, 55, 127);
    doc.text(`Account: ${accountLabel}`, 55, 145, { width: 240 });
    doc.text(`Statement Period: ${req.query.from || "All Records"} to ${req.query.to || "Today"}`, 320, 127, { width: 220 });
    doc.text(`Cashflow: ${req.query.type || "All"} · Status: ${req.query.status || "All"}`, 320, 145, { width: 220 });
    doc.font("Helvetica").fontSize(8).fillColor("#64748B")
      .text(`Generated: ${new Date().toLocaleDateString("en-IN")} · Records: ${view.transactionCount}`, 55, 174);

    const summaryY = 210;
    const summaryCards = [
      { x: 40, width: 122, label: "OPENING BALANCE", value: view.openingBalance, fill: "#EFF6FF", stroke: "#BFDBFE", color: "#1E40AF" },
      { x: 171, width: 122, label: "TOTAL CREDITS", value: view.totalCredits, fill: "#ECFDF5", stroke: "#A7F3D0", color: "#065F46" },
      { x: 302, width: 122, label: "TOTAL DEBITS", value: view.totalDebits, fill: "#FEF2F2", stroke: "#FECACA", color: "#991B1B" },
      { x: 433, width: 122, label: "CLOSING BALANCE", value: view.closingBalance, fill: "#F0FDF4", stroke: "#86EFAC", color: "#166534" }
    ];
    for (const card of summaryCards) {
      doc.rect(card.x, summaryY, card.width, 45).fillAndStroke(card.fill, card.stroke);
      doc.fillColor(card.color).fontSize(7).font("Helvetica-Bold").text(card.label, card.x + 7, summaryY + 8);
      doc.fontSize(10).text(`Rs. ${Number(card.value).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, card.x + 7, summaryY + 23);
    }

    const drawTableHeader = (top) => {
      doc.rect(40, top, 515, 20).fill("#1E293B");
      doc.fillColor("#FFFFFF").fontSize(7).font("Helvetica-Bold");
      doc.text("DATE", 45, top + 6, { width: 50 });
      doc.text("REFERENCE", 98, top + 6, { width: 88 });
      doc.text("DESCRIPTION / CATEGORY", 190, top + 6, { width: 150 });
      doc.text("TYPE", 345, top + 6, { width: 45 });
      doc.text("AMOUNT", 392, top + 6, { width: 78, align: "right" });
      doc.text("STATUS", 478, top + 6, { width: 72 });
    };

    drawTableHeader(275);
    let rowY = 299;
    const pdfTransactions = [...view.filteredTransactions].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
    );
    for (let index = 0; index < pdfTransactions.length; index += 1) {
      if (rowY > 742) {
        doc.addPage();
        drawTableHeader(45);
        rowY = 69;
      }

      const transaction = pdfTransactions[index];
      if (index % 2 === 1) doc.rect(40, rowY - 3, 515, 17).fill("#F8FAFC");
      const credit = isCreditTransaction(transaction);
      const reversed = isReversedTransaction(transaction);
      const dateLabel = transaction.date
        ? new Date(transaction.date).toLocaleDateString("en-IN")
        : "";
      const reference = String(transaction.transactionId || transaction.id || transaction._id || "").slice(0, 15);
      const description = `${transaction.title || ""} (${transaction.category || "General"})`.slice(0, 34);
      const statusLabel = reversed ? "Reversed" : transaction.status || "Completed";

      doc.font("Helvetica").fontSize(7).fillColor("#334155");
      doc.text(dateLabel, 45, rowY, { width: 50 });
      doc.font("Courier").text(reference, 98, rowY, { width: 88 });
      doc.font("Helvetica").text(description, 190, rowY, { width: 150 });
      doc.text(String(transaction.type || (credit ? "credit" : "debit")).toUpperCase(), 345, rowY, { width: 45 });
      doc.fillColor(credit ? "#059669" : "#DC2626")
        .text(`${credit ? "+" : "-"}Rs. ${Number(transaction.amount || 0).toFixed(2)}`, 392, rowY, { width: 78, align: "right" });
      doc.fillColor(reversed ? "#B91C1C" : "#475569").text(statusLabel, 478, rowY, { width: 72 });
      rowY += 18;
    }

    if (pdfTransactions.length === 0) {
      doc.font("Helvetica").fontSize(9).fillColor("#64748B")
        .text("No transactions match the selected statement filters.", 55, rowY + 10);
    }

    const pageRange = doc.bufferedPageRange();
    for (let pageIndex = pageRange.start; pageIndex < pageRange.start + pageRange.count; pageIndex += 1) {
      doc.switchToPage(pageIndex);
      doc.font("Helvetica").fontSize(7).fillColor("#64748B")
        .text("NexBank educational banking simulation", 40, 770, { width: 515, align: "center" });
    }
    res.once("finish", () => {
      notifyStatementGenerated(req, "pdf", req.query.accountId || "all").catch((notificationError) => {
        console.error("[STATEMENT] PDF export notification error:", notificationError.message);
      });
    });
    doc.end();
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// 2. Phase 4: Customer Multi-Account Management Routes
// =============================================================================

/**
 * @route   GET /api/accounts
 * @desc    Retrieve all bank accounts belonging to the authenticated customer
 * @access  Private (Bearer token)
 */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;

    if (isDbConnected()) {
      await ensurePrimaryAccount(req.user);
      const accounts = await Account.find({ user: userId }).sort({ isPrimary: -1, createdAt: 1 });

      const accountsWithBalance = await Promise.all(
        accounts.map(async (acc) => {
          const authBalance = await computeAccountBalance(req.user, acc);
          const obj = acc.toJSON();
          obj.availableBalance = authBalance;
          obj.ledgerBalance = authBalance;
          return obj;
        })
      );

      return res.status(200).json({
        success: true,
        count: accountsWithBalance.length,
        data: accountsWithBalance,
        source: "MongoDB Atlas"
      });
    }

    // Offline / Demo fallback
    const fallbackAccount = {
      _id: "ACC-DEMO-001",
      accountNumber: req.user.accountNumber || "NB8577145",
      maskedAccountNumber: `•••• ${(req.user.accountNumber || "NB8577145").slice(-4)}`,
      accountType: req.user.accountType || "Savings Account",
      nickname: "Primary Checking",
      accountStatus: "Active",
      isPrimary: true,
      balance: req.user.balance || 84250.75,
      availableBalance: req.user.balance || 84250.75,
      ledgerBalance: req.user.balance || 84250.75,
      currency: "INR",
      ifsc: "NXBK0001001",
      branchName: "Connaught Place Branch, New Delhi [SIMULATED]",
      branchCode: "NXBK-DEL-01",
      createdAt: new Date().toISOString(),
      limits: {
        perTransactionLimit: 50000,
        dailyTransferLimit: 100000,
        dailyTransactionCount: 20
      },
      preferences: {
        statementFrequency: "Monthly",
        emailAlerts: true,
        smsAlerts: true
      }
    };

    res.status(200).json({
      success: true,
      count: 1,
      data: [fallbackAccount],
      source: "Local Demo Fallback"
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/accounts/applications/all
 * @desc    Admin: Retrieve all customer account opening applications
 * @access  Private (Staff/Admin)
 */
router.get("/applications/all", requireAuth, async (req, res, next) => {
  try {
    if (isDbConnected()) {
      const apps = await AccountApplication.find({})
        .populate("user", "name email accountNumber")
        .sort({ createdAt: -1 });
      return res.status(200).json({
        success: true,
        count: apps.length,
        data: apps
      });
    }
    return res.status(200).json({ success: true, count: 0, data: [] });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/accounts/applications
 * @desc    Retrieve authenticated customer's account opening applications
 * @access  Private (Bearer token)
 */
router.get("/applications", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    if (isDbConnected()) {
      const apps = await AccountApplication.find({ user: userId }).sort({ createdAt: -1 });
      return res.status(200).json({
        success: true,
        count: apps.length,
        data: apps
      });
    }
    return res.status(200).json({ success: true, count: 0, data: [] });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/accounts/applications
 * @desc    Submit an application for opening an additional customer account
 * @access  Private (Bearer token)
 */
router.post("/applications", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const {
      accountType,
      initialDeposit = 1000,
      sourceOfFunds = "Salary",
      occupation,
      annualIncomeRange = "₹5L - ₹10L",
      purpose = "Everyday Personal Banking",
      branch = "Connaught Place Flagship Branch, New Delhi [SIMULATED]"
    } = req.body;

    if (!accountType || !["Savings Account", "Current Account", "Salary Account"].includes(accountType)) {
      return res.status(400).json({
        success: false,
        error: { message: "Valid account type (Savings, Current, or Salary) is required.", statusCode: 400, field: "accountType" }
      });
    }

    if (!occupation || !occupation.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Occupation is required for account application review.", statusCode: 400, field: "occupation" }
      });
    }

    const numDeposit = Number(initialDeposit);
    if (isNaN(numDeposit) || numDeposit < 500) {
      return res.status(400).json({
        success: false,
        error: { message: "Minimum initial deposit is ₹500 for simulated account opening.", statusCode: 400, field: "initialDeposit" }
      });
    }

    const appId = `APP-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;

    if (isDbConnected()) {
      const createdApp = await AccountApplication.create({
        user: userId,
        applicationId: appId,
        accountType,
        initialDeposit: numDeposit,
        sourceOfFunds,
        occupation: occupation.trim(),
        annualIncomeRange,
        purpose: purpose.trim(),
        branch,
        status: "Pending"
      });

      // In-app notification
      try {
        await Notification.create({
          user: userId,
          title: "Account Application Submitted",
          message: `Your application (${appId}) for a new ${accountType} has been submitted and is currently pending review.`,
          type: "activity"
        });
      } catch (e) {
        console.warn("[ACCOUNT_APP] Notification error:", e.message);
      }

      return res.status(201).json({
        success: true,
        message: "Account application submitted successfully for review.",
        data: createdApp
      });
    }

    // Offline response
    res.status(201).json({
      success: true,
      message: "Account application recorded in local demo mode.",
      data: {
        applicationId: appId,
        accountType,
        initialDeposit: numDeposit,
        status: "Pending",
        createdAt: new Date().toISOString()
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/accounts/applications/:applicationId/review
 * @desc    Review and approve/reject account application
 * @access  Private (Staff / Admin simulation)
 */
router.patch("/applications/:applicationId/review", requireAuth, async (req, res, next) => {
  try {
    const { applicationId } = req.params;
    const { status, adminRemarks = "" } = req.body;

    if (!["Approved", "Rejected", "Under Review"].includes(status)) {
      return res.status(400).json({
        success: false,
        error: { message: "Status must be 'Approved', 'Rejected', or 'Under Review'.", statusCode: 400 }
      });
    }

    if (!isDbConnected()) {
      return res.status(200).json({
        success: true,
        message: `Application ${applicationId} marked as ${status} (simulation).`,
        data: { applicationId, status }
      });
    }

    const app = await AccountApplication.findOne({
      $or: [{ applicationId }, { _id: mongoose.isValidObjectId(applicationId) ? applicationId : null }]
    });

    if (!app) {
      return res.status(404).json({
        success: false,
        error: { message: "Account application not found.", statusCode: 404 }
      });
    }

    app.status = status;
    app.adminRemarks = adminRemarks.trim();
    app.reviewedBy = req.user.name || "Compliance Officer [SIMULATED]";
    app.reviewedAt = new Date();

    let createdAccount = null;

    if (status === "Approved") {
      // Generate new distinct 9-character account number: NB + 7 digits
      let newAccNum = "";
      let isUnique = false;
      while (!isUnique) {
        newAccNum = `NB${Math.floor(1000000 + Math.random() * 9000000)}`;
        const existing = await Account.findOne({ accountNumber: newAccNum });
        if (!existing) isUnique = true;
      }

      createdAccount = await Account.create({
        user: app.user,
        accountNumber: newAccNum,
        accountType: app.accountType,
        nickname: `${app.accountType.split(" ")[0]} Account`,
        balance: app.initialDeposit || 1000,
        currency: "INR",
        accountStatus: "Active",
        isPrimary: false,
        ifsc: "NXBK0001001",
        branchName: app.branch || "Connaught Place Flagship Branch, New Delhi [SIMULATED]",
        branchCode: "NXBK-DEL-01",
        limits: {
          perTransactionLimit: 50000,
          dailyTransferLimit: 100000,
          dailyTransactionCount: 20
        }
      });

      // Record initial funding transaction
      if (app.initialDeposit > 0) {
        try {
          await Transaction.create({
            user: app.user,
            accountNumber: newAccNum,
            transactionId: `TXN-INIT-${Date.now().toString().slice(-6)}`,
            title: "Initial Account Funding Deposit",
            category: "Deposit",
            type: "income",
            amount: app.initialDeposit,
            status: "Completed",
            paymentMethod: "Initial Funding",
            description: `Opening balance deposit for new ${app.accountType}`
          });
        } catch (txErr) {
          console.warn("[ACCOUNT_APP] Initial transaction note:", txErr.message);
        }
      }

      app.resultingAccountNumber = newAccNum;
      app.resultingAccountId = createdAccount._id;

      // In-app Notification
      try {
        await Notification.create({
          user: app.user,
          title: "Account Application Approved",
          message: `Congratulations! Your new ${app.accountType} (${newAccNum}) has been approved and is now active with opening balance ₹${app.initialDeposit.toLocaleString("en-IN")}.`,
          type: "activity"
        });
      } catch (e) {
        console.warn("[ACCOUNT_APP] Notification error:", e.message);
      }
    } else if (status === "Rejected") {
      try {
        await Notification.create({
          user: app.user,
          title: "Account Application Notice",
          message: `Your application (${app.applicationId}) for ${app.accountType} was not approved. Remarks: ${adminRemarks || "Document verification criteria not satisfied."}`,
          type: "activity"
        });
      } catch (e) {
        console.warn("[ACCOUNT_APP] Notification error:", e.message);
      }
    }

    await app.save();

    return res.status(200).json({
      success: true,
      message: `Account application marked as ${status}.`,
      data: {
        application: app,
        createdAccount
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/accounts/closure-requests/all
 * @desc    Admin: Retrieve all customer account closure requests
 * @access  Private (Staff / Admin simulation)
 */
router.get("/closure-requests/all", requireAuth, async (req, res, next) => {
  try {
    if (isDbConnected()) {
      const requests = await AccountClosureRequest.find({})
        .populate("user", "name email")
        .populate("account", "accountNumber accountType balance accountStatus")
        .sort({ createdAt: -1 });
      return res.status(200).json({
        success: true,
        count: requests.length,
        data: requests
      });
    }
    return res.status(200).json({ success: true, count: 0, data: [] });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/accounts/closure-requests
 * @desc    Retrieve customer's account closure requests
 * @access  Private (Bearer token)
 */
router.get("/closure-requests", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    if (isDbConnected()) {
      const requests = await AccountClosureRequest.find({ user: userId }).sort({ createdAt: -1 });
      return res.status(200).json({
        success: true,
        count: requests.length,
        data: requests
      });
    }
    return res.status(200).json({ success: true, count: 0, data: [] });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/accounts/:accountId/closure-request
 * @desc    Submit account closure request
 * @access  Private (Bearer token)
 */
router.post("/:accountId/closure-request", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { accountId } = req.params;
    const { reason, transferRemainingBalanceTo = "", password } = req.body;

    if (!reason || reason.trim().length < 5) {
      return res.status(400).json({
        success: false,
        error: { message: "Please provide a valid reason for closure (minimum 5 characters).", statusCode: 400, field: "reason" }
      });
    }

    if (password) {
      const user = await User.findById(userId).select("+password");
      if (!user || !(await user.comparePassword(password))) {
        return res.status(401).json({
          success: false,
          error: { message: "Invalid password. Re-authentication failed for account closure.", statusCode: 401, field: "password" }
        });
      }
    }

    if (isDbConnected()) {
      const account = await Account.findOne({
        _id: mongoose.isValidObjectId(accountId) ? accountId : null,
        user: userId
      });

      if (!account) {
        return res.status(404).json({
          success: false,
          error: { message: "Account not found or does not belong to you.", statusCode: 404 }
        });
      }

      if (account.accountStatus === "Closed") {
        return res.status(400).json({
          success: false,
          error: { message: "This account is already closed.", statusCode: 400 }
        });
      }

      // Check for existing pending closure request
      const existingReq = await AccountClosureRequest.findOne({
        account: account._id,
        status: { $in: ["Pending", "Under Review"] }
      });

      if (existingReq) {
        return res.status(409).json({
          success: false,
          error: { message: "A closure request for this account is already under review.", statusCode: 409 }
        });
      }

      const currentBalance = await computeAccountBalance(req.user, account);
      const reqId = `ACR-${Date.now().toString().slice(-6)}-${Math.floor(1000 + Math.random() * 9000)}`;

      const createdRequest = await AccountClosureRequest.create({
        user: userId,
        account: account._id,
        accountNumber: account.accountNumber,
        requestId: reqId,
        reason: reason.trim(),
        transferRemainingBalanceTo: transferRemainingBalanceTo.trim(),
        settledBalance: currentBalance,
        status: "Pending"
      });

      // Notification
      try {
        await Notification.create({
          user: userId,
          title: "Account Closure Request Submitted",
          message: `Closure request (${reqId}) for account ${account.maskedNumber} has been received and logged for review.`,
          type: "security"
        });
      } catch (e) {
        console.warn("[ACCOUNT_CLOSURE] Notification error:", e.message);
      }

      return res.status(201).json({
        success: true,
        message: "Account closure request submitted for administrative review.",
        data: createdRequest
      });
    }

    res.status(201).json({
      success: true,
      message: "Account closure request submitted in local mode.",
      data: {
        requestId: `ACR-LOCAL-${Date.now()}`,
        status: "Pending",
        reason
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/accounts/closure-requests/:requestId/review
 * @desc    Review and approve/reject account closure request
 * @access  Private (Staff / Admin simulation)
 */
router.patch("/closure-requests/:requestId/review", requireAuth, async (req, res, next) => {
  try {
    const { requestId } = req.params;
    const { status, adminRemarks = "" } = req.body;

    if (!["Approved", "Rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        error: { message: "Status must be either 'Approved' or 'Rejected'.", statusCode: 400 }
      });
    }

    if (!isDbConnected()) {
      return res.status(200).json({
        success: true,
        message: `Closure request ${requestId} marked as ${status} (simulation).`,
        data: { requestId, status }
      });
    }

    const closureReq = await AccountClosureRequest.findOne({
      $or: [{ requestId }, { _id: mongoose.isValidObjectId(requestId) ? requestId : null }]
    });

    if (!closureReq) {
      return res.status(404).json({
        success: false,
        error: { message: "Closure request not found.", statusCode: 404 }
      });
    }

    closureReq.status = status;
    closureReq.adminRemarks = adminRemarks.trim();
    closureReq.reviewedAt = new Date();

    if (status === "Approved") {
      const targetAccount = await Account.findById(closureReq.account);
      if (targetAccount) {
        targetAccount.accountStatus = "Closed";
        targetAccount.closedAt = new Date();
        targetAccount.closureReason = closureReq.reason;
        // Never delete account or history!
        await targetAccount.save();
      }

      try {
        await Notification.create({
          user: closureReq.user,
          title: "Account Closed Successfully",
          message: `Your account (${closureReq.accountNumber}) has been closed. Historical transaction records remain safely archived.`,
          type: "security"
        });
      } catch (e) {
        console.warn("[ACCOUNT_CLOSURE] Notification error:", e.message);
      }
    } else {
      try {
        await Notification.create({
          user: closureReq.user,
          title: "Account Closure Request Update",
          message: `Your account closure request (${closureReq.requestId}) was not approved. Remarks: ${adminRemarks || "Pending obligations."}`,
          type: "activity"
        });
      } catch (e) {
        console.warn("[ACCOUNT_CLOSURE] Notification error:", e.message);
      }
    }

    await closureReq.save();

    return res.status(200).json({
      success: true,
      message: `Account closure request marked as ${status}.`,
      data: closureReq
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/accounts/:accountId
 * @desc    Retrieve detailed information for a specific customer account
 * @access  Private (Owner or Admin)
 */
router.get("/:accountId", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { accountId } = req.params;
    const unmask = req.query.unmask === "true";
    const requestedCardId = String(req.query.cardId || "").trim();

    if (isDbConnected()) {
      await ensurePrimaryAccount(req.user);

      // Support finding by MongoDB _id or accountNumber
      const query = {
        user: userId,
        $or: [
          { accountNumber: accountId.toUpperCase() },
          { _id: mongoose.isValidObjectId(accountId) ? accountId : null }
        ]
      };

      const account = await Account.findOne(query);
      if (!account) {
        return res.status(404).json({
          success: false,
          error: { message: "Account not found or access unauthorized.", statusCode: 404 }
        });
      }

      let selectedCard = null;
      let isSecondaryCard = false;
      if (requestedCardId) {
        selectedCard = await Card.findOne({ _id: requestedCardId, user: userId });
        if (!selectedCard) {
          return res.status(404).json({
            success: false,
            error: { message: "Selected card not found or access denied.", statusCode: 404 }
          });
        }
        isSecondaryCard = !selectedCard.isPrimary;
      }

      const authBalance = isSecondaryCard
        ? Number(account.balance || 0)
        : await computeAccountBalance(req.user, account);

      // Fetch recent transactions for this account/user
      const txQuery = { user: userId };
      if (isSecondaryCard) {
        txQuery.cardId = selectedCard._id;
      }
      if (account.accountNumber && !isSecondaryCard) {
        txQuery.$or = [
          { accountNumber: account.accountNumber },
          { accountNumber: { $exists: false } },
          { accountNumber: "" }
        ];
      }

      const recentTransactions = await Transaction.find(txQuery)
        .sort({ date: -1 })
        .limit(10);

      const accountJson = account.toJSON();
      accountJson.accountHolder = req.user.name;
      accountJson.availableBalance = authBalance;
      accountJson.ledgerBalance = authBalance;
      accountJson.recentTransactions = recentTransactions;

      if (!unmask) {
        accountJson.accountNumber = account.maskedNumber;
      }

      return res.status(200).json({
        success: true,
        data: accountJson
      });
    }

    // Local fallback
    const fallbackAcc = {
      _id: accountId,
      accountNumber: unmask ? "NB8577145" : "•••• 7145",
      maskedAccountNumber: "•••• 7145",
      accountHolder: req.user.name || "Demo Customer",
      accountType: "Savings Account",
      nickname: "Primary Checking",
      accountStatus: "Active",
      isPrimary: true,
      availableBalance: 84250.75,
      ledgerBalance: 84250.75,
      ifsc: "NXBK0001001",
      branchName: "Connaught Place Flagship Branch, New Delhi [SIMULATED]",
      branchCode: "NXBK-DEL-01",
      createdAt: new Date().toISOString(),
      limits: {
        perTransactionLimit: 50000,
        dailyTransferLimit: 100000,
        dailyTransactionCount: 20
      },
      preferences: {
        statementFrequency: "Monthly",
        emailAlerts: true,
        smsAlerts: true
      },
      recentTransactions: []
    };

    res.status(200).json({
      success: true,
      data: fallbackAcc
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/accounts/:accountId/preferences
 * @desc    Update account preferences (nickname, isPrimary, notifications)
 * @access  Private (Owner)
 */
router.patch("/:accountId/preferences", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { accountId } = req.params;
    const { nickname, isPrimary, statementFrequency, emailAlerts, smsAlerts, internationalTransfers } = req.body;

    if (isDbConnected()) {
      const account = await Account.findOne({
        user: userId,
        $or: [
          { accountNumber: accountId.toUpperCase() },
          { _id: mongoose.isValidObjectId(accountId) ? accountId : null }
        ]
      });

      if (!account) {
        return res.status(404).json({
          success: false,
          error: { message: "Account not found or access unauthorized.", statusCode: 404 }
        });
      }

      if (nickname !== undefined) {
        account.nickname = nickname.trim();
      }

      if (isPrimary === true) {
        // Atomic unset of other primary accounts for this user
        await Account.updateMany({ user: userId, _id: { $ne: account._id } }, { $set: { isPrimary: false } });
        account.isPrimary = true;
      }

      if (account.preferences) {
        if (statementFrequency !== undefined) account.preferences.statementFrequency = statementFrequency;
        if (emailAlerts !== undefined) account.preferences.emailAlerts = Boolean(emailAlerts);
        if (smsAlerts !== undefined) account.preferences.smsAlerts = Boolean(smsAlerts);
        if (internationalTransfers !== undefined) account.preferences.internationalTransfers = Boolean(internationalTransfers);
      }

      await account.save();

      return res.status(200).json({
        success: true,
        message: "Account preferences updated successfully.",
        data: account
      });
    }

    res.status(200).json({
      success: true,
      message: "Preferences updated in local mode.",
      data: { accountId, nickname, isPrimary }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/accounts/:accountId/limits
 * @desc    Configure simulated transaction and transfer limits
 * @access  Private (Owner)
 */
router.patch("/:accountId/limits", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { accountId } = req.params;
    const { perTransactionLimit, dailyTransferLimit, dailyTransactionCount } = req.body;

    if (isDbConnected()) {
      const account = await Account.findOne({
        user: userId,
        $or: [
          { accountNumber: accountId.toUpperCase() },
          { _id: mongoose.isValidObjectId(accountId) ? accountId : null }
        ]
      });

      if (!account) {
        return res.status(404).json({
          success: false,
          error: { message: "Account not found or access unauthorized.", statusCode: 404 }
        });
      }

      if (!account.limits) {
        account.limits = {};
      }

      if (perTransactionLimit !== undefined) {
        const pLim = Number(perTransactionLimit);
        if (pLim < 1000 || pLim > 500000) {
          return res.status(400).json({
            success: false,
            error: { message: "Per-transaction limit must be between ₹1,000 and ₹5,00,000.", statusCode: 400 }
          });
        }
        account.limits.perTransactionLimit = pLim;
      }

      if (dailyTransferLimit !== undefined) {
        const dLim = Number(dailyTransferLimit);
        if (dLim < 5000 || dLim > 1000000) {
          return res.status(400).json({
            success: false,
            error: { message: "Daily transfer limit must be between ₹5,000 and ₹10,00,000.", statusCode: 400 }
          });
        }
        account.limits.dailyTransferLimit = dLim;
      }

      if (dailyTransactionCount !== undefined) {
        const cLim = Number(dailyTransactionCount);
        if (cLim < 1 || cLim > 100) {
          return res.status(400).json({
            success: false,
            error: { message: "Daily transaction count limit must be between 1 and 100.", statusCode: 400 }
          });
        }
        account.limits.dailyTransactionCount = cLim;
      }

      await account.save();

      return res.status(200).json({
        success: true,
        message: "Account limits configured successfully.",
        data: account.limits
      });
    }

    res.status(200).json({
      success: true,
      message: "Limits updated in local mode.",
      data: { perTransactionLimit, dailyTransferLimit, dailyTransactionCount }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/accounts/:accountId/statement
 * @desc    Generate structured ledger statement for an account matching date filters
 * @access  Private (Owner)
 */
router.get("/:accountId/statement", requireAuth, async (req, res, next) => {
  try {
    const { accounts, transactions, source } = await loadStatementLedger(req.user, req.query.cardId);
    const view = buildStatementView({
      accounts,
      transactions,
      accountId: req.params.accountId,
      from: req.query.from,
      to: req.query.to,
      type: req.query.type,
      status: req.query.status,
      page: req.query.page,
      limit: req.query.limit,
      includeAll: req.query.all === "true"
    });

    if (req.query.all === "true") {
      try {
        await notifyStatementGenerated(req, "print", req.params.accountId);
      } catch (notificationError) {
        console.error("[STATEMENT] Print preparation notification error:", notificationError.message);
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        account: statementAccountPayload(view.account, req),
        period: view.period,
        openingBalance: view.openingBalance,
        totalCredits: view.totalCredits,
        totalDebits: view.totalDebits,
        closingBalance: view.closingBalance,
        transactionCount: view.transactionCount,
        transactions: view.transactions
      },
      pagination: view.pagination,
      source,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/accounts/:accountId/statement/pdf
 * @desc    Generate and stream downloadable PDF statement using PDFKit and Node.js stream pipeline
 * @access  Private (Owner)
 */
router.get("/:accountId/statement/pdf", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { accountId } = req.params;
    const { from, to, type } = req.query;

    let account = null;
    let transactions = [];
    let openingBalance = 84250.75;
    let totalCredits = 0;
    let totalDebits = 0;
    let closingBalance = 84250.75;

    if (isDbConnected()) {
      account = await Account.findOne({
        user: userId,
        $or: [
          { accountNumber: accountId.toUpperCase() },
          { _id: mongoose.isValidObjectId(accountId) ? accountId : null }
        ]
      });

      if (account) {
        const txQuery = { user: userId };
        if (account.accountNumber) {
          txQuery.$or = [
            { accountNumber: account.accountNumber },
            { accountNumber: { $exists: false } },
            { accountNumber: "" }
          ];
        }

        const statementTypes = getStatementTypeValues(type);
        if (statementTypes.length) txQuery.type = { $in: statementTypes };
        if (from || to) {
          txQuery.date = {};
          if (from) txQuery.date.$gte = new Date(from);
          if (to) txQuery.date.$lte = new Date(to + "T23:59:59.999Z");
        }

        transactions = await Transaction.find(txQuery).sort({ date: 1 });

        totalCredits = transactions
          .filter((t) => isEligibleFinancialTransaction(t) && isCreditTransaction(t))
          .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        totalDebits = transactions
          .filter((t) => isEligibleFinancialTransaction(t) && isDebitTransaction(t))
          .reduce((sum, t) => sum + Number(t.amount || 0), 0);

        openingBalance = account.balance || 0;
        if (from) {
          const priorQuery = { user: userId, date: { $lt: new Date(from) } };
          if (account.accountNumber) {
            priorQuery.$or = [
              { accountNumber: account.accountNumber },
              { accountNumber: { $exists: false } },
              { accountNumber: "" }
            ];
          }
          const priorTxs = await Transaction.find(priorQuery);
          const priorIncome = priorTxs
            .filter((t) => isEligibleFinancialTransaction(t) && isCreditTransaction(t))
            .reduce((s, t) => s + t.amount, 0);
          const priorExpense = priorTxs
            .filter((t) => isEligibleFinancialTransaction(t) && isDebitTransaction(t))
            .reduce((s, t) => s + t.amount, 0);
          openingBalance = Math.max(0, openingBalance + priorIncome - priorExpense);
        }

        closingBalance = Math.max(0, openingBalance + totalCredits - totalDebits);
      }
    }

    if (!account) {
      account = {
        accountNumber: "NB8577145",
        maskedNumber: "•••• 7145",
        accountType: "Savings Account",
        ifsc: "NXBK0001001",
        branchName: "Connaught Place Flagship Branch [SIMULATED]"
      };
    }

    // Set streaming PDF HTTP response headers
    const filename = `nexbank_statement_${account.accountNumber}_${Date.now()}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    // Create PDFDocument stream
    const doc = new PDFDocument({ margin: 40, size: "A4" });
    doc.pipe(res);

    // Header Branding
    doc.rect(40, 40, 515, 60).fill("#0F172A");
    doc.fillColor("#FFFFFF").fontSize(22).font("Helvetica-Bold").text("NexBank", 55, 52);
    doc.fontSize(10).font("Helvetica").fillColor("#94A3B8").text("CORE BANKING MANAGEMENT SYSTEM [SIMULATED]", 55, 78);
    doc.fontSize(10).font("Helvetica-Bold").fillColor("#38BDF8").text("OFFICIAL ACCOUNT STATEMENT", 370, 64);

    doc.moveDown(2);

    // Account & Period Metadata Box
    const metaY = 115;
    doc.rect(40, metaY, 515, 80).fillAndStroke("#F8FAFC", "#E2E8F0");

    doc.fillColor("#0F172A").fontSize(10).font("Helvetica-Bold");
    doc.text(`Account Holder: ${req.user.name || "Demo Customer"}`, 55, metaY + 12);
    doc.text(`Account Number: ${account.accountNumber}`, 55, metaY + 28);
    doc.text(`Account Type: ${account.accountType}`, 55, metaY + 44);
    doc.text(`IFSC Code: ${account.ifsc || "NXBK0001001"}`, 55, metaY + 60);

    doc.text(`Statement Period: ${from || "All"} to ${to || "Today"}`, 320, metaY + 12);
    doc.text(`Branch: ${account.branchName || "Main Branch"}`, 320, metaY + 28);
    doc.text(`Generated At: ${new Date().toLocaleDateString("en-IN")}`, 320, metaY + 44);
    doc.text(`Currency: INR (Rs.)`, 320, metaY + 60);

    // Summary Figures
    const sumY = 210;
    doc.rect(40, sumY, 120, 45).fillAndStroke("#EFF6FF", "#BFDBFE");
    doc.fillColor("#1E40AF").fontSize(8).font("Helvetica-Bold").text("OPENING BALANCE", 48, sumY + 8);
    doc.fontSize(12).text(`Rs. ${openingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, 48, sumY + 22);

    doc.rect(170, sumY, 120, 45).fillAndStroke("#ECFDF5", "#A7F3D0");
    doc.fillColor("#065F46").fontSize(8).font("Helvetica-Bold").text("TOTAL CREDITS (+)", 178, sumY + 8);
    doc.fontSize(12).text(`Rs. ${totalCredits.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, 178, sumY + 22);

    doc.rect(300, sumY, 120, 45).fillAndStroke("#FEF2F2", "#FECACA");
    doc.fillColor("#991B1B").fontSize(8).font("Helvetica-Bold").text("TOTAL DEBITS (-)", 308, sumY + 8);
    doc.fontSize(12).text(`Rs. ${totalDebits.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, 308, sumY + 22);

    doc.rect(430, sumY, 125, 45).fillAndStroke("#F0FDF4", "#86EFAC");
    doc.fillColor("#166534").fontSize(8).font("Helvetica-Bold").text("CLOSING BALANCE", 438, sumY + 8);
    doc.fontSize(12).text(`Rs. ${closingBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`, 438, sumY + 22);

    // Table Header
    const tableTop = 275;
    doc.rect(40, tableTop, 515, 20).fill("#1E293B");
    doc.fillColor("#FFFFFF").fontSize(8).font("Helvetica-Bold");
    doc.text("DATE", 46, tableTop + 6);
    doc.text("REFERENCE ID", 110, tableTop + 6);
    doc.text("DESCRIPTION / CATEGORY", 205, tableTop + 6);
    doc.text("TYPE", 390, tableTop + 6);
    doc.text("AMOUNT (INR)", 450, tableTop + 6);

    let rowY = tableTop + 24;
    doc.font("Helvetica").fontSize(8);

    const maxItems = Math.min(transactions.length, 30);
    for (let i = 0; i < maxItems; i++) {
      const tx = transactions[i];
      const isAlt = i % 2 === 1;
      if (isAlt) {
        doc.rect(40, rowY - 3, 515, 16).fill("#F8FAFC");
      }

      const txDate = tx.date ? new Date(tx.date).toLocaleDateString("en-IN") : "";
      const txRef = (tx.transactionId || tx._id || "").toString().slice(0, 14);
      const reversalLabel = isReversedTransaction(tx) ? " [Reversed]" : "";
      const desc = `${(tx.title || "").slice(0, 26)} (${tx.category || "General"})${reversalLabel}`;
      const isCredit = isCreditTransaction(tx);
      const amtStr = `${isCredit ? "+" : "-"}Rs. ${Number(tx.amount || 0).toFixed(2)}`;

      doc.fillColor("#334155").text(txDate, 46, rowY);
      doc.font("Courier").text(txRef, 110, rowY).font("Helvetica");
      doc.text(desc, 205, rowY);
      doc.fillColor(isCredit ? "#059669" : "#DC2626").text(tx.type.toUpperCase(), 390, rowY);
      doc.text(amtStr, 450, rowY);

      rowY += 18;
      if (rowY > 740) break;
    }

    if (transactions.length === 0) {
      doc.fillColor("#64748B").text("No transactions recorded for the selected account in this period.", 55, rowY + 10);
    }

    // Academic Footer
    doc.rect(40, 770, 515, 30).fill("#F1F5F9");
    doc.fillColor("#64748B").fontSize(7).font("Helvetica")
      .text("ACADEMIC & EVALUATION DISCLAIMER: NexBank is an educational full-stack banking prototype. Statement data is generated from simulated double-entry ledgers.", 50, 778, { width: 495, align: "center" });

    doc.end();
  } catch (error) {
    next(error);
  }
});

export default router;
