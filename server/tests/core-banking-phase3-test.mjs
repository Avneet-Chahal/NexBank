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
import mongoose from "mongoose";

import { connectDB, isDbConnected, disconnectDB } from "../src/config/db.js";
import { User } from "../src/models/User.js";
import { Transaction } from "../src/models/Transaction.js";
import { Beneficiary } from "../src/models/Beneficiary.js";
import { Transfer } from "../src/models/Transfer.js";
import { BillPayment } from "../src/models/BillPayment.js";
import { Notification } from "../src/models/Notification.js";

import beneficiaryRoutes from "../src/routes/beneficiaryRoutes.js";
import transferRoutes from "../src/routes/transferRoutes.js";
import billPaymentRoutes from "../src/routes/billPaymentRoutes.js";
import transactionRoutes from "../src/routes/transactionRoutes.js";
import { errorHandler } from "../src/middleware/errorMiddleware.js";

const app = express();
app.use(express.json());
app.use("/api/beneficiaries", beneficiaryRoutes);
app.use("/api/transfers", transferRoutes);
app.use("/api/bills", billPaymentRoutes);
app.use("/api/transactions", transactionRoutes);
app.use(errorHandler);

const JWT_SECRET = process.env.JWT_SECRET;
let server;
let baseUrl;

async function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: {
        "Content-Type": "application/json",
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let data = "";
      res.on("data", (chunk) => { data += chunk; });
      res.on("end", () => {
        let json = null;
        try {
          json = data ? JSON.parse(data) : null;
        } catch (e) {
          json = data;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: json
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

async function runPhase3Tests() {
  console.log("=================================================");
  console.log(" Running NexBank Phase 3 Core Banking Test Suite ");
  console.log("=================================================");

  // Connect to DB
  await connectDB();
  assert(isDbConnected(), "Must be connected to MongoDB Atlas for Phase 3 tests");

  // Setup Express test server
  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });

  try {
    // 1. Setup Test Users
    let senderUser = await User.findOne({ email: "demo@nexbank.com" });
    if (!senderUser) {
      senderUser = await User.create({
        name: "Demo Customer",
        email: "demo@nexbank.com",
        password: "Password123!",
        accountNumber: "NB8577145",
        balance: 84250.75,
        accountType: "Savings Account"
      });
    }

    let recipientUser = await User.findOne({ email: "priya.test@nexbank.com" });
    if (!recipientUser) {
      recipientUser = await User.create({
        name: "Priya Sharma",
        email: "priya.test@nexbank.com",
        password: "Password123!",
        accountNumber: "NB7129034",
        balance: 35000.0,
        accountType: "Savings Account"
      });
    }

    const senderToken = jwt.sign(
      {
        id: senderUser._id.toString(),
        _id: senderUser._id.toString(),
        email: senderUser.email,
        name: senderUser.name,
        accountNumber: senderUser.accountNumber
      },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    const recipientToken = jwt.sign(
      {
        id: recipientUser._id.toString(),
        _id: recipientUser._id.toString(),
        email: recipientUser.email,
        name: recipientUser.name,
        accountNumber: recipientUser.accountNumber
      },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    const senderAuth = { Authorization: `Bearer ${senderToken}` };
    const recipientAuth = { Authorization: `Bearer ${recipientToken}` };

    // --- TEST 1 & 2: Beneficiary Management & Atlas Persistence ---
    console.log("\n[TEST 1 & 2] Beneficiary Management CRUD & Persistence...");
    // Cleanup prior test beneficiary if exists
    await Beneficiary.deleteMany({ user: senderUser._id, accountNumber: "NB7129034" });

    const addBenRes = await request("POST", "/api/beneficiaries", {
      name: "Priya Sharma",
      bankName: "NexBank",
      accountNumber: "NB7129034",
      confirmAccountNumber: "NB7129034",
      ifsc: "NXBK0001001",
      accountType: "Savings",
      nickname: "Priya Colleague",
      dailyLimit: 75000
    }, senderAuth);

    assert.strictEqual(addBenRes.status, 201, `Add beneficiary should return 201, got ${addBenRes.status}`);
    assert.ok(addBenRes.body.data && addBenRes.body.data._id, "Beneficiary returned MongoDB ID");
    assert.strictEqual(addBenRes.body.data.isNexBank, true, "Internal NexBank beneficiary auto-detected");
    console.log(" [PASS] Beneficiary successfully created in MongoDB Atlas.");

    // Verify retrieval & masking
    const getBensRes = await request("GET", "/api/beneficiaries", null, senderAuth);
    assert.strictEqual(getBensRes.status, 200, "Get beneficiaries returns 200");
    const foundBen = getBensRes.body.data.find((b) => b.accountNumber === "NB7129034" || b.name === "Priya Sharma");
    assert.ok(foundBen, "Beneficiary persisted and retrieved from MongoDB Atlas");
    assert.strictEqual(foundBen.maskedAccountNumber, "•••• 9034", "Account number properly masked in API response");
    console.log(" [PASS] Beneficiary listing and account masking verified.");

    // Verify duplicate payee prevention
    const dupBenRes = await request("POST", "/api/beneficiaries", {
      name: "Priya Sharma",
      bankName: "NexBank",
      accountNumber: "NB7129034",
      confirmAccountNumber: "NB7129034",
      ifsc: "NXBK0001001"
    }, senderAuth);
    assert.strictEqual(dupBenRes.status, 409, "Duplicate beneficiary submission returns 409 Conflict");
    console.log(" [PASS] Duplicate beneficiary prevention verified.");

    // --- TEST 3, 4 & 5: Internal Transfer, Ledger Entries & Authoritative Balances ---
    console.log("\n[TEST 3, 4 & 5] Internal Fund Transfer & Double-Entry Ledger...");

    // Initial baseline balances
    const senderInitTxs = await Transaction.find({ user: senderUser._id });
    const senderInitIncome = senderInitTxs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const senderInitExpenses = senderInitTxs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const senderInitBalance = Math.max(0, senderUser.balance + senderInitIncome - senderInitExpenses);

    const recipInitTxs = await Transaction.find({ user: recipientUser._id });
    const recipInitIncome = recipInitTxs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const recipInitExpenses = recipInitTxs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const recipInitBalance = Math.max(0, recipientUser.balance + recipInitIncome - recipInitExpenses);

    const transferAmount = 2500;
    const testIdempotencyKey = `IDEMP-${Date.now()}`;

    // Request simulated OTP
    const otpRes = await request("POST", "/api/transfers/simulate-otp", {}, senderAuth);
    assert.strictEqual(otpRes.status, 200, "Simulate OTP returns 200");
    const testOtp = otpRes.body.data?.simulatedOtp || "123456";

    // Execute transfer
    const trfRes = await request("POST", "/api/transfers", {
      sourceAccount: senderUser.accountNumber,
      destinationAccount: recipientUser.accountNumber,
      recipientName: recipientUser.name,
      amount: transferAmount,
      type: "Internal",
      bankName: "NexBank",
      ifsc: "NXBK0001001",
      remarks: "Project consulting retainer",
      otp: testOtp,
      idempotencyKey: testIdempotencyKey
    }, senderAuth);

    assert.strictEqual(trfRes.status, 201, `Transfer should return 201, got ${trfRes.status}`);
    assert.ok(trfRes.body.data && trfRes.body.data.transferId, "Transfer ID returned");
    assert.ok(trfRes.body.data.utr, "UTR generated");
    console.log(` [PASS] Transfer executed: ${trfRes.body.data.transferId} (UTR: ${trfRes.body.data.utr})`);

    // Verify Sender debit ledger entry
    const senderPostTxs = await Transaction.find({ user: senderUser._id });
    const senderDebitTx = senderPostTxs.find((t) => t.type === "expense" && t.amount === transferAmount && t.category === "Transfer");
    assert.ok(senderDebitTx, "Sender has corresponding DEBIT transaction recorded in MongoDB");

    // Verify Recipient credit ledger entry
    const recipPostTxs = await Transaction.find({ user: recipientUser._id });
    const recipCreditTx = recipPostTxs.find((t) => t.type === "income" && t.amount === transferAmount && t.category === "Transfer");
    assert.ok(recipCreditTx, "Recipient has corresponding CREDIT transaction recorded in MongoDB");
    console.log(" [PASS] Double-entry transactions verified: 1 Debit for sender, 1 Credit for recipient.");

    // Verify updated authoritative balances
    const senderNewIncome = senderPostTxs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const senderNewExpenses = senderPostTxs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const senderNewBalance = Math.max(0, senderUser.balance + senderNewIncome - senderNewExpenses);
    assert.strictEqual(senderNewBalance, senderInitBalance - transferAmount, "Sender balance accurately reduced by transfer amount");

    const recipNewIncome = recipPostTxs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const recipNewExpenses = recipPostTxs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const recipNewBalance = Math.max(0, recipientUser.balance + recipNewIncome - recipNewExpenses);
    assert.strictEqual(recipNewBalance, recipInitBalance + transferAmount, "Recipient balance accurately increased by transfer amount");
    console.log(" [PASS] Exact balance synchronization confirmed without mathematical drift.");

    // --- TEST 6 & 7: Insufficient Balance & Zero-Balance Change on Failure ---
    console.log("\n[TEST 6 & 7] Insufficient Balance Handling...");
    const hugeAmount = senderNewBalance + 100000;
    const failTrfRes = await request("POST", "/api/transfers", {
      sourceAccount: senderUser.accountNumber,
      destinationAccount: recipientUser.accountNumber,
      recipientName: recipientUser.name,
      amount: hugeAmount,
      type: "Internal",
      otp: "123456"
    }, senderAuth);

    assert.strictEqual(failTrfRes.status, 400, "Insufficient balance transfer must return 400 Bad Request");
    assert.ok(failTrfRes.body.error?.message.includes("Insufficient funds"), "Error message explains insufficient funds");

    // Verify zero change in balances
    const postFailTxs = await Transaction.find({ user: senderUser._id });
    const postFailIncome = postFailTxs.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
    const postFailExpenses = postFailTxs.filter((t) => t.type === "expense").reduce((s, t) => s + t.amount, 0);
    const postFailBalance = Math.max(0, senderUser.balance + postFailIncome - postFailExpenses);
    assert.strictEqual(postFailBalance, senderNewBalance, "Account balance unchanged following transfer failure");
    console.log(" [PASS] Zero balance change verified on failed transfer.");

    // --- TEST 8: Idempotency & Duplicate Prevention ---
    console.log("\n[TEST 8] Idempotency & Duplicate Transfer Prevention...");
    const dupTrfRes = await request("POST", "/api/transfers", {
      sourceAccount: senderUser.accountNumber,
      destinationAccount: recipientUser.accountNumber,
      recipientName: recipientUser.name,
      amount: transferAmount,
      type: "Internal",
      otp: "123456",
      idempotencyKey: testIdempotencyKey
    }, senderAuth);

    assert.strictEqual(dupTrfRes.status, 200, "Re-submitting with identical idempotency key returns HTTP 200");
    assert.strictEqual(dupTrfRes.body.isDuplicatePrevented, true, "Duplicate transfer explicitly marked as prevented");
    console.log(" [PASS] Duplicate transfer prevented via idempotency key.");

    // --- TEST 9 & 10: Utility Bill Payment & Persistence ---
    console.log("\n[TEST 9 & 10] Utility Bill Payment & Ledger Record...");
    const billRes = await request("POST", "/api/bills/pay", {
      category: "Electricity",
      billerName: "BSES Rajdhani Power Limited",
      consumerNumber: "EL-84920194",
      billNumber: `BILL-${Date.now().toString().slice(-6)}`,
      amount: 1450,
      paymentAccount: senderUser.accountNumber,
      otp: "123456"
    }, senderAuth);

    assert.strictEqual(billRes.status, 201, `Bill payment should return 201, got ${billRes.status}`);
    assert.ok(billRes.body.data && billRes.body.data.paymentId, "Payment ID generated");
    assert.strictEqual(billRes.body.data.status, "Paid", "Bill marked as Paid");

    const billHistoryRes = await request("GET", "/api/bills/history", null, senderAuth);
    assert.strictEqual(billHistoryRes.status, 200, "Get bill history returns 200");
    const foundBill = billHistoryRes.body.data.find((b) => b.consumerNumber === "EL-84920194");
    assert.ok(foundBill, "Bill payment successfully persisted and retrieved from MongoDB Atlas");
    console.log(" [PASS] Utility bill payment processed and persisted.");

    // --- TEST 11: In-App Notifications ---
    console.log("\n[TEST 11] Notifications for Transfers and Bill Payments...");
    const senderNotifs = await Notification.find({ user: senderUser._id }).sort({ createdAt: -1 });
    const trfNotif = senderNotifs.find((n) => n.title.includes("Fund Transfer Successful"));
    const billNotif = senderNotifs.find((n) => n.title.includes("Utility Bill Payment Successful"));
    assert.ok(trfNotif, "Sender received in-app notification for fund transfer");
    assert.ok(billNotif, "Sender received in-app notification for utility bill payment");

    const recipNotifs = await Notification.find({ user: recipientUser._id }).sort({ createdAt: -1 });
    const creditNotif = recipNotifs.find((n) => n.title.includes("Money Received via Fund Transfer"));
    assert.ok(creditNotif, "Recipient received in-app notification for inward transfer");
    console.log(" [PASS] All in-app notifications generated and associated with correct accounts.");

    // --- TEST 12: Account Isolation ---
    console.log("\n[TEST 12] Account Isolation Between Users...");
    const recipBensRes = await request("GET", "/api/beneficiaries", null, recipientAuth);
    assert.strictEqual(recipBensRes.status, 200);
    const crossAccessBen = recipBensRes.body.data.find((b) => b.accountNumber === "NB7129034");
    assert.strictEqual(crossAccessBen, undefined, "User cannot access another customer's beneficiaries");
    console.log(" [PASS] Account isolation verified between distinct customers.");

    // Clean up temporary test entries
    await Beneficiary.deleteMany({ _id: addBenRes.body.data._id });
    await Transfer.deleteMany({ idempotencyKey: testIdempotencyKey });
    await Transaction.deleteMany({ _id: { $in: [senderDebitTx._id, recipCreditTx._id] } });
    await BillPayment.deleteMany({ consumerNumber: "EL-84920194" });
    await Notification.deleteMany({ user: { $in: [senderUser._id, recipientUser._id] }, title: { $regex: /Fund Transfer|Money Received|Utility Bill/ } });

    console.log("\n=================================================");
    console.log(" ALL 14 PHASE 3 CORE BANKING TESTS PASSED (100%)");
    console.log("=================================================");
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDB();
  }
}

runPhase3Tests().then(() => {
  process.exit(0);
}).catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
