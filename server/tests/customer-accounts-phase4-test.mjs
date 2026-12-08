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
import { AccountApplication } from "../src/models/AccountApplication.js";
import { AccountClosureRequest } from "../src/models/AccountClosureRequest.js";
import { Transaction } from "../src/models/Transaction.js";
import { Transfer } from "../src/models/Transfer.js";

import accountRoutes from "../src/routes/accountRoutes.js";
import transferRoutes from "../src/routes/transferRoutes.js";
import transactionRoutes from "../src/routes/transactionRoutes.js";
import { errorHandler } from "../src/middleware/errorMiddleware.js";

const app = express();
app.use(express.json());
app.use("/api/accounts", accountRoutes);
app.use("/api/transfers", transferRoutes);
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
      const chunks = [];
      res.on("data", (chunk) => { chunks.push(chunk); });
      res.on("end", () => {
        const buffer = Buffer.concat(chunks);
        const contentType = res.headers["content-type"] || "";
        let json = null;
        if (contentType.includes("application/json")) {
          try {
            json = JSON.parse(buffer.toString("utf8"));
          } catch (e) {
            json = buffer.toString("utf8");
          }
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: json,
          rawBuffer: buffer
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

async function runPhase4Tests() {
  console.log("=================================================");
  console.log(" Running NexBank Phase 4 Account Management Tests");
  console.log("=================================================");

  await connectDB();
  assert(isDbConnected(), "Must be connected to MongoDB Atlas for Phase 4 tests");

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });

  try {
    // 1. Setup Test Customers
    let customerUser = await User.findOne({ email: "demo@nexbank.com" });
    if (!customerUser) {
      customerUser = await User.create({
        name: "Demo Customer",
        email: "demo@nexbank.com",
        password: "Password123!",
        accountNumber: "NB8577145",
        balance: 84250.75,
        accountType: "Savings Account"
      });
    }

    let otherCustomer = await User.findOne({ email: "rohit.test@nexbank.com" });
    if (!otherCustomer) {
      otherCustomer = await User.create({
        name: "Rohit Malhotra",
        email: "rohit.test@nexbank.com",
        password: "Password123!",
        accountNumber: "NB3910294",
        balance: 42000.0,
        accountType: "Current Account"
      });
    }

    const customerToken = jwt.sign(
      {
        id: customerUser._id.toString(),
        _id: customerUser._id.toString(),
        email: customerUser.email,
        name: customerUser.name,
        accountNumber: customerUser.accountNumber
      },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    const otherToken = jwt.sign(
      {
        id: otherCustomer._id.toString(),
        _id: otherCustomer._id.toString(),
        email: otherCustomer.email,
        name: otherCustomer.name,
        accountNumber: otherCustomer.accountNumber
      },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    const authHeaders = { Authorization: `Bearer ${customerToken}` };
    const otherAuthHeaders = { Authorization: `Bearer ${otherToken}` };

    // --- TEST 1: View All Accounts ---
    console.log("\n[TEST 1] View all customer accounts (GET /api/accounts)...");
    const getAccountsRes = await request("GET", "/api/accounts", null, authHeaders);
    assert.strictEqual(getAccountsRes.status, 200, "Get accounts returns 200 OK");
    assert.ok(Array.isArray(getAccountsRes.body.data), "Data is an array of accounts");
    assert.ok(getAccountsRes.body.data.length >= 1, "At least 1 account found (primary)");
    const primaryAcc = getAccountsRes.body.data.find((a) => a.isPrimary);
    assert.ok(primaryAcc, "Primary account exists and has isPrimary=true flag");
    assert.ok(primaryAcc.maskedAccountNumber.startsWith("••••"), "Account number is masked");
    console.log(` [PASS] Customer accounts retrieved. Primary Account: ${primaryAcc.maskedAccountNumber} (${primaryAcc.accountType})`);

    // --- TEST 2: Account Details (Masked & Unmasked) ---
    console.log("\n[TEST 2] Account Details with Show/Hide toggle authorization...");
    const accDetailMasked = await request("GET", `/api/accounts/${primaryAcc._id}`, null, authHeaders);
    assert.strictEqual(accDetailMasked.status, 200, "Account details returns 200");
    assert.strictEqual(accDetailMasked.body.data.accountHolder, customerUser.name);
    assert.ok(accDetailMasked.body.data.accountNumber.startsWith("••••"), "Default view is masked");

    const accDetailUnmasked = await request("GET", `/api/accounts/${primaryAcc._id}?unmask=true`, null, authHeaders);
    assert.strictEqual(accDetailUnmasked.status, 200);
    assert.strictEqual(accDetailUnmasked.body.data.accountNumber, customerUser.accountNumber, "Unmasked returns full account number");
    console.log(" [PASS] Account details and show/hide unmasking verified.");

    // --- TEST 3: Update Account Preferences ---
    console.log("\n[TEST 3] Update account nickname & preferences...");
    const prefRes = await request("PATCH", `/api/accounts/${primaryAcc._id}/preferences`, {
      nickname: "Daily Expenses Hub",
      statementFrequency: "Quarterly",
      emailAlerts: true
    }, authHeaders);
    assert.strictEqual(prefRes.status, 200, "Preferences update returns 200");
    assert.strictEqual(prefRes.body.data.nickname, "Daily Expenses Hub", "Nickname persisted");
    console.log(" [PASS] Account nickname and alert preferences updated.");

    // --- TEST 4: Configurable Limits & Backend Transfer Validation ---
    console.log("\n[TEST 4] Account Limits Configuration & Transfer Enforcement...");
    const limitUpdateRes = await request("PATCH", `/api/accounts/${primaryAcc._id}/limits`, {
      perTransactionLimit: 5000,
      dailyTransferLimit: 25000,
      dailyTransactionCount: 5
    }, authHeaders);
    assert.strictEqual(limitUpdateRes.status, 200, "Limits update returns 200");
    assert.strictEqual(limitUpdateRes.body.data.perTransactionLimit, 5000);

    // Attempt transfer of ₹8,000 (exceeds ₹5,000 per-transaction limit)
    const exceedLimitRes = await request("POST", "/api/transfers", {
      sourceAccount: customerUser.accountNumber,
      destinationAccount: otherCustomer.accountNumber,
      recipientName: otherCustomer.name,
      amount: 8000,
      type: "Internal",
      otp: "123456"
    }, authHeaders);

    assert.strictEqual(exceedLimitRes.status, 400, "Exceeding per-transaction limit returns 400 Bad Request");
    assert.ok(exceedLimitRes.body.error?.message.includes("per-transaction limit"), "Error describes limit violation");
    console.log(" [PASS] Backend limit validation successfully prevented transfer exceeding per-transaction limit.");

    // Reset limit back to normal
    await request("PATCH", `/api/accounts/${primaryAcc._id}/limits`, {
      perTransactionLimit: 50000,
      dailyTransferLimit: 100000
    }, authHeaders);

    // --- TEST 5: Account Opening Application Workflow ---
    console.log("\n[TEST 5] Customer Account Opening Application...");
    const appRes = await request("POST", "/api/accounts/applications", {
      accountType: "Current Account",
      initialDeposit: 5000,
      sourceOfFunds: "Business",
      occupation: "Tech Consultant & Architect",
      annualIncomeRange: "₹15L - ₹25L",
      purpose: "Business Consulting Operations"
    }, authHeaders);

    assert.strictEqual(appRes.status, 201, "Application submission returns 201 Created");
    assert.ok(appRes.body.data && appRes.body.data.applicationId, "Application ID returned");
    assert.strictEqual(appRes.body.data.status, "Pending", "Initial status is Pending");
    const testAppId = appRes.body.data.applicationId;
    console.log(` [PASS] Application created: ${testAppId} (Status: Pending)`);

    // Verify application retrieval
    const myAppsRes = await request("GET", "/api/accounts/applications", null, authHeaders);
    assert.strictEqual(myAppsRes.status, 200);
    const foundApp = myAppsRes.body.data.find((a) => a.applicationId === testAppId);
    assert.ok(foundApp, "Application persists in MongoDB and retrieved by owner");

    // --- TEST 6: Administrative Review & Account Creation ---
    console.log("\n[TEST 6] Admin Application Approval & Second Account Creation...");
    const reviewRes = await request("PATCH", `/api/accounts/applications/${testAppId}/review`, {
      status: "Approved",
      adminRemarks: "KYC credentials verified under educational simulation."
    }, authHeaders);

    assert.strictEqual(reviewRes.status, 200, "Review update returns 200");
    assert.strictEqual(reviewRes.body.data.application.status, "Approved");
    assert.ok(reviewRes.body.data.createdAccount, "New Account document generated on approval");
    const secondAccount = reviewRes.body.data.createdAccount;
    assert.strictEqual(secondAccount.accountType, "Current Account");
    assert.strictEqual(secondAccount.balance, 5000, "Initial deposit credited to new account");
    console.log(` [PASS] Second Account officially opened: ${secondAccount.accountNumber} with balance ₹${secondAccount.balance}`);

    // --- TEST 7: Multiple Accounts Dashboard Verification ---
    console.log("\n[TEST 7] Multiple Accounts per Customer Verification...");
    const multiAccRes = await request("GET", "/api/accounts", null, authHeaders);
    assert.strictEqual(multiAccRes.status, 200);
    assert.strictEqual(multiAccRes.body.data.length, 2, "Customer now has exactly 2 distinct accounts");
    console.log(" [PASS] Customer dashboard reflects multiple distinct accounts.");

    // --- TEST 8: Change Primary Account ---
    console.log("\n[TEST 8] Change Primary Account Designation...");
    const setPrimaryRes = await request("PATCH", `/api/accounts/${secondAccount._id}/preferences`, {
      isPrimary: true
    }, authHeaders);
    assert.strictEqual(setPrimaryRes.status, 200);
    assert.strictEqual(setPrimaryRes.body.data.isPrimary, true);

    const recheckAccounts = await request("GET", "/api/accounts", null, authHeaders);
    const oldPrimary = recheckAccounts.body.data.find((a) => a._id === primaryAcc._id);
    const newPrimary = recheckAccounts.body.data.find((a) => a._id === secondAccount._id);
    assert.strictEqual(newPrimary.isPrimary, true, "New account is primary");
    assert.strictEqual(oldPrimary.isPrimary, false, "Former primary account atomic unset verified");
    console.log(" [PASS] Primary account designation atomically updated.");

    // --- TEST 9: Account Ownership Isolation ---
    console.log("\n[TEST 9] Account Isolation Between Customers...");
    const crossAccessRes = await request("GET", `/api/accounts/${primaryAcc._id}`, null, otherAuthHeaders);
    assert.strictEqual(crossAccessRes.status, 404, "Cross-customer account access blocked with 404");
    console.log(" [PASS] Customer account isolation verified.");

    // --- TEST 10: Account-Specific Statement JSON ---
    console.log("\n[TEST 10] Account-Specific Statement Ledger Calculations...");
    const stmtRes = await request("GET", `/api/accounts/${primaryAcc._id}/statement`, null, authHeaders);
    assert.strictEqual(stmtRes.status, 200);
    assert.ok(typeof stmtRes.body.data.openingBalance === "number", "Opening balance computed");
    assert.ok(typeof stmtRes.body.data.closingBalance === "number", "Closing balance computed");
    assert.ok(Array.isArray(stmtRes.body.data.transactions), "Transactions array returned");
    console.log(` [PASS] Statement verified: Opening ₹${stmtRes.body.data.openingBalance}, Closing ₹${stmtRes.body.data.closingBalance}`);

    // --- TEST 11: PDF Statement Streaming ---
    console.log("\n[TEST 11] PDF Statement Generation & Streaming (PDFKit)...");
    const pdfRes = await request("GET", `/api/accounts/${primaryAcc._id}/statement/pdf`, null, authHeaders);
    assert.strictEqual(pdfRes.status, 200, "PDF stream returns HTTP 200");
    assert.ok(pdfRes.headers["content-type"].includes("application/pdf"), "Header is application/pdf");
    assert.ok(pdfRes.headers["content-disposition"].includes("attachment"), "Header has attachment disposition");
    assert.ok(pdfRes.rawBuffer.length > 500, "PDF buffer contains generated binary data");
    // Verify PDF header magic bytes %PDF
    assert.strictEqual(pdfRes.rawBuffer.slice(0, 4).toString(), "%PDF", "Valid PDF binary format signature (%PDF)");
    console.log(` [PASS] PDF Statement successfully generated and streamed (${pdfRes.rawBuffer.length} bytes).`);

    // --- TEST 12: Account Closure Request & Approval ---
    console.log("\n[TEST 12] Account Closure Request & Non-Destructive Ledger Preservation...");
    const closureSubmitRes = await request("POST", `/api/accounts/${secondAccount._id}/closure-request`, {
      reason: "Consolidating business holdings into primary checking account.",
      transferRemainingBalanceTo: customerUser.accountNumber
    }, authHeaders);

    assert.strictEqual(closureSubmitRes.status, 201, "Closure request submitted (201 Created)");
    const testReqId = closureSubmitRes.body.data.requestId;
    assert.ok(testReqId, "Closure Request ID generated");

    // Admin reviews and approves closure
    const closureReviewRes = await request("PATCH", `/api/accounts/closure-requests/${testReqId}/review`, {
      status: "Approved",
      adminRemarks: "Account balance verified and closure approved under simulation."
    }, authHeaders);
    assert.strictEqual(closureReviewRes.status, 200);

    const checkClosedAcc = await Account.findById(secondAccount._id);
    assert.strictEqual(checkClosedAcc.accountStatus, "Closed", "Account marked as Closed");
    assert.ok(checkClosedAcc.closedAt, "Closure timestamp recorded");

    // Verify transactions for closed account were NOT deleted
    const preservedTxs = await Transaction.find({ accountNumber: secondAccount.accountNumber });
    assert.ok(preservedTxs.length >= 1, "Historical transactions preserved after account closure");
    console.log(" [PASS] Account closure workflow completed with historical transactions safely preserved.");

    // Cleanup temporary test records
    await Account.deleteMany({ _id: secondAccount._id });
    await Account.updateOne({ _id: primaryAcc._id }, { $set: { isPrimary: true } });
    await AccountApplication.deleteMany({ applicationId: testAppId });
    await AccountClosureRequest.deleteMany({ requestId: testReqId });
    await Transaction.deleteMany({ accountNumber: secondAccount.accountNumber });

    console.log("\n=================================================");
    console.log(" ALL 12 PHASE 4 ACCOUNT MANAGEMENT TESTS PASSED!");
    console.log("=================================================");
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDB();
  }
}

runPhase4Tests().then(() => {
  process.exit(0);
}).catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
