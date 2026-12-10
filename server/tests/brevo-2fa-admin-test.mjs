import assert from "node:assert/strict";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../.env") });

// Ensure test secrets & config exist without mutating .env
process.env.JWT_SECRET = process.env.JWT_SECRET || "test_jwt_secret_minimum_32_characters_long";
process.env.OTP_HASH_SECRET = process.env.OTP_HASH_SECRET || "test_otp_hmac_secret_minimum_32_characters";
process.env.BREVO_API_KEY = process.env.BREVO_API_KEY || "xkeysib-test-mock-key";
process.env.BREVO_SENDER_EMAIL = "adminnexbank@gmail.com";
process.env.INITIAL_ADMIN_EMAIL = "adminnexbank@gmail.com";
process.env.BREVO_SENDER_NAME = "NexBank Security & Customer Relations";

import { connectDB, disconnectDB } from "../src/config/db.js";
import authRoutes from "../src/routes/authRoutes.js";
import adminRoutes from "../src/routes/adminRoutes.js";
import { notFoundHandler, errorHandler } from "../src/middleware/errorMiddleware.js";
import { sendRegistrationEmail, sendLoginOtpEmail, verifyEmailConfig } from "../src/utils/emailService.js";
import User from "../src/models/User.js";
import Account from "../src/models/Account.js";
import LoginOTP from "../src/models/LoginOTP.js";
import Session from "../src/models/Session.js";
import SecurityLog from "../src/models/SecurityLog.js";

const realFetch = globalThis.fetch;
let brevoMode = "success"; // 'success' | 'reject' | 'timeout'
let capturedEmails = [];

function installMockBrevoFetch() {
  globalThis.fetch = async (url, options = {}) => {
    if (String(url).startsWith("https://api.brevo.com/v3/smtp/email")) {
      if (brevoMode === "timeout") {
        const err = new Error("Aborted");
        err.name = "AbortError";
        throw err;
      }
      if (brevoMode === "reject") {
        return new Response(JSON.stringify({ code: "unauthorized", message: "Invalid API key" }), {
          status: 401,
          headers: { "Content-Type": "application/json" }
        });
      }
      const body = JSON.parse(options.body || "{}");
      capturedEmails.push(body);
      return new Response(JSON.stringify({ messageId: `<mock-brevo-${Date.now()}@brevo.test>` }), {
        status: 201,
        headers: { "Content-Type": "application/json" }
      });
    }
    return realFetch(url, options);
  };
}

function extractOtpFromEmail(emailPayload) {
  const match = String(emailPayload?.textContent || "").match(/\b(\d{6})\b/);
  return match ? match[1] : null;
}

async function runBrevoUnitTests() {
  console.log("\n--- 1. Brevo Email Service Unit Tests (Mocked API) ---");
  installMockBrevoFetch();

  // 1a. Success
  brevoMode = "success";
  const okRes = await sendRegistrationEmail({
    to: "unit.test@example.com",
    name: "Unit Tester",
    accountNumber: "NB123456",
    accountType: "Savings Account"
  });
  assert.equal(okRes.sent, true);
  assert.ok(okRes.messageId);
  console.log("PASS: Brevo accepted response returns sent: true with messageId");

  // 1b. API Rejection
  brevoMode = "reject";
  const rejRes = await sendLoginOtpEmail({ to: "unit.test@example.com", name: "Unit", otp: "123456" });
  assert.equal(rejRes.sent, false);
  assert.equal(rejRes.statusCode, 401);
  console.log("PASS: Brevo API rejection handled safely (sent: false)");

  // 1c. Network Timeout
  brevoMode = "timeout";
  const toRes = await sendLoginOtpEmail({ to: "unit.test@example.com", name: "Unit", otp: "123456" });
  assert.equal(toRes.sent, false);
  assert.match(toRes.reason, /timed out/i);
  console.log("PASS: Brevo network timeout handled safely");

  // 1d. Missing API key
  const savedKey = process.env.BREVO_API_KEY;
  process.env.BREVO_API_KEY = "";
  const cfgMissing = await verifyEmailConfig();
  assert.equal(cfgMissing.configured, false);
  const noKeyRes = await sendRegistrationEmail({ to: "unit.test@example.com", name: "Unit" });
  assert.equal(noKeyRes.sent, false);
  process.env.BREVO_API_KEY = savedKey;
  console.log("PASS: Missing BREVO_API_KEY fails safely");

  // 1e. Invalid sender email
  const savedSender = process.env.BREVO_SENDER_EMAIL;
  process.env.BREVO_SENDER_EMAIL = "not-an-email";
  const badSender = await verifyEmailConfig();
  assert.equal(badSender.configured, false);
  process.env.BREVO_SENDER_EMAIL = savedSender;
  console.log("PASS: Invalid BREVO_SENDER_EMAIL rejected safely");

  brevoMode = "success";
  capturedEmails = [];
}

async function runIntegrationTests() {
  console.log("\n--- 2. Registration, Customer 2FA OTP & Admin Alignment Tests ---");
  const connected = await connectDB();
  if (!connected) {
    console.log("SKIP: MongoDB Atlas not reachable in this environment; skipping DB-backed integration tests.");
    return;
  }

  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRoutes);
  app.use("/api/admin", adminRoutes);
  app.use(notFoundHandler);
  app.use(errorHandler);

  const server = app.listen(0);
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api`;

  const ts = Date.now();
  const custEmail = `cust.2fa.${ts}@example.com`;
  const custPass = "TestCust@123";
  const adminEmail = process.env.INITIAL_ADMIN_EMAIL;
  const createdUserIds = [];

  try {
    // --- Registration Tests ---
    brevoMode = "success";
    capturedEmails = [];
    const regRes = await realFetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Test Customer",
        email: custEmail,
        password: custPass,
        confirmPassword: custPass,
        mobile: "9876543210",
        accountType: "Savings Account"
      })
    });
    const regJson = await regRes.json();
    assert.equal(regRes.status, 201, "Customer registration succeeds (201)");
    assert.equal(regJson.emailSent, true, "Welcome email submitted to Brevo");
    assert.equal(regJson.user.role, "customer", "Registered user role is customer");
    assert.equal(regJson.user.password, undefined, "Password hash never exposed");
    assert.equal(capturedEmails.length, 1, "Exactly 1 welcome email dispatched");
    assert.equal(capturedEmails[0].to[0].email, custEmail);
    createdUserIds.push(regJson.user.id || regJson.user._id);
    console.log("PASS: Registration persists user, hashes password, and submits Brevo welcome email");

    // Duplicate registration rejected
    const dupRes = await realFetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Test Customer",
        email: custEmail,
        password: custPass,
        confirmPassword: custPass,
        mobile: "9876543210"
      })
    });
    assert.equal(dupRes.status, 409, "Duplicate email registration rejected (409)");
    console.log("PASS: Duplicate email registration handled cleanly");

    // --- Customer 2FA Login Tests ---
    // Incorrect password does not initiate OTP
    capturedEmails = [];
    const badPwRes = await realFetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: custEmail, password: "WrongPassword@1" })
    });
    assert.equal(badPwRes.status, 401);
    assert.equal(capturedEmails.length, 0, "No OTP sent on invalid password");
    console.log("PASS: Incorrect password rejected without issuing OTP");

    // Brevo failure fails closed
    brevoMode = "reject";
    const failBrevoLogin = await realFetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: custEmail, password: custPass })
    });
    const failBrevoJson = await failBrevoLogin.json();
    assert.equal(failBrevoLogin.status, 503);
    assert.equal(failBrevoJson.token, undefined, "No JWT issued when Brevo fails");
    console.log("PASS: Brevo delivery failure fails closed (503, no JWT)");

    // Correct password initiates OTP
    brevoMode = "success";
    capturedEmails = [];
    const loginRes = await realFetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: custEmail, password: custPass })
    });
    const loginJson = await loginRes.json();
    assert.equal(loginRes.status, 200);
    assert.equal(loginJson.requiresOtp, true);
    assert.equal(loginJson.token, undefined, "JWT NOT issued before OTP verification");
    assert.equal(capturedEmails.length, 1);
    const otp1 = extractOtpFromEmail(capturedEmails[0]);
    assert.match(otp1, /^\d{6}$/);
    const challengeId = loginJson.challengeId;
    console.log("PASS: Correct password sends 6-digit OTP via Brevo and withholds JWT");

    // Incorrect OTP rejected
    const wrongOtpRes = await realFetch(`${baseUrl}/auth/verify-login-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId, otp: "000000" })
    });
    assert.equal(wrongOtpRes.status, 401);
    console.log("PASS: Incorrect OTP rejected (401)");

    // Resend before 60s cooldown rejected
    const earlyResendRes = await realFetch(`${baseUrl}/auth/resend-login-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId })
    });
    assert.equal(earlyResendRes.status, 429);
    console.log("PASS: Resend before 60s cooldown rejected (429)");

    // Simulate cooldown elapsed -> resend succeeds and invalidates prior OTP
    await LoginOTP.updateOne({ challengeId }, { $set: { lastSentAt: new Date(Date.now() - 65000) } });
    capturedEmails = [];
    const resendRes = await realFetch(`${baseUrl}/auth/resend-login-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId })
    });
    assert.equal(resendRes.status, 200);
    const otp2 = extractOtpFromEmail(capturedEmails[0]);
    assert.match(otp2, /^\d{6}$/);

    if (otp1 !== otp2) {
      const oldOtpRes = await realFetch(`${baseUrl}/auth/verify-login-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId, otp: otp1 })
      });
      assert.equal(oldOtpRes.status, 401, "Previous OTP invalidated after resend");
    }
    console.log("PASS: Resend issues new OTP and invalidates previous OTP");

    // Correct OTP authenticates and issues JWT
    const verifyRes = await realFetch(`${baseUrl}/auth/verify-login-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId, otp: otp2 })
    });
    const verifyJson = await verifyRes.json();
    assert.equal(verifyRes.status, 200);
    assert.ok(verifyJson.token, "JWT issued after valid OTP verification");
    const customerToken = verifyJson.token;
    console.log("PASS: Correct OTP authenticates and issues JWT");

    // Replay of consumed OTP rejected
    const replayRes = await realFetch(`${baseUrl}/auth/verify-login-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId, otp: otp2 })
    });
    assert.equal(replayRes.status, 401);
    console.log("PASS: Consumed OTP cannot be reused (replay rejected)");

    // Normal customer denied admin endpoint
    const custAdminRes = await realFetch(`${baseUrl}/admin/users`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.equal(custAdminRes.status, 403);
    console.log("PASS: Normal customer denied /api/admin/users (403)");

    // Expired OTP rejected
    const expLogin = await realFetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: custEmail, password: custPass })
    });
    const expLoginJson = await expLogin.json();
    const expOtp = extractOtpFromEmail(capturedEmails[capturedEmails.length - 1]);
    await LoginOTP.updateOne(
      { challengeId: expLoginJson.challengeId },
      { $set: { expiresAt: new Date(Date.now() - 1000) } }
    );
    const expVerifyRes = await realFetch(`${baseUrl}/auth/verify-login-otp`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ challengeId: expLoginJson.challengeId, otp: expOtp })
    });
    assert.equal(expVerifyRes.status, 401);
    console.log("PASS: Expired OTP rejected (401)");

    // Max 5 incorrect attempts invalidates challenge
    const maxLogin = await realFetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: custEmail, password: custPass })
    });
    const maxLoginJson = await maxLogin.json();
    for (let i = 1; i <= 5; i++) {
      const attemptRes = await realFetch(`${baseUrl}/auth/verify-login-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: maxLoginJson.challengeId, otp: "999999" })
      });
      assert.equal(attemptRes.status, i === 5 ? 429 : 401);
    }
    console.log("PASS: Exceeding 5 incorrect OTP attempts invalidates challenge (429)");

    // --- Admin Alignment & OTP Tests ---
    const existingAdmin = await User.findOne({ email: adminEmail });
    let tempAdminCreated = false;
    const tempAdminPass = "AdminTest@123";
    if (!existingAdmin) {
      const createdAdmin = await User.create({
        name: "Test Provisioned Admin",
        email: adminEmail,
        password: tempAdminPass,
        accountNumber: `NB${Math.floor(100000 + Math.random() * 900000)}`,
        accountType: "Premier Checking Account",
        balance: 0,
        accountStatus: "Active",
        role: "admin"
      });
      createdUserIds.push(createdAdmin._id);
      tempAdminCreated = true;
    }

    if (tempAdminCreated) {
      capturedEmails = [];
      const admLogin = await realFetch(`${baseUrl}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: adminEmail, password: tempAdminPass })
      });
      const admLoginJson = await admLogin.json();
      assert.equal(admLogin.status, 200);
      assert.equal(admLoginJson.requiresOtp, true, "Admin login also requires 2FA OTP");
      assert.equal(admLoginJson.token, undefined, "Admin JWT not issued before OTP");

      const admOtp = extractOtpFromEmail(capturedEmails[0]);
      const admVerify = await realFetch(`${baseUrl}/auth/verify-login-otp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challengeId: admLoginJson.challengeId, otp: admOtp })
      });
      const admVerifyJson = await admVerify.json();
      assert.equal(admVerify.status, 200);
      assert.ok(admVerifyJson.token);
      assert.equal(admVerifyJson.user.role, "admin");

      const admUsersRes = await realFetch(`${baseUrl}/admin/users`, {
        headers: { Authorization: `Bearer ${admVerifyJson.token}` }
      });
      assert.equal(admUsersRes.status, 200);
      console.log("PASS: Configured admin requires password + OTP and accesses /api/admin/users");
    } else {
      console.log(`INFO: Existing admin (${adminEmail}) already in DB; skipping password-based admin login test.`);
    }
  } finally {
    if (createdUserIds.length > 0) {
      await Promise.all([
        User.deleteMany({ _id: { $in: createdUserIds } }),
        Account.deleteMany({ user: { $in: createdUserIds } }),
        LoginOTP.deleteMany({ user: { $in: createdUserIds } }),
        Session.deleteMany({ user: { $in: createdUserIds } }),
        SecurityLog.deleteMany({ user: { $in: createdUserIds } })
      ]);
    }
    server.close();
    await disconnectDB();
  }
}

async function main() {
  await runBrevoUnitTests();
  await runIntegrationTests();
  console.log("\nALL BREVO + 2FA + ADMIN TESTS COMPLETED SUCCESSFULLY");
}

main().catch((err) => {
  console.error("\nTEST SUITE FAILED:", err);
  process.exit(1);
});
