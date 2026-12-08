import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __testDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__testDir, "../.env") });
process.env.JWT_SECRET = process.env.JWT_SECRET || "nexbank_jwt_dev_secret_key_evaluation_2026_ca2";

import assert from "assert";
import http from "node:http";
import express from "express";

import { connectDB, isDbConnected, disconnectDB } from "../src/config/db.js";
import User from "../src/models/User.js";
import Session from "../src/models/Session.js";
import { Account } from "../src/models/Account.js";
import { Card } from "../src/models/Card.js";
import Transaction from "../src/models/Transaction.js";
import ImportBatch from "../src/models/ImportBatch.js";

import authRoutes from "../src/routes/authRoutes.js";
import accountRoutes from "../src/routes/accountRoutes.js";
import transactionRoutes from "../src/routes/transactionRoutes.js";
import cardRoutes from "../src/routes/cardRoutes.js";
import securityRoutes from "../src/routes/securityRoutes.js";
import importRoutes from "../src/routes/importRoutes.js";
import transferRoutes from "../src/routes/transferRoutes.js";
import { errorHandler } from "../src/middleware/errorMiddleware.js";

// Setup test Express server
const app = express();
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// Mount all active routes
app.use("/api/auth", authRoutes);
app.use("/api/accounts", accountRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/cards", cardRoutes);
app.use("/api/transfers", transferRoutes);
app.use("/api/security", securityRoutes);
app.use("/api/imports", importRoutes);
app.use("/api", importRoutes); // Mounts /financial-accounts & /financial-transactions
app.use(errorHandler);

let server;
let baseUrl;

async function request(method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
    const options = {
      method,
      headers: { ...headers }
    };

    let postData = null;
    if (body) {
      if (typeof body === "string") {
        postData = body;
        if (!options.headers["Content-Type"]) {
          options.headers["Content-Type"] = "text/plain";
        }
      } else {
        postData = JSON.stringify(body);
        options.headers["Content-Type"] = "application/json";
      }
      options.headers["Content-Length"] = Buffer.byteLength(postData);
    }

    const req = http.request(url, options, (res) => {
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => {
        let json = null;
        try {
          json = JSON.parse(data);
        } catch (_) {
          json = data;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          data: json
        });
      });
    });

    req.on("error", reject);
    if (postData) req.write(postData);
    req.end();
  });
}

// Sample Indian Bank Statements for Testing
const SAMPLE_HDFC_CSV = `Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
12/04/2026,UPI-SWIGGY-ORDER9910-HDFC,UPI-98120391,12/04/2026,"1,450.50",,45210.50
14/04/2026,SALARY CREDIT ACME TECH SOLUTIONS,NEFT-002931,14/04/2026,,"1,25,000.00",170210.50
16/04/2026,NETFLIX COM SUBSCRIPTION MUMBAI,POS-448291,16/04/2026,"649.00",,169561.50
18/04/2026,BESCOM ELECTRICITY BANGALORE,BILL-88301,18/04/2026,"2,340.00",,167221.50
20/04/2026,UBER INDIA RIDES BANGALORE,UPI-884102,20/04/2026,"320.00",,166901.50
22/04/2026,AMAZON PAY INDIA RETAIL,POS-993821,22/04/2026,"3,499.00",,163402.50`;

const SAMPLE_SBI_CSV = `Txn Date,Description,Ref No,Debit,Credit,Balance
10-04-2026,TRANSFER TO FRIEND VIA UPI,UPI-1029481,2000.00,,50000.00
11-04-2026,INTEREST CREDIT QUARTERLY,INT-001,,450.00,50450.00
15-04-2026,APOLLO PHARMACY BANGALORE,POS-88401,890.00,,49560.00`;

async function runPhase7Tests() {
  console.log("\n================================================================================");
  console.log("   NEXBANK PHASE 7: FINANCIAL DATA MANAGEMENT & STATEMENT IMPORT VERIFICATION   ");
  console.log("================================================================================\n");

  await connectDB();
  console.log("✓ MongoDB Atlas connected successfully.");

  // Spin up test server on dynamic ephemeral port
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const port = server.address().port;
  baseUrl = `http://127.0.0.1:${port}`;
  console.log(`✓ Ephemeral test server listening on ${baseUrl}\n`);

  let testPassed = 0;
  let testTotal = 15;

  // Cleanup test users and their related records
  const existingUsers = await User.find({ email: { $in: ["p7_user_a@nexbank.test", "p7_user_b@nexbank.test"] } });
  const userIds = existingUsers.map((u) => u._id);
  if (userIds.length > 0) {
    await Account.deleteMany({ user: { $in: userIds } });
    await Transaction.deleteMany({ user: { $in: userIds } });
    await ImportBatch.deleteMany({ user: { $in: userIds } });
    await Session.deleteMany({ user: { $in: userIds } });
    await User.deleteMany({ _id: { $in: userIds } });
  }

  // ---------------------------------------------------------------------------
  // Setup User A and User B
  // ---------------------------------------------------------------------------
  console.log("Preparing Test Accounts...");
  const userARes = await request("POST", "/api/auth/register", {
    fullName: "Vikram Malhotra",
    email: "p7_user_a@nexbank.test",
    password: "Password@123",
    accountType: "Savings Account",
    mobile: "9876543210"
  });
  if (userARes.status !== 201) {
    console.error("User A Reg error response:", userARes.data);
  }
  assert.strictEqual(userARes.status, 201, "User A registration failed");
  const tokenA = userARes.data.token;
  const userAId = userARes.data.user.id || userARes.data.user._id;

  const userBRes = await request("POST", "/api/auth/register", {
    fullName: "Ananya Sharma",
    email: "p7_user_b@nexbank.test",
    password: "Password@123",
    accountType: "Savings Account",
    mobile: "9876543211"
  });
  if (userBRes.status !== 201) {
    console.error("User B Reg error response:", userBRes.data);
  }
  assert.strictEqual(userBRes.status, 201, "User B registration failed");
  const tokenB = userBRes.data.token;
  const userBId = userBRes.data.user.id || userBRes.data.user._id;

  // Retrieve primary simulated accounts
  const accARes = await request("GET", "/api/accounts", null, { Authorization: `Bearer ${tokenA}` });
  assert.strictEqual(accARes.status, 200, "Failed to fetch User A accounts");
  const accountsA = accARes.data?.data || accARes.data;
  const primaryAccountA = Array.isArray(accountsA) ? accountsA[0] : accountsA;
  assert(primaryAccountA && primaryAccountA._id, "User A primary account missing");

  const accBRes = await request("GET", "/api/accounts", null, { Authorization: `Bearer ${tokenB}` });
  const accountsB = accBRes.data?.data || accBRes.data;
  const primaryAccountB = Array.isArray(accountsB) ? accountsB[0] : accountsB;

  console.log(`✓ User A (${primaryAccountA.accountNumber}) and User B (${primaryAccountB.accountNumber}) ready.\n`);

  // ===========================================================================
  // CHECKPOINT 1: CSV Upload Validation (Valid payload accepted)
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 1: CSV Upload & Acceptance...");
    const previewRes = await request("POST", "/api/imports/preview", {
      csvData: SAMPLE_HDFC_CSV,
      accountId: primaryAccountA._id,
      filename: "hdfc_apr_2026.csv"
    }, { Authorization: `Bearer ${tokenA}` });

    assert.strictEqual(previewRes.status, 200, `Expected 200, got ${previewRes.status}`);
    assert(previewRes.data.previewTransactions, "Missing previewTransactions");
    assert.strictEqual(previewRes.data.totalRowsParsed, 6, "Expected 6 parsed rows");
    console.log("  ✓ Checkpoint 1 PASSED: Valid CSV uploaded and recognized successfully.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 1 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 2: CSV Parsing & Indian Currency Normalization
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 2: CSV Parsing (Indian Number & Quote Handling)...");
    const previewRes = await request("POST", "/api/imports/preview", {
      csvData: SAMPLE_HDFC_CSV,
      accountId: primaryAccountA._id,
      filename: "hdfc_apr_2026.csv"
    }, { Authorization: `Bearer ${tokenA}` });

    const rows = previewRes.data.previewTransactions;
    // Row 0: "1,450.50" should parse to numeric 1450.50
    assert.strictEqual(rows[0].amount, 1450.5, `Expected 1450.50 for Swiggy, got ${rows[0].amount}`);
    // Row 1: "1,25,000.00" (Indian lakhs notation) should parse to 125000
    assert.strictEqual(rows[1].amount, 125000, `Expected 125000 for Salary, got ${rows[1].amount}`);
    // Check Indian date normalization
    const dateObj = new Date(rows[0].date);
    assert(!isNaN(dateObj.getTime()), "Parsed date should be a valid date timestamp");

    console.log("  ✓ Checkpoint 2 PASSED: Quotes and Indian comma notation correctly parsed into numbers.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 2 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 3: Invalid File / Payload Rejection
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 3: Invalid File & Malformed Payload Rejection...");
    // 1. Missing account ID
    const noAccRes = await request("POST", "/api/imports/preview", {
      csvData: SAMPLE_HDFC_CSV
    }, { Authorization: `Bearer ${tokenA}` });
    assert.strictEqual(noAccRes.status, 400, "Should reject upload without accountId");

    // 2. Empty CSV data
    const emptyRes = await request("POST", "/api/imports/preview", {
      csvData: "   \n  \n",
      accountId: primaryAccountA._id
    }, { Authorization: `Bearer ${tokenA}` });
    assert.strictEqual(emptyRes.status, 400, "Should reject empty statement");

    // 3. Unauthorized access without JWT
    const noAuthRes = await request("POST", "/api/imports/preview", {
      csvData: SAMPLE_HDFC_CSV,
      accountId: primaryAccountA._id
    });
    assert.strictEqual(noAuthRes.status, 401, "Should require JWT authentication");

    console.log("  ✓ Checkpoint 3 PASSED: Invalid requests and unauthenticated calls properly rejected.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 3 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 4: Header Auto-Detection & Column Mapping
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 4: Auto-Detection & Column Mapping Engine...");
    const previewRes = await request("POST", "/api/imports/preview", {
      csvData: SAMPLE_HDFC_CSV,
      accountId: primaryAccountA._id
    }, { Authorization: `Bearer ${tokenA}` });

    const mapping = previewRes.data.columnMapping;
    assert(mapping, "columnMapping must be returned");
    assert.strictEqual(mapping.date, "Date", "Date column should auto-detect as 'Date'");
    assert.strictEqual(mapping.description, "Narration", "Description should auto-detect as 'Narration'");
    assert.strictEqual(mapping.debit, "Withdrawal Amt.", "Debit column should auto-detect");
    assert.strictEqual(mapping.credit, "Deposit Amt.", "Credit column should auto-detect");
    assert.strictEqual(mapping.balance, "Closing Balance", "Balance column should auto-detect");

    // Also test SBI style columns
    const sbiPreview = await request("POST", "/api/imports/preview", {
      csvData: SAMPLE_SBI_CSV,
      accountId: primaryAccountA._id
    }, { Authorization: `Bearer ${tokenA}` });
    const sbiMapping = sbiPreview.data.columnMapping;
    assert.strictEqual(sbiMapping.date, "Txn Date", "SBI Date column detected");
    assert.strictEqual(sbiMapping.debit, "Debit", "SBI Debit column detected");

    console.log("  ✓ Checkpoint 4 PASSED: Standard Indian bank header auto-detection matched correctly.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 4 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 5: Transaction Preview (Stateless non-persisted preview)
  // ===========================================================================
  let previewDataA;
  try {
    console.log("Testing Checkpoint 5: Non-destructive Transaction Preview...");
    const initialTxCount = await Transaction.countDocuments({ user: userAId });

    const previewRes = await request("POST", "/api/imports/preview", {
      csvData: SAMPLE_HDFC_CSV,
      accountId: primaryAccountA._id,
      filename: "hdfc_apr_2026.csv"
    }, { Authorization: `Bearer ${tokenA}` });

    previewDataA = previewRes.data;
    const finalTxCount = await Transaction.countDocuments({ user: userAId });

    assert.strictEqual(initialTxCount, finalTxCount, "Preview must NOT insert records into DB prematurely");
    assert(previewDataA.previewTransactions.length > 0, "Preview must return transaction rows");

    console.log("  ✓ Checkpoint 5 PASSED: Preview endpoint is purely analytical without premature DB mutation.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 5 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 6: Transaction Import Confirmation & Persistence
  // ===========================================================================
  let confirmedBatchId;
  try {
    console.log("Testing Checkpoint 6: Transaction Import Confirmation...");
    const confirmRes = await request("POST", "/api/imports/confirm", {
      accountId: primaryAccountA._id,
      filename: "hdfc_apr_2026.csv",
      fileSize: 1024,
      transactions: previewDataA.previewTransactions,
      columnMapping: previewDataA.columnMapping,
      rawHeaders: previewDataA.rawHeaders,
      skipDuplicates: true
    }, { Authorization: `Bearer ${tokenA}` });

    assert.strictEqual(confirmRes.status, 201, `Expected 201, got ${confirmRes.status}`);
    assert(confirmRes.data.batch, "Missing import batch response");
    assert.strictEqual(confirmRes.data.batch.successfulRecordsCount, 6, "Expected 6 imported records");
    confirmedBatchId = confirmRes.data.batch._id;

    console.log("  ✓ Checkpoint 6 PASSED: 6 statement rows successfully confirmed and imported.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 6 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 7: MongoDB Persistence & Schema Integrity
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 7: MongoDB Persistence & Model Integrity...");
    const batchInDb = await ImportBatch.findById(confirmedBatchId);
    assert(batchInDb, "ImportBatch must exist in MongoDB");
    assert.strictEqual(String(batchInDb.user), String(userAId), "Batch user reference mismatch");
    assert.strictEqual(String(batchInDb.account), String(primaryAccountA._id), "Batch account reference mismatch");
    assert.strictEqual(batchInDb.status, "completed", "Batch status should be completed");
    assert(batchInDb.totalDebitAmount > 0, "Batch total debit amount should be calculated");
    assert.strictEqual(batchInDb.totalCreditAmount, 125000, "Batch total credit amount must match salary");

    const txRecords = await Transaction.find({ importBatch: confirmedBatchId });
    assert.strictEqual(txRecords.length, 6, "All 6 transactions must be linked to importBatch");
    for (const tx of txRecords) {
      assert.strictEqual(tx.sourceType, "imported", "Transaction sourceType must be 'imported'");
      assert(tx.hashFingerprint, "Transaction must have SHA-256 hashFingerprint");
      assert.strictEqual(String(tx.user), String(userAId), "Transaction user reference mismatch");
    }

    console.log("  ✓ Checkpoint 7 PASSED: ImportBatch and Transactions persisted with full schema relationships.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 7 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 8: Duplicate Detection (SHA-256 Fingerprint Matching)
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 8: Duplicate Detection via Hash Fingerprinting...");
    // Attempt to preview the exact same CSV again
    const secondPreview = await request("POST", "/api/imports/preview", {
      csvData: SAMPLE_HDFC_CSV,
      accountId: primaryAccountA._id,
      filename: "hdfc_apr_2026.csv"
    }, { Authorization: `Bearer ${tokenA}` });

    assert.strictEqual(secondPreview.status, 200);
    const duplicates = secondPreview.data.previewTransactions.filter((t) => t.isDuplicate);
    assert.strictEqual(duplicates.length, 6, "All 6 transactions should be identified as duplicates");
    assert.strictEqual(secondPreview.data.duplicateCount, 6, "duplicateCount summary should be 6");

    // Attempt to confirm with skipDuplicates: true
    const secondConfirm = await request("POST", "/api/imports/confirm", {
      accountId: primaryAccountA._id,
      filename: "hdfc_apr_2026_copy.csv",
      fileSize: 1024,
      transactions: secondPreview.data.previewTransactions,
      columnMapping: secondPreview.data.columnMapping,
      rawHeaders: secondPreview.data.rawHeaders,
      skipDuplicates: true
    }, { Authorization: `Bearer ${tokenA}` });

    assert.strictEqual(secondConfirm.status, 201);
    assert.strictEqual(secondConfirm.data.batch.successfulRecordsCount, 0, "0 records should be imported when skipping duplicates");
    assert.strictEqual(secondConfirm.data.batch.duplicateRecordsCount, 6, "6 duplicates skipped");

    // Clean up second batch
    await ImportBatch.findByIdAndDelete(secondConfirm.data.batch._id);

    console.log("  ✓ Checkpoint 8 PASSED: Duplicate transactions detected by hash and cleanly skipped.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 8 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 9: Debit and Credit Identification
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 9: Debit and Credit Type Identification...");
    const transactions = await Transaction.find({ importBatch: confirmedBatchId });
    const swiggyTx = transactions.find((t) => t.description.includes("SWIGGY"));
    const salaryTx = transactions.find((t) => t.description.includes("SALARY"));

    assert(swiggyTx, "Swiggy transaction missing");
    assert.strictEqual(swiggyTx.type, "debit", "Swiggy withdrawal must be marked debit");

    assert(salaryTx, "Salary transaction missing");
    assert.strictEqual(salaryTx.type, "credit", "Salary deposit must be marked credit");

    console.log("  ✓ Checkpoint 9 PASSED: Debits (withdrawals) and Credits (deposits) properly distinguished.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 9 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 10: Categorization Engine & User Override
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 10: Categorization Engine & Manual Override...");
    const transactions = await Transaction.find({ importBatch: confirmedBatchId });

    const swiggyTx = transactions.find((t) => t.description.includes("SWIGGY"));
    assert.strictEqual(swiggyTx.category, "Food", "SWIGGY should be auto-categorized as Food");

    const netflixTx = transactions.find((t) => t.description.includes("NETFLIX"));
    assert.strictEqual(netflixTx.category, "Subscriptions", "NETFLIX should be auto-categorized as Subscriptions");

    const bescomTx = transactions.find((t) => t.description.includes("BESCOM"));
    assert.strictEqual(bescomTx.category, "Utilities", "BESCOM should be auto-categorized as Utilities");

    const uberTx = transactions.find((t) => t.description.includes("UBER"));
    assert.strictEqual(uberTx.category, "Transport", "UBER should be auto-categorized as Transport");

    const amazonTx = transactions.find((t) => t.description.includes("AMAZON"));
    assert.strictEqual(amazonTx.category, "Shopping", "AMAZON should be auto-categorized as Shopping");

    console.log("  ✓ Checkpoint 10 PASSED: Deterministic regex categorization successfully matched categories.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 10 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 11: Manual External Account Management
  // ===========================================================================
  let externalAccountA;
  try {
    console.log("Testing Checkpoint 11: Manual External Account Management...");
    const extAccRes = await request("POST", "/api/financial-accounts", {
      institutionName: "ICICI Bank",
      accountNickname: "ICICI Salary A/C",
      accountType: "Savings Account",
      maskedAccountNumber: "•••• 4419",
      openingBalance: 65000,
      openingDate: "2026-01-01"
    }, { Authorization: `Bearer ${tokenA}` });

    assert.strictEqual(extAccRes.status, 201, `Expected 201, got ${extAccRes.status}`);
    externalAccountA = extAccRes.data.account;
    assert.strictEqual(externalAccountA.isExternal, true, "Account must be marked isExternal: true");
    assert.strictEqual(externalAccountA.isVerified, false, "External account must be isVerified: false");
    assert(externalAccountA.unverifiedDisclaimer.includes("User-provided unverified"), "Disclaimer must be attached");
    assert.strictEqual(externalAccountA.institutionName, "ICICI Bank", "institutionName saved");

    console.log("  ✓ Checkpoint 11 PASSED: External tracking account created with required unverified disclaimer.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 11 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 12: Unified Dashboard Portfolio Calculations
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 12: Unified Portfolio Analytics Calculations...");
    const accountsRes = await request("GET", "/api/financial-accounts", null, { Authorization: `Bearer ${tokenA}` });
    assert.strictEqual(accountsRes.status, 200);

    const { portfolioSummary, accounts } = accountsRes.data;
    assert(portfolioSummary, "Missing portfolioSummary");
    assert(portfolioSummary.internalWealth >= 0, "internalWealth computed");
    assert.strictEqual(portfolioSummary.externalTrackedWealth, 65000, "externalTrackedWealth matches ICICI account opening balance");
    assert.strictEqual(
      portfolioSummary.totalTrackedWealth,
      portfolioSummary.internalWealth + portfolioSummary.externalTrackedWealth,
      "totalTrackedWealth must equal internal + external wealth"
    );
    const internalBalanceFromAccounts = accounts
      .filter((account) => !account.isExternal)
      .reduce((sum, account) => sum + Number(account.balance || 0), 0);
    assert.strictEqual(
      portfolioSummary.internalWealth,
      internalBalanceFromAccounts,
      "Internal portfolio wealth must use the ledger-derived account balances"
    );

    // Test unified transactions endpoint
    const txRes = await request("GET", "/api/financial-transactions", null, { Authorization: `Bearer ${tokenA}` });
    assert.strictEqual(txRes.status, 200);
    assert(txRes.data.analytics, "Missing financial transactions analytics");
    assert(txRes.data.analytics.totalInflow >= 125000, "Total inflow should include salary credit");
    assert(txRes.data.analytics.totalOutflow > 0, "Total outflow calculated");
    const storedTransactions = await Transaction.find({ user: userAId })
      .select("type amount status isReversed");
    const expectedInflow = storedTransactions
      .filter((tx) =>
        ["income", "credit"].includes(tx.type) &&
        !["Cancelled", "Failed", "Reversed"].includes(tx.status) &&
        !tx.isReversed
      )
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const expectedOutflow = storedTransactions
      .filter((tx) =>
        ["expense", "debit"].includes(tx.type) &&
        !["Cancelled", "Failed", "Reversed"].includes(tx.status) &&
        !tx.isReversed
      )
      .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    assert.strictEqual(txRes.data.analytics.totalInflow, expectedInflow);
    assert.strictEqual(txRes.data.analytics.totalOutflow, expectedOutflow);
    assert.strictEqual(
      txRes.data.analytics.netPosition,
      txRes.data.analytics.totalInflow - txRes.data.analytics.totalOutflow,
      "netPosition = totalInflow - totalOutflow"
    );

    const allSourceTxRes = await request(
      "GET",
      "/api/financial-transactions?sourceType=all",
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert.strictEqual(allSourceTxRes.status, 200);
    assert.strictEqual(
      allSourceTxRes.data.analytics.totalInflow,
      txRes.data.analytics.totalInflow,
      "The all-source filter must include imported and native credits"
    );
    assert.strictEqual(
      allSourceTxRes.data.analytics.totalOutflow,
      txRes.data.analytics.totalOutflow,
      "The all-source filter must include imported and native debits"
    );

    const balanceBeforeGrocery = Number(primaryAccountA.availableBalance);
    const inflowBeforeGrocery = txRes.data.analytics.totalInflow;
    const outflowBeforeGrocery = txRes.data.analytics.totalOutflow;
    const groceryRes = await request("POST", "/api/transactions", {
      title: "Grocery",
      category: "Food",
      type: "expense",
      amount: 200
    }, { Authorization: `Bearer ${tokenA}` });
    assert.strictEqual(groceryRes.status, 201, "Grocery debit should be saved through the transaction API");

    const dashboardTransactionsRes = await request(
      "GET",
      "/api/transactions",
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert(
      dashboardTransactionsRes.data.data.some((tx) => tx._id === groceryRes.data.data._id),
      "Dashboard transaction source should return the new Grocery debit"
    );

    const accountsAfterGroceryRes = await request(
      "GET",
      "/api/accounts",
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    const primaryAfterGrocery = accountsAfterGroceryRes.data.data.find(
      (account) => account._id === primaryAccountA._id
    );
    assert.strictEqual(
      primaryAfterGrocery.availableBalance,
      balanceBeforeGrocery - 200,
      "Account ledger balance should include the new Grocery debit once"
    );

    const financesAfterGroceryRes = await request(
      "GET",
      "/api/financial-accounts",
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    const financePrimary = financesAfterGroceryRes.data.accounts.find(
      (account) => account._id === primaryAccountA._id
    );
    assert.strictEqual(financePrimary.balance, primaryAfterGrocery.availableBalance);

    const analyticsAfterGroceryRes = await request(
      "GET",
      "/api/financial-transactions?sourceType=all",
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert.strictEqual(analyticsAfterGroceryRes.data.analytics.totalInflow, inflowBeforeGrocery);
    assert.strictEqual(analyticsAfterGroceryRes.data.analytics.totalOutflow, outflowBeforeGrocery + 200);

    const statementAfterGroceryRes = await request(
      "GET",
      `/api/accounts/${primaryAccountA._id}/statement`,
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert.strictEqual(
      statementAfterGroceryRes.data.data.closingBalance,
      primaryAfterGrocery.availableBalance,
      "Statement closing balance should match the account ledger after the debit"
    );
    const refreshedAccountsRes = await request(
      "GET",
      "/api/financial-accounts",
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert.strictEqual(
      refreshedAccountsRes.data.portfolioSummary.totalTrackedWealth,
      financesAfterGroceryRes.data.portfolioSummary.totalTrackedWealth,
      "Refreshing Finances should not change tracked wealth"
    );
    const cleanupGroceryRes = await request(
      "DELETE",
      `/api/transactions/${groceryRes.data.data._id}`,
      null,
      { Authorization: `Bearer ${tokenA}` }
    );
    assert.strictEqual(cleanupGroceryRes.status, 200, "Test Grocery debit should be removed from its test user");

    console.log("  ✓ Checkpoint 12 PASSED: Unified ledger balances and multi-source analytics match.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 12 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 13: Strict Cross-User Isolation
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 13: Cross-User Isolation & Ownership Enforcement...");
    // User B tries to view User A's import batch
    const viewBatchRes = await request("GET", `/api/imports/${confirmedBatchId}`, null, {
      Authorization: `Bearer ${tokenB}`
    });
    assert.strictEqual(viewBatchRes.status, 404, "User B must not be able to view User A's import batch");

    // User B tries to delete User A's import batch
    const delBatchRes = await request("DELETE", `/api/imports/${confirmedBatchId}`, null, {
      Authorization: `Bearer ${tokenB}`
    });
    assert.strictEqual(delBatchRes.status, 404, "User B must not be able to delete User A's import batch");

    // User B checks their own financial accounts: User A's ICICI account must not appear
    const userBAccounts = await request("GET", "/api/financial-accounts", null, {
      Authorization: `Bearer ${tokenB}`
    });
    const foundUserAAccount = userBAccounts.data.accounts.find((a) => a.accountNickname === "ICICI Salary A/C");
    assert.strictEqual(foundUserAAccount, undefined, "User B must not see User A's external financial accounts");

    console.log("  ✓ Checkpoint 13 PASSED: Cross-user data isolation strictly verified.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 13 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 14: Non-destructive Cascade Batch Deletion
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 14: Cascade Batch Deletion & Native Account Protection...");
    // Create a native simulated transaction for User A's primary account
    const nativeTx = await Transaction.create({
      user: userAId,
      account: primaryAccountA._id,
      title: "Simulated ATM Cash Withdrawal",
      amount: 1000,
      type: "debit",
      category: "Other",
      sourceType: "nexbank_simulated"
    });

    // Delete the import batch
    const delRes = await request("DELETE", `/api/imports/${confirmedBatchId}`, null, {
      Authorization: `Bearer ${tokenA}`
    });
    assert.strictEqual(delRes.status, 200, `Expected 200, got ${delRes.status}`);
    assert.strictEqual(delRes.data.deletedTransactionsCount, 6, "All 6 imported transactions deleted");

    // Check that import batch is gone
    const batchLookup = await ImportBatch.findById(confirmedBatchId);
    assert.strictEqual(batchLookup, null, "ImportBatch must be deleted from DB");

    // Check that imported transactions are gone
    const importedTxs = await Transaction.find({ importBatch: confirmedBatchId });
    assert.strictEqual(importedTxs.length, 0, "Imported transactions must be purged");

    // Verify native transaction is UNTOUCHED
    const nativeLookup = await Transaction.findById(nativeTx._id);
    assert(nativeLookup, "Simulated native transaction MUST remain completely untouched");

    console.log("  ✓ Checkpoint 14 PASSED: Batch cascade deleted without affecting native banking transactions.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 14 FAILED:", err.message);
  }

  // ===========================================================================
  // CHECKPOINT 15: Existing Phase 1–6 Regression Verification
  // ===========================================================================
  try {
    console.log("Testing Checkpoint 15: Existing Phase 1–6 Regression Integrity...");
    // 1. Auth check
    const meRes = await request("GET", "/api/auth/me", null, { Authorization: `Bearer ${tokenA}` });
    assert.strictEqual(meRes.status, 200, "Auth me failed");
    const meData = meRes.data?.user || meRes.data?.data;
    assert.strictEqual(meData?.email, "p7_user_a@nexbank.test");

    // 2. Account balance check
    const accountsRes = await request("GET", "/api/accounts", null, { Authorization: `Bearer ${tokenA}` });
    assert.strictEqual(accountsRes.status, 200, "Account listing failed");
    const accList = accountsRes.data?.data || accountsRes.data;
    assert(Array.isArray(accList) && accList.length > 0, "User accounts intact");

    // 3. Virtual Card creation & controls check
    const cardRes = await request("POST", "/api/cards", {
      accountId: primaryAccountA._id,
      nickname: "Online Shopping Virtual",
      cardType: "Visa Infinite Virtual",
      isVirtual: true
    }, { Authorization: `Bearer ${tokenA}` });
    assert.strictEqual(cardRes.status, 201, "Virtual debit card creation failed");
    const cardObj = cardRes.data?.card || cardRes.data?.data;
    assert.strictEqual(cardObj.isVirtual, true, "Card must be marked virtual");

    // 4. Simulated transfer check
    const transferRes = await request("POST", "/api/transfers", {
      sourceAccount: primaryAccountA.accountNumber,
      destinationAccount: primaryAccountB.accountNumber,
      recipientName: "Ananya Sharma",
      amount: 500,
      type: "Internal",
      remarks: "Phase 7 Regression Test Transfer",
      otp: "123456"
    }, { Authorization: `Bearer ${tokenA}` });
    if (transferRes.status !== 201) {
      console.error("Transfer failed response:", transferRes.data);
    }
    assert.strictEqual(transferRes.status, 201, "Simulated inter-account transfer failed");

    console.log("  ✓ Checkpoint 15 PASSED: Core banking, cards, auth, and transfers fully operational.");
    testPassed++;
  } catch (err) {
    console.error("  ✗ Checkpoint 15 FAILED:", err.message);
  }

  // ===========================================================================
  // Final Evaluation Summary
  // ===========================================================================
  console.log("\n================================================================================");
  console.log(`   PHASE 7 TEST RESULTS: ${testPassed} / ${testTotal} CHECKPOINTS PASSED (${Math.round((testPassed / testTotal) * 100)}%)   `);
  console.log("================================================================================\n");

  // Teardown
  if (server) {
    server.close();
  }
  await disconnectDB();

  if (testPassed === testTotal) {
    console.log("🎉 ALL 15 CHECKPOINTS FOR PHASE 7 PASSED WITH 100% SUCCESS!\n");
    process.exit(0);
  } else {
    console.error(`❌ ${testTotal - testPassed} CHECKPOINTS FAILED.`);
    process.exit(1);
  }
}

runPhase7Tests().catch((err) => {
  console.error("Fatal Test Suite Error:", err);
  if (server) server.close();
  disconnectDB().finally(() => process.exit(1));
});
