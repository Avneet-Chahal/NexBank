import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __testDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__testDir, "../.env") });
process.env.JWT_SECRET = process.env.JWT_SECRET || "nexbank_jwt_dev_secret_key_evaluation_2026_ca2";

import assert from "assert";
import http from "node:http";
import express from "express";
import jwt from "jsonwebtoken";

import { connectDB, isDbConnected, disconnectDB } from "../src/config/db.js";
import { User } from "../src/models/User.js";
import { Account } from "../src/models/Account.js";
import { Card } from "../src/models/Card.js";
import { Transaction } from "../src/models/Transaction.js";
import { RecurringPayment } from "../src/models/RecurringPayment.js";
import { Notification } from "../src/models/Notification.js";

import cardRoutes from "../src/routes/cardRoutes.js";
import analyticsRoutes from "../src/routes/analyticsRoutes.js";
import recurringRoutes from "../src/routes/recurringRoutes.js";
import reportRoutes from "../src/routes/reportRoutes.js";
import transactionRoutes from "../src/routes/transactionRoutes.js";
import { errorHandler } from "../src/middleware/errorMiddleware.js";

const app = express();
app.use(express.json());
app.use("/api/cards", cardRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/recurring", recurringRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/transactions", transactionRoutes);
app.use(errorHandler);

const JWT_SECRET = process.env.JWT_SECRET;
let server;
let baseUrl;

async function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        Accept: "application/json",
        ...headers
      }
    };

    if (body) {
      options.headers["Content-Type"] = "application/json";
    }

    const req = http.request(options, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        const buffer = Buffer.concat(chunks);
        let parsedJson = null;
        const text = buffer.toString("utf8");
        try {
          parsedJson = JSON.parse(text);
        } catch (_) {
          // Non-JSON e.g. CSV or PDF
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: parsedJson,
          text,
          buffer
        });
      });
    });

    req.on("error", reject);
    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

function makeToken(user) {
  return jwt.sign(
    {
      id: user._id.toString(),
      _id: user._id.toString(),
      email: user.email,
      role: user.role || "customer"
    },
    JWT_SECRET,
    { expiresIn: "1h" }
  );
}

async function runTests() {
  const testStartedAt = new Date();
  console.log("=================================================");
  console.log(" Running NexBank Phase 5 Card & Intelligence Tests");
  console.log("=================================================");

  await connectDB();
  assert(isDbConnected(), "Database should be connected to MongoDB Atlas");

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });

  // Test User 1
  let user1 = await User.findOne({ email: "demo@nexbank.com" });
  if (!user1) {
    user1 = await User.create({
      name: "Demo Customer",
      email: "demo@nexbank.com",
      password: "HashedPassword123",
      accountNumber: "NB8577145",
      balance: 84250.75,
      role: "customer"
    });
  }
  const token1 = makeToken(user1);

  // Test User 2 (Isolation verification)
  let user2 = await User.findOne({ email: "sarah.crossuser@nexbank.com" });
  if (!user2) {
    user2 = await User.create({
      name: "Sarah Jenkins",
      email: "sarah.crossuser@nexbank.com",
      password: "HashedPassword123",
      accountNumber: "NB7744112",
      balance: 50000.0,
      role: "customer"
    });
  }
  const token2 = makeToken(user2);

  let createdVirtualCardId = null;
  let testSubscriptionId = null;
  let testPaymentAccountId = null;
  const createdTransactionIds = [];

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Create and View a Virtual Card
    // -------------------------------------------------------------------------
    console.log("\n[TEST 1] Create and view a new virtual debit card...");
    const createCardRes = await request(
      "POST",
      "/api/cards",
      {
        accountNumber: user1.accountNumber,
        cardType: "Visa Infinite Virtual",
        nickname: "Online Shopping Virtual",
        network: "Visa",
        isVirtual: true
      },
      { Authorization: `Bearer ${token1}` }
    );

    assert.strictEqual(createCardRes.status, 201, "Should return 201 Created");
    assert(createCardRes.body.success, "Response success must be true");
    assert(createCardRes.body.data.cardNumber, "Must generate a simulated card number");
    assert.strictEqual(createCardRes.body.data.status, "Active", "Card status must be Active");
    createdVirtualCardId = createCardRes.body.data._id || createCardRes.body.data.id;

    // View all cards for user
    const getCardsRes = await request("GET", "/api/cards", null, {
      Authorization: `Bearer ${token1}`
    });
    assert.strictEqual(getCardsRes.status, 200, "Should retrieve cards with 200 OK");
    assert(Array.isArray(getCardsRes.body.cards), "Should return cards array");
    assert(getCardsRes.body.cards.length >= 1, "User should have at least 1 card");
    console.log(` [PASS] Virtual card created: ${createCardRes.body.data.nickname} (${createCardRes.body.data.cardNumber.slice(0, 4)} ••••)`);

    // -------------------------------------------------------------------------
    // TEST 2: Activate, Freeze, Unfreeze and Block a Card
    // -------------------------------------------------------------------------
    console.log("\n[TEST 2] Freeze, Unfreeze, and Block card lifecycle...");
    // Freeze
    const freezeRes = await request(
      "POST",
      `/api/cards/${createdVirtualCardId}/freeze`,
      {},
      { Authorization: `Bearer ${token1}` }
    );
    assert.strictEqual(freezeRes.status, 200, "Freeze should return 200");
    assert.strictEqual(freezeRes.body.data.status, "Frozen", "Status should be Frozen");
    assert.strictEqual(freezeRes.body.data.isFrozen, true, "isFrozen should be true");

    // Unfreeze
    const unfreezeRes = await request(
      "POST",
      `/api/cards/${createdVirtualCardId}/freeze`,
      {},
      { Authorization: `Bearer ${token1}` }
    );
    assert.strictEqual(unfreezeRes.status, 200, "Unfreeze should return 200");
    assert.strictEqual(unfreezeRes.body.data.status, "Active", "Status should return to Active");
    assert.strictEqual(unfreezeRes.body.data.isFrozen, false, "isFrozen should be false");
    console.log(" [PASS] Card freeze & unfreeze cycle verified.");

    // -------------------------------------------------------------------------
    // TEST 3: Update Card Transaction Limits & Channels
    // -------------------------------------------------------------------------
    console.log("\n[TEST 3] Update card limits and channel controls...");
    const updateControlsRes = await request(
      "PATCH",
      `/api/cards/${createdVirtualCardId}/controls`,
      {
        nickname: "Secure Travel Card",
        limits: {
          onlineLimit: 15000,
          atmLimit: 10000,
          posLimit: 25000,
          contactlessLimit: 2000,
          dailyLimit: 30000
        },
        channels: {
          onlineTransactionsEnabled: true,
          contactlessEnabled: false, // Disabled
          atmWithdrawalsEnabled: false // Disabled
        }
      },
      { Authorization: `Bearer ${token1}` }
    );

    assert.strictEqual(updateControlsRes.status, 200, "Controls update should return 200");
    assert.strictEqual(updateControlsRes.body.data.nickname, "Secure Travel Card");
    assert.strictEqual(updateControlsRes.body.data.limits.onlineLimit, 15000);
    assert.strictEqual(updateControlsRes.body.data.channels.contactlessEnabled, false);
    assert.strictEqual(updateControlsRes.body.data.channels.atmWithdrawalsEnabled, false);
    console.log(" [PASS] Card limits and channel controls updated successfully.");

    // -------------------------------------------------------------------------
    // TEST 4: Backend Enforces Limits & Disabled Channels
    // -------------------------------------------------------------------------
    console.log("\n[TEST 4] Backend enforcement of disabled channels and limits...");
    // 4A: Rejected due to disabled contactless channel
    const rejectedChannelRes = await request(
      "POST",
      `/api/cards/${createdVirtualCardId}/simulate-transaction`,
      {
        amount: 500,
        channel: "Contactless",
        merchant: "Cafe Coffee Day"
      },
      { Authorization: `Bearer ${token1}` }
    );
    assert.strictEqual(rejectedChannelRes.status, 403, "Disabled channel must return 403 Forbidden");
    assert(rejectedChannelRes.body.message.includes("Contactless"), "Message should mention contactless channel");

    // 4B: Rejected due to onlineLimit (configured 15000, attempting 20000)
    const rejectedLimitRes = await request(
      "POST",
      `/api/cards/${createdVirtualCardId}/simulate-transaction`,
      {
        amount: 20000,
        channel: "Online",
        merchant: "Apple Store Online"
      },
      { Authorization: `Bearer ${token1}` }
    );
    assert.strictEqual(rejectedLimitRes.status, 400, "Exceeding online limit must return 400 Bad Request");
    assert(rejectedLimitRes.body.message.includes("exceeds Online"), "Message should explain limit exceeded");

    // 4C: Authorized transaction within limits
    const approvedTxRes = await request(
      "POST",
      `/api/cards/${createdVirtualCardId}/simulate-transaction`,
      {
        amount: 2500,
        channel: "Online",
        merchant: "Amazon India",
        category: "Shopping"
      },
      { Authorization: `Bearer ${token1}` }
    );
    assert.strictEqual(approvedTxRes.status, 200, "Valid transaction must return 200 OK");
    assert(approvedTxRes.body.data.transaction, "Should create ledger transaction record");
    createdTransactionIds.push(approvedTxRes.body.data.transaction._id);
    console.log(" [PASS] Backend rejection of disabled channels & limit enforcement verified.");

    // -------------------------------------------------------------------------
    // TEST 5: Generate Financial Analytics using Real MongoDB Transactions
    // -------------------------------------------------------------------------
    console.log("\n[TEST 5] Generate financial analytics from live MongoDB ledger...");
    const analyticsRes = await request(
      "GET",
      "/api/analytics/financial-insights",
      null,
      { Authorization: `Bearer ${token1}` }
    );

    assert.strictEqual(analyticsRes.status, 200, "Analytics must return 200 OK");
    const analytics = analyticsRes.body.data;
    assert(typeof analytics.summary.totalExpense === "number", "Summary totalExpense must be numeric");
    assert(Array.isArray(analytics.categoryBreakdown), "Category breakdown must be an array");
    assert(Array.isArray(analytics.intelligenceAlerts), "Intelligence alerts must be an array");
    console.log(` [PASS] Live Analytics retrieved. Total expenses: ₹${analytics.summary.totalExpense}, Alerts: ${analytics.intelligenceAlerts.length}`);

    // -------------------------------------------------------------------------
    // TEST 6: Verify Analytics Update After Transaction Mutation
    // -------------------------------------------------------------------------
    console.log("\n[TEST 6] Verify analytics change dynamically after transaction update...");
    const initialExpense = analytics.summary.totalExpense;

    // Create a new direct expense transaction
    const directTxRes = await request(
      "POST",
      "/api/transactions",
      {
        title: "Fine Dining Weekend",
        category: "Food & Dining",
        type: "expense",
        amount: 3200,
        paymentMethod: "Debit Card"
      },
      { Authorization: `Bearer ${token1}` }
    );
    assert.strictEqual(directTxRes.status, 201, "Transaction created with 201");
    createdTransactionIds.push(directTxRes.body.data._id);

    const updatedAnalyticsRes = await request(
      "GET",
      "/api/analytics/financial-insights",
      null,
      { Authorization: `Bearer ${token1}` }
    );
    const newExpense = updatedAnalyticsRes.body.data.summary.totalExpense;
    assert.strictEqual(Math.round((newExpense - initialExpense) * 100) / 100, 3200, "Analytics totalExpense must reflect the new 3200 transaction");
    console.log(` [PASS] Dynamic analytics update confirmed: ₹${initialExpense} -> ₹${newExpense} (+₹3200)`);

    // -------------------------------------------------------------------------
    // TEST 7: Create and Manage Recurring Expense Records
    // -------------------------------------------------------------------------
    console.log("\n[TEST 7] Create and manage recurring subscription records...");
    const testPaymentAccount = await Account.create({
      user: user1._id,
      accountNumber: `NBTEST${Date.now()}`,
      accountType: "Savings Account",
      nickname: "Recurring payment regression test account",
      balance: 2000,
      openingBalance: 2000,
      accountStatus: "Active",
      isPrimary: false
    });
    testPaymentAccountId = testPaymentAccount._id;
    const nextWeek = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    const subRes = await request(
      "POST",
      "/api/recurring",
      {
        name: "Netflix 4K Ultra",
        amount: 649,
        frequency: "Monthly",
        category: "Entertainment",
        nextDueDate: nextWeek.toISOString(),
        paymentMethod: "Debit Card",
        accountId: testPaymentAccountId.toString()
      },
      { Authorization: `Bearer ${token1}` }
    );

    assert.strictEqual(subRes.status, 201, "Subscription creation must return 201");
    testSubscriptionId = subRes.body.data._id || subRes.body.data.id;
    assert.strictEqual(subRes.body.data.name, "Netflix 4K Ultra");
    assert.strictEqual(subRes.body.data.status, "Active");

    // List subscriptions
    const listSubRes = await request("GET", "/api/recurring", null, {
      Authorization: `Bearer ${token1}`
    });
    assert.strictEqual(listSubRes.status, 200, "List subscriptions must return 200");
    assert(listSubRes.body.data.activeCount >= 1, "Must have active subscription count");
    console.log(` [PASS] Recurring subscription created: ${subRes.body.data.name} (₹${subRes.body.data.amount}/${subRes.body.data.frequency})`);

    // -------------------------------------------------------------------------
    // TEST 8: Verify Due-Date Reminders & Simulated Payment Logging
    // -------------------------------------------------------------------------
    console.log("\n[TEST 8] Log recurring payment occurrence and advance due date...");
    const oldDueDate = new Date(subRes.body.data.nextDueDate);

    const logPayRes = await request(
      "POST",
      `/api/recurring/${testSubscriptionId}/log-payment`,
      { expectedNextDueDate: oldDueDate.toISOString() },
      { Authorization: `Bearer ${token1}` }
    );

    assert.strictEqual(logPayRes.status, 200, "Log payment must return 200");
    createdTransactionIds.push(logPayRes.body.transaction._id);
    const updatedSub = logPayRes.body.data;
    assert(updatedSub.history.length >= 1, "Must append payment to history");
    const advancedDueDate = new Date(updatedSub.nextDueDate);
    assert(advancedDueDate > oldDueDate, "Next due date must be advanced into the future");
    console.log(` [PASS] Recurring payment logged into history and next due date advanced to ${advancedDueDate.toISOString().slice(0, 10)}`);

    // -------------------------------------------------------------------------
    // TEST 9: Generate PDF and CSV Reports Matching Ledger
    // -------------------------------------------------------------------------
    console.log("\n[TEST 9] Generate official PDF and CSV financial reports...");
    // CSV Report
    const csvRes = await request(
      "GET",
      "/api/reports/financial/csv?period=monthly",
      null,
      { Authorization: `Bearer ${token1}` }
    );
    assert.strictEqual(csvRes.status, 200, "CSV export must return 200");
    assert(csvRes.headers["content-type"].includes("text/csv"), "Content-type must be text/csv");
    assert(csvRes.text.includes("NexBank Official Financial Report"), "CSV must include official title");
    assert(csvRes.text.includes("EXECUTIVE SUMMARY"), "CSV must include Executive Summary");

    // PDF Report
    const pdfRes = await request(
      "GET",
      "/api/reports/financial/pdf?period=monthly",
      null,
      { Authorization: `Bearer ${token1}` }
    );
    assert.strictEqual(pdfRes.status, 200, "PDF export must return 200");
    assert(pdfRes.headers["content-type"].includes("application/pdf"), "Content-type must be application/pdf");
    assert(pdfRes.buffer.length > 500, "PDF buffer must contain binary PDF content");
    assert(pdfRes.buffer.slice(0, 4).toString() === "%PDF", "Must have valid %PDF magic header");
    console.log(` [PASS] Reports successfully generated: CSV (${csvRes.text.length} chars) & PDF (${pdfRes.buffer.length} bytes)`);

    // -------------------------------------------------------------------------
    // TEST 10: Permanent Card Block & Security Incident Reporting
    // -------------------------------------------------------------------------
    console.log("\n[TEST 10] Permanent card block & security incident protocol...");
    const reportLostRes = await request(
      "POST",
      `/api/cards/${createdVirtualCardId}/report-security`,
      {
        type: "Lost",
        description: "Card lost during overseas travel"
      },
      { Authorization: `Bearer ${token1}` }
    );
    assert.strictEqual(reportLostRes.status, 200, "Report lost must return 200");
    assert.strictEqual(reportLostRes.body.data.status, "Blocked", "Lost card must be auto-blocked");
    assert.strictEqual(reportLostRes.body.data.security.isBlocked, true, "isBlocked flag must be true");

    // Attempt transaction on blocked card
    const blockedTxRes = await request(
      "POST",
      `/api/cards/${createdVirtualCardId}/simulate-transaction`,
      {
        amount: 50,
        channel: "Online",
        merchant: "Google Play"
      },
      { Authorization: `Bearer ${token1}` }
    );
    assert.strictEqual(blockedTxRes.status, 403, "Transaction on blocked card must return 403");
    console.log(" [PASS] Permanent block & immediate transaction rejection confirmed.");

    // -------------------------------------------------------------------------
    // TEST 11: Cross-User Isolation
    // -------------------------------------------------------------------------
    console.log("\n[TEST 11] Verify cross-user isolation for cards and recurring payments...");
    // User 2 attempts to fetch User 1's card
    const crossCardRes = await request(
      "GET",
      `/api/cards/${createdVirtualCardId}`,
      null,
      { Authorization: `Bearer ${token2}` }
    );
    assert.strictEqual(crossCardRes.status, 404, "Accessing another customer's card must return 404");

    // User 2 attempts to delete User 1's subscription
    const crossSubRes = await request(
      "DELETE",
      `/api/recurring/${testSubscriptionId}`,
      null,
      { Authorization: `Bearer ${token2}` }
    );
    assert.strictEqual(crossSubRes.status, 404, "Deleting another customer's subscription must return 404");
    console.log(" [PASS] Customer data isolation strictly maintained across cards and subscriptions.");

    console.log("\n=================================================");
    console.log(" ALL PHASE 5 BACKEND TESTS PASSED SUCCESSFULLY!  ");
    console.log("=================================================\n");
  } finally {
    // Cleanup created test records
    if (createdVirtualCardId) {
      await Card.findByIdAndDelete(createdVirtualCardId).catch(() => {});
    }
    if (testSubscriptionId) {
      await RecurringPayment.findByIdAndDelete(testSubscriptionId).catch(() => {});
    }
    if (createdTransactionIds.length) {
      const generatedTransactions = await Transaction.find({
        _id: { $in: createdTransactionIds }
      }).select("account reference");
      await Transaction.deleteMany({ _id: { $in: createdTransactionIds } });
      const paymentRevisionsByAccount = generatedTransactions
        .filter((transaction) => transaction.reference?.startsWith("SUBPAY-"))
        .reduce((counts, transaction) => {
          const accountId = String(transaction.account);
          counts.set(accountId, (counts.get(accountId) || 0) + 1);
          return counts;
        }, new Map());
      for (const [accountId, revisionCount] of paymentRevisionsByAccount) {
        await Account.updateOne(
          { _id: accountId, ledgerRevision: { $gte: revisionCount } },
          { $inc: { ledgerRevision: -revisionCount } }
        );
      }
    }
    if (user1) {
      await Notification.deleteMany({
        user: user1._id,
        title: "Recurring Payment Recorded: Netflix 4K Ultra",
        createdAt: { $gte: testStartedAt }
      });
    }
    if (testPaymentAccountId) {
      await Account.findByIdAndDelete(testPaymentAccountId).catch(() => {});
    }
    server.close();
    await disconnectDB();
  }
}

runTests().catch((err) => {
  console.error("\n [FAIL] Phase 5 test execution failed:\n", err);
  if (server) server.close();
  disconnectDB().finally(() => process.exit(1));
});
