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
import SecurityLog from "../src/models/SecurityLog.js";
import PasswordReset from "../src/models/PasswordReset.js";
import { Card } from "../src/models/Card.js";
import { Account } from "../src/models/Account.js";

import authRoutes from "../src/routes/authRoutes.js";
import securityRoutes, { adminSecurityRouter } from "../src/routes/securityRoutes.js";
import cardRoutes from "../src/routes/cardRoutes.js";
import accountRoutes from "../src/routes/accountRoutes.js";
import transactionRoutes from "../src/routes/transactionRoutes.js";
import analyticsRoutes from "../src/routes/analyticsRoutes.js";
import recurringRoutes from "../src/routes/recurringRoutes.js";
import { errorHandler } from "../src/middleware/errorMiddleware.js";

const app = express();
app.use(express.json());

// Security Headers
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-XSS-Protection", "1; mode=block");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Mount Routes
app.use("/api/auth", authRoutes);
app.use("/api/security", securityRoutes);
app.use("/api/admin/security", adminSecurityRouter);
app.use("/api/cards", cardRoutes);
app.use("/api/accounts", accountRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/analytics", analyticsRoutes);
app.use("/api/recurring", recurringRoutes);
app.use(errorHandler);

let server;
let baseUrl;

async function request(method, reqPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(reqPath, baseUrl);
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
        } catch (_) {}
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

async function runTests() {
  console.log("=======================================================================");
  console.log(" NEXBANK PHASE 6: ADVANCED SECURITY & AUTHENTICATION TEST SUITE");
  console.log("=======================================================================\n");

  await connectDB();
  assert(isDbConnected(), "Database must be successfully connected to MongoDB Atlas");

  await new Promise((resolve) => {
    server = app.listen(0, () => {
      const port = server.address().port;
      baseUrl = `http://localhost:${port}`;
      resolve();
    });
  });

  const testEmailA = `phase6.userA.${Date.now()}@nexbank.com`;
  const testEmailB = `phase6.userB.${Date.now()}@nexbank.com`;
  const testEmailAdmin = `phase6.admin.${Date.now()}@nexbank.com`;
  const initialPassword = "InitialSecure@Pass1";

  // Clean setup
  await User.deleteMany({ email: { $in: [testEmailA, testEmailB, testEmailAdmin] } });

  // 1. Create User A (Customer)
  const userA = new User({
    name: "Alex Customer",
    email: testEmailA,
    password: initialPassword,
    role: "customer",
    accountNumber: `NB${Math.floor(100000 + Math.random() * 900000)}`,
    balance: 50000
  });
  await userA.save();

  // Primary account for User A
  const accountA = await Account.create({
    user: userA._id,
    accountNumber: userA.accountNumber,
    accountType: "Premier Checking Account",
    balance: 50000,
    isPrimary: true,
    accountStatus: "Active"
  });

  // 2. Create User B (Customer for cross-access tests)
  const userB = new User({
    name: "Blake Customer",
    email: testEmailB,
    password: initialPassword,
    role: "customer",
    accountNumber: `NB${Math.floor(100000 + Math.random() * 900000)}`,
    balance: 30000
  });
  await userB.save();

  // 3. Create Admin User
  const userAdmin = new User({
    name: "Chief Security Officer",
    email: testEmailAdmin,
    password: initialPassword,
    role: "admin",
    accountNumber: `NB${Math.floor(100000 + Math.random() * 900000)}`,
    balance: 100000
  });
  await userAdmin.save();

  let tokenA = null;
  let sessionAId = null;
  let tokenB = null;
  let adminToken = null;
  let createdCardId = null;

  try {
    // -------------------------------------------------------------------------
    // TEST 1: Successful Login & Session Creation
    // -------------------------------------------------------------------------
    console.log("[TEST 1] Successful login and initial session creation...");
    const loginRes = await request("POST", "/api/auth/login", {
      email: testEmailA,
      password: initialPassword
    });

    assert.strictEqual(loginRes.status, 200, "Successful login must return 200 OK");
    assert(loginRes.body.token, "JWT token must be returned");
    assert(loginRes.body.sessionId, "Session ID must be returned");
    tokenA = loginRes.body.token;
    sessionAId = loginRes.body.sessionId;

    // Verify session persisted in MongoDB
    const sessionDoc = await Session.findOne({ sessionIdentifier: sessionAId });
    assert(sessionDoc, "Session document must be stored in MongoDB Atlas");
    assert.strictEqual(sessionDoc.status, "active", "Session status must be active");

    // Verify security log
    const loginLog = await SecurityLog.findOne({ user: userA._id, eventType: "LOGIN_SUCCESS" });
    assert(loginLog, "LOGIN_SUCCESS security log must be persisted");
    console.log(" [PASS] Successful login, session creation and audit log verified.");

    // -------------------------------------------------------------------------
    // TEST 2: Failed Login with Generic Error (No User Enumeration)
    // -------------------------------------------------------------------------
    console.log("\n[TEST 2] Failed login with generic error message...");
    const failRes = await request("POST", "/api/auth/login", {
      email: testEmailA,
      password: "WrongPassword999!"
    });

    assert.strictEqual(failRes.status, 401, "Failed login must return 401 Unauthorized");
    assert(
      failRes.body.error?.message?.includes("Invalid email address or password"),
      "Must return generic message without revealing whether email or password was wrong"
    );

    const userDocCheck = await User.findById(userA._id);
    assert.strictEqual(userDocCheck.failedLoginAttempts, 1, "Failed attempts counter incremented to 1");
    console.log(" [PASS] Generic failure response and attempt counter verified.");

    // -------------------------------------------------------------------------
    // TEST 3: Five Consecutive Failures Trigger Temporary 15m Lock
    // -------------------------------------------------------------------------
    console.log("\n[TEST 3] Five consecutive login failures trigger temporary account lock...");
    for (let i = 2; i <= 4; i++) {
      await request("POST", "/api/auth/login", {
        email: testEmailA,
        password: `WrongPassAttempt${i}!`
      });
    }

    // 5th failed attempt triggers lock
    const lockRes = await request("POST", "/api/auth/login", {
      email: testEmailA,
      password: "WrongPassAttempt5!"
    });

    assert.strictEqual(lockRes.status, 401, "5th failure returns 401 with lock notice");
    assert(
      lockRes.body.error?.message?.includes("temporarily locked for 15 minutes"),
      "Message must notify of 15-minute temporary lock"
    );

    const lockedUser = await User.findById(userA._id);
    assert.strictEqual(lockedUser.failedLoginAttempts, 5, "Failed attempts must equal 5");
    assert(lockedUser.isLocked(), "User model isLocked() must return true");
    assert(lockedUser.lockUntil > new Date(), "lockUntil must be set in the future");

    const lockAudit = await SecurityLog.findOne({ user: userA._id, eventType: "ACCOUNT_LOCKED" });
    assert(lockAudit, "ACCOUNT_LOCKED security log must be persisted");
    console.log(" [PASS] Account lock triggered at 5 attempts, duration: 15 minutes.");

    // -------------------------------------------------------------------------
    // TEST 4: Login is Rejected During Lock Period
    // -------------------------------------------------------------------------
    console.log("\n[TEST 4] Login is rejected during active lock period even with correct credentials...");
    const duringLockRes = await request("POST", "/api/auth/login", {
      email: testEmailA,
      password: initialPassword
    });

    assert(
      duringLockRes.status === 423 || duringLockRes.status === 401,
      "During lock, login must be rejected (423 Locked or 401)"
    );
    assert(
      duringLockRes.body.error?.message?.includes("temporarily locked"),
      "Error must inform user of account lock"
    );
    assert(!duringLockRes.body.token, "No token must be issued during lock period");
    console.log(" [PASS] Authentication rejected during lock period.");

    // -------------------------------------------------------------------------
    // TEST 5: Login Works After Lock Expiry
    // -------------------------------------------------------------------------
    console.log("\n[TEST 5] Login succeeds after lock duration expires...");
    // Fast-forward lockUntil into the past
    lockedUser.lockUntil = new Date(Date.now() - 5000);
    await lockedUser.save();

    const postExpiryRes = await request("POST", "/api/auth/login", {
      email: testEmailA,
      password: initialPassword
    });

    assert.strictEqual(postExpiryRes.status, 200, "Login must succeed once lock has expired");
    assert(postExpiryRes.body.token, "Token issued after lock expiry");
    tokenA = postExpiryRes.body.token;
    sessionAId = postExpiryRes.body.sessionId;

    const refreshedUser = await User.findById(userA._id);
    assert.strictEqual(refreshedUser.failedLoginAttempts, 0, "Failed attempts counter reset to 0 on success");
    assert.strictEqual(refreshedUser.lockUntil, null, "lockUntil cleared on success");
    console.log(" [PASS] Login restored after lock expiry; failed attempts counter reset.");

    // -------------------------------------------------------------------------
    // TEST 6: Change Password with Correct Current Password
    // -------------------------------------------------------------------------
    console.log("\n[TEST 6] Change password with current password verification...");
    const updatedPass = "BrandNewPass@2026!";
    const changePassRes = await request(
      "PATCH",
      "/api/auth/change-password",
      {
        currentPassword: initialPassword,
        newPassword: updatedPass,
        confirmPassword: updatedPass
      },
      { Authorization: `Bearer ${tokenA}` }
    );

    assert.strictEqual(changePassRes.status, 200, "Change password returns 200 OK");
    assert(changePassRes.body.message.includes("successfully"), "Success message returned");

    const passChangeDoc = await User.findById(userA._id);
    assert(passChangeDoc.lastPasswordChange, "lastPasswordChange date must be set");

    const passChangeAudit = await SecurityLog.findOne({ user: userA._id, eventType: "PASSWORD_CHANGED" });
    assert(passChangeAudit, "PASSWORD_CHANGED security log must be persisted");
    console.log(" [PASS] Password successfully changed with verification.");

    // Log back in with new password to obtain valid session for User A
    const freshLogin = await request("POST", "/api/auth/login", {
      email: testEmailA,
      password: updatedPass
    });
    assert.strictEqual(freshLogin.status, 200);
    tokenA = freshLogin.body.token;
    sessionAId = freshLogin.body.sessionId;

    // -------------------------------------------------------------------------
    // TEST 7: Reject Incorrect Current Password
    // -------------------------------------------------------------------------
    console.log("\n[TEST 7] Reject password change with incorrect current password...");
    const wrongCurrentRes = await request(
      "PATCH",
      "/api/auth/change-password",
      {
        currentPassword: "CompletelyWrongCurrentPass!",
        newPassword: "AnotherNewPass@2026!",
        confirmPassword: "AnotherNewPass@2026!"
      },
      { Authorization: `Bearer ${tokenA}` }
    );

    assert.strictEqual(wrongCurrentRes.status, 401, "Must return 401 for incorrect current password");
    assert(
      wrongCurrentRes.body.error?.message?.includes("Current password verification failed"),
      "Must state current password verification failed"
    );
    console.log(" [PASS] Incorrect current password strictly rejected.");

    // -------------------------------------------------------------------------
    // TEST 8: Reject Weak Passwords & Password Reuse
    // -------------------------------------------------------------------------
    console.log("\n[TEST 8] Reject weak passwords and identical password reuse...");
    // 8A: Too short (<8 chars)
    const shortRes = await request(
      "PATCH",
      "/api/auth/change-password",
      { currentPassword: updatedPass, newPassword: "Sh1!", confirmPassword: "Sh1!" },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert.strictEqual(shortRes.status, 400);

    // 8B: Missing uppercase
    const noUpperRes = await request(
      "PATCH",
      "/api/auth/change-password",
      { currentPassword: updatedPass, newPassword: "nouppercase@123", confirmPassword: "nouppercase@123" },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert.strictEqual(noUpperRes.status, 400);

    // 8C: Missing special character
    const noSpecialRes = await request(
      "PATCH",
      "/api/auth/change-password",
      { currentPassword: updatedPass, newPassword: "NoSpecialChar123", confirmPassword: "NoSpecialChar123" },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert.strictEqual(noSpecialRes.status, 400);

    // 8D: Reusing current password
    const reuseRes = await request(
      "PATCH",
      "/api/auth/change-password",
      { currentPassword: updatedPass, newPassword: updatedPass, confirmPassword: updatedPass },
      { Authorization: `Bearer ${tokenA}` }
    );
    assert.strictEqual(reuseRes.status, 400);
    assert(reuseRes.body.error?.message?.includes("cannot be identical to your current password"));
    console.log(" [PASS] Password strength rules and reuse restrictions strictly enforced.");

    // -------------------------------------------------------------------------
    // TEST 9: Password Reset Token Expiry (15-Minute Expiration)
    // -------------------------------------------------------------------------
    console.log("\n[TEST 9] Password reset token expiry enforcement...");
    const forgotRes = await request("POST", "/api/auth/forgot-password", {
      email: testEmailA
    });

    assert.strictEqual(forgotRes.status, 200, "Forgot password endpoint returns 200");
    assert(forgotRes.body.devResetToken, "Development reset token safely returned in test mode");
    const testResetToken = forgotRes.body.devResetToken;

    // Manually expire the token by setting expiresAt 1 hour in the past
    await PasswordReset.updateOne(
      { user: userA._id, used: false },
      { $set: { expiresAt: new Date(Date.now() - 3600000) } }
    );

    const expiredResetRes = await request("POST", "/api/auth/reset-password", {
      token: testResetToken,
      newPassword: "ResetPassExpired@1",
      confirmPassword: "ResetPassExpired@1"
    });

    assert.strictEqual(expiredResetRes.status, 400, "Expired token must return 400 Bad Request");
    assert(expiredResetRes.body.error?.message?.includes("Invalid, expired, or already used"));
    console.log(" [PASS] Expired password reset token rejected.");

    // -------------------------------------------------------------------------
    // TEST 10: Password Reset Token Single-Use Enforcement
    // -------------------------------------------------------------------------
    console.log("\n[TEST 10] Password reset token single-use enforcement...");
    const freshForgotRes = await request("POST", "/api/auth/forgot-password", {
      email: testEmailA
    });
    const singleUseToken = freshForgotRes.body.devResetToken;
    const finalPasswordA = "FinalResetPass@2026!";

    // 1st use -> Success
    const firstUseRes = await request("POST", "/api/auth/reset-password", {
      token: singleUseToken,
      newPassword: finalPasswordA,
      confirmPassword: finalPasswordA
    });
    assert.strictEqual(firstUseRes.status, 200, "First use of reset token must succeed");

    // 2nd use -> Rejected
    const secondUseRes = await request("POST", "/api/auth/reset-password", {
      token: singleUseToken,
      newPassword: "AnotherTryPass@2026!",
      confirmPassword: "AnotherTryPass@2026!"
    });
    assert.strictEqual(secondUseRes.status, 400, "Replay of used reset token must return 400");
    assert(secondUseRes.body.error?.message?.includes("Invalid, expired, or already used"));
    console.log(" [PASS] Reset token is single-use only; subsequent reuse rejected.");

    // -------------------------------------------------------------------------
    // TEST 11: Password Reset Invalidates Previous Sessions
    // -------------------------------------------------------------------------
    console.log("\n[TEST 11] Password reset invalidates all previous sessions...");
    // tokenA was created BEFORE the reset; attempting to use it now must fail
    const revokedSessionCheck = await request("GET", "/api/auth/sessions", null, {
      Authorization: `Bearer ${tokenA}`
    });

    assert.strictEqual(revokedSessionCheck.status, 401, "Revoked session must be rejected with 401");
    console.log(" [PASS] Previous sessions invalidated by password reset.");

    // Log in with new credentials to create fresh session for User A
    const loginFreshA = await request("POST", "/api/auth/login", {
      email: testEmailA,
      password: finalPasswordA
    });
    assert.strictEqual(loginFreshA.status, 200);
    tokenA = loginFreshA.body.token;
    sessionAId = loginFreshA.body.sessionId;

    // -------------------------------------------------------------------------
    // TEST 12: Session Listing and Current-Session Identification
    // -------------------------------------------------------------------------
    console.log("\n[TEST 12] View active sessions and identify current session badge...");
    // Simulate User A logging in from a second device (Firefox on MacOS)
    const secondDeviceRes = await request(
      "POST",
      "/api/auth/login",
      { email: testEmailA, password: finalPasswordA },
      { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:109.0) Gecko/20100101 Firefox/119.0" }
    );
    const tokenSecondDevice = secondDeviceRes.body.token;
    const sessionSecondId = secondDeviceRes.body.sessionId;

    // Call GET /api/auth/sessions with tokenSecondDevice
    const sessionsRes = await request("GET", "/api/auth/sessions", null, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });

    assert.strictEqual(sessionsRes.status, 200, "Sessions list returns 200 OK");
    assert(Array.isArray(sessionsRes.body.data), "data must be an array of sessions");
    assert.strictEqual(sessionsRes.body.count, 2, "User A should have exactly 2 active sessions");

    const currentSession = sessionsRes.body.data.find((s) => s.sessionId === sessionSecondId);
    const otherSession = sessionsRes.body.data.find((s) => s.sessionId === sessionAId);

    assert(currentSession && currentSession.isCurrent === true, "Current device session marked isCurrent: true");
    assert(otherSession && otherSession.isCurrent === false, "Other device session marked isCurrent: false");
    console.log(" [PASS] Sessions listed with accurate current session badge.");

    // -------------------------------------------------------------------------
    // TEST 13: Revoke an Individual Session
    // -------------------------------------------------------------------------
    console.log("\n[TEST 13] Revoke an individual device session...");
    const revokeRes = await request("DELETE", `/api/auth/sessions/${sessionAId}`, null, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });

    assert.strictEqual(revokeRes.status, 200, "Revoke session returns 200 OK");

    const sessionADoc = await Session.findOne({ sessionIdentifier: sessionAId });
    assert.strictEqual(sessionADoc.status, "revoked", "Session record in DB marked revoked");
    assert(sessionADoc.revokedAt, "revokedAt timestamp recorded");

    const revokeAudit = await SecurityLog.findOne({ user: userA._id, eventType: "SESSION_REVOKED" });
    assert(revokeAudit, "SESSION_REVOKED security log persisted");
    console.log(" [PASS] Individual session successfully revoked.");

    // -------------------------------------------------------------------------
    // TEST 14: Logout from All Other Devices
    // -------------------------------------------------------------------------
    console.log("\n[TEST 14] Logout from all other devices while preserving current session...");
    // Create 2 additional sessions for User A
    const dev3 = await request("POST", "/api/auth/login", { email: testEmailA, password: finalPasswordA });
    const dev4 = await request("POST", "/api/auth/login", { email: testEmailA, password: finalPasswordA });

    const logoutAllRes = await request(
      "POST",
      "/api/auth/logout-all",
      { keepCurrent: true },
      { Authorization: `Bearer ${tokenSecondDevice}` }
    );

    assert.strictEqual(logoutAllRes.status, 200, "Logout-all returns 200 OK");
    assert(logoutAllRes.body.revokedCount >= 2, "Revoked count must include all extra devices");

    const remainingActive = await Session.find({ user: userA._id, status: "active" });
    assert.strictEqual(remainingActive.length, 1, "Exactly 1 session remains active");
    assert.strictEqual(remainingActive[0].sessionIdentifier, sessionSecondId, "Active session is the current one");
    console.log(" [PASS] Logout from all other devices completed; current session preserved.");

    // -------------------------------------------------------------------------
    // TEST 15: Revoked Sessions Cannot Access Protected Endpoints
    // -------------------------------------------------------------------------
    console.log("\n[TEST 15] Revoked sessions rejected on protected endpoints...");
    const rejectedReq = await request("GET", "/api/auth/sessions", null, {
      Authorization: `Bearer ${dev3.body.token}`
    });

    assert.strictEqual(rejectedReq.status, 401, "Revoked token must be rejected with 401");
    assert(rejectedReq.body.error?.message?.includes("Session has been revoked"));
    console.log(" [PASS] Revoked session token blocked from accessing API.");

    // -------------------------------------------------------------------------
    // TEST 16: Security Audit Logs are Persisted and Sanitized
    // -------------------------------------------------------------------------
    console.log("\n[TEST 16] Security logs persisted and free of plaintext secrets...");
    const activityRes = await request("GET", "/api/security/activity", null, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });

    assert.strictEqual(activityRes.status, 200, "Security activity returns 200 OK");
    assert(Array.isArray(activityRes.body.data), "data must be an array of logs");
    assert(activityRes.body.data.length >= 5, "Multiple audit events should be logged");

    // Inspect logs for secret leakage
    for (const log of activityRes.body.data) {
      const logStr = JSON.stringify(log);
      assert(!logStr.includes(finalPasswordA), "Log must never contain passwords");
      assert(!logStr.includes("devResetToken"), "Log must never contain raw reset tokens");
      assert(!logStr.includes(process.env.JWT_SECRET), "Log must never contain JWT secrets");
    }
    console.log(` [PASS] ${activityRes.body.data.length} security events persisted with zero secret leakage.`);

    // -------------------------------------------------------------------------
    // TEST 17: Customer Cannot Access Another Customer's Logs or Sessions
    // -------------------------------------------------------------------------
    console.log("\n[TEST 17] Cross-customer data isolation (logs and sessions)...");
    const loginB = await request("POST", "/api/auth/login", {
      email: testEmailB,
      password: initialPassword
    });
    tokenB = loginB.body.token;

    // User B calls activity -> User B only sees their own logs, none of User A's
    const bActivityRes = await request("GET", "/api/security/activity", null, {
      Authorization: `Bearer ${tokenB}`
    });
    assert.strictEqual(bActivityRes.status, 200);
    for (const bLog of bActivityRes.body.data) {
      assert.notStrictEqual(bLog.user?.toString(), userA._id.toString(), "User B must not see User A's logs");
    }

    // User B tries to revoke User A's session -> Must fail with 404
    const crossRevokeRes = await request("DELETE", `/api/auth/sessions/${sessionSecondId}`, null, {
      Authorization: `Bearer ${tokenB}`
    });
    assert.strictEqual(crossRevokeRes.status, 404, "Cross-customer session revocation rejected with 404");
    console.log(" [PASS] Customer isolation verified; cross-user logs and session revocations blocked.");

    // -------------------------------------------------------------------------
    // TEST 18: Non-Admin Cannot Access Admin Security APIs
    // -------------------------------------------------------------------------
    console.log("\n[TEST 18] Role-based protection: Non-admin blocked from admin security APIs...");
    // Customer User A calls admin activity endpoint -> 403 Forbidden
    const customerAdminAccess = await request("GET", "/api/admin/security/activity", null, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });
    assert.strictEqual(customerAdminAccess.status, 403, "Customer access to admin API must return 403 Forbidden");

    // Customer User A calls admin unlock endpoint -> 403 Forbidden
    const customerUnlockAccess = await request("POST", "/api/admin/security/unlock-user", { userId: userB._id }, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });
    assert.strictEqual(customerUnlockAccess.status, 403, "Customer access to admin unlock must return 403 Forbidden");

    // Admin logs in and calls admin activity endpoint -> 200 OK
    const adminLogin = await request("POST", "/api/auth/login", {
      email: testEmailAdmin,
      password: initialPassword
    });
    adminToken = adminLogin.body.token;

    const adminActivityRes = await request("GET", "/api/admin/security/activity", null, {
      Authorization: `Bearer ${adminToken}`
    });
    assert.strictEqual(adminActivityRes.status, 200, "Admin can view cross-customer security logs");
    console.log(" [PASS] Non-admin strictly blocked with 403; admin access authorized.");

    // -------------------------------------------------------------------------
    // TEST 19: Sensitive Operations Require Backend Re-Authentication
    // -------------------------------------------------------------------------
    console.log("\n[TEST 19] Sensitive action re-authentication (Password verification)...");
    // Issue a virtual card for User A
    const issueCardRes = await request("POST", "/api/cards", {
      cardType: "Visa Infinite Virtual",
      nickname: "Test Security Card"
    }, { Authorization: `Bearer ${tokenSecondDevice}` });
    assert.strictEqual(issueCardRes.status, 201, "Card issued");
    createdCardId = issueCardRes.body.data._id || issueCardRes.body.data.id;

    // 19A: Block card WITHOUT password -> Rejected 401
    const blockNoPassRes = await request(
      "POST",
      `/api/cards/${createdCardId}/block`,
      { reason: "Lost Card", confirmation: true },
      { Authorization: `Bearer ${tokenSecondDevice}` }
    );
    assert.strictEqual(blockNoPassRes.status, 401, "Card block without password returns 401");

    // 19B: Block card with WRONG password -> Rejected 401
    const blockWrongPassRes = await request(
      "POST",
      `/api/cards/${createdCardId}/block`,
      { reason: "Lost Card", confirmation: true, password: "IncorrectPassword123!" },
      { Authorization: `Bearer ${tokenSecondDevice}` }
    );
    assert.strictEqual(blockWrongPassRes.status, 401, "Card block with incorrect password returns 401");

    // 19C: Block card with CORRECT password -> 200 OK
    const blockCorrectPassRes = await request(
      "POST",
      `/api/cards/${createdCardId}/block`,
      { reason: "Lost Card", confirmation: true, password: finalPasswordA },
      { Authorization: `Bearer ${tokenSecondDevice}` }
    );
    assert.strictEqual(blockCorrectPassRes.status, 200, "Card block with verified password returns 200 OK");
    assert.strictEqual(blockCorrectPassRes.body.data.status, "Blocked");

    // 19D: Dedicated verify-password endpoint
    const verifyFail = await request("POST", "/api/security/verify-password", {
      password: "WrongPassword!"
    }, { Authorization: `Bearer ${tokenSecondDevice}` });
    assert.strictEqual(verifyFail.status, 401, "verify-password returns 401 for bad password");

    const verifySuccess = await request("POST", "/api/security/verify-password", {
      password: finalPasswordA
    }, { Authorization: `Bearer ${tokenSecondDevice}` });
    assert.strictEqual(verifySuccess.status, 200, "verify-password returns 200 for correct password");
    assert.strictEqual(verifySuccess.body.verified, true);
    console.log(" [PASS] Backend re-authentication enforced on sensitive operations.");

    // -------------------------------------------------------------------------
    // TEST 20: Existing Phase 1–5 Functionality Remains Intact
    // -------------------------------------------------------------------------
    console.log("\n[TEST 20] Regression verification: Core banking, accounts, cards, and intelligence intact...");
    // 20A: Accounts summary
    const accSummaryRes = await request("GET", "/api/accounts/summary", null, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });
    assert.strictEqual(accSummaryRes.status, 200, "Account summary returns 200");

    // 20B: Customer Accounts list
    const accListRes = await request("GET", "/api/accounts", null, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });
    assert.strictEqual(accListRes.status, 200, "Accounts list returns 200");

    // 20C: Cards
    const cardsListRes = await request("GET", "/api/cards", null, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });
    assert.strictEqual(cardsListRes.status, 200, "Cards list returns 200");

    // 20D: Transactions
    const txListRes = await request("GET", "/api/transactions", null, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });
    assert.strictEqual(txListRes.status, 200, "Transactions return 200");

    // 20E: Financial Insights
    const insightsRes = await request("GET", "/api/analytics/financial-insights", null, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });
    assert.strictEqual(insightsRes.status, 200, "Financial insights return 200");

    // 20F: Security Overview endpoint
    const overviewRes = await request("GET", "/api/security/overview", null, {
      Authorization: `Bearer ${tokenSecondDevice}`
    });
    assert.strictEqual(overviewRes.status, 200, "Security overview returns 200");
    assert(overviewRes.body.data.securityScore > 0, "Security health score computed");
    assert(Array.isArray(overviewRes.body.data.recommendations), "Recommendations returned");
    console.log(" [PASS] All Phase 1–5 subsystems functional without regression.");

    console.log("\n=======================================================================");
    console.log(" ALL 20 PHASE 6 SECURITY VERIFICATION CHECKPOINTS PASSED (100%)");
    console.log("=======================================================================\n");
  } finally {
    // Cleanup test data
    await User.deleteMany({ email: { $in: [testEmailA, testEmailB, testEmailAdmin] } });
    await Account.deleteMany({ user: { $in: [userA._id, userB._id, userAdmin._id] } });
    await Card.deleteMany({ user: { $in: [userA._id, userB._id, userAdmin._id] } });
    await Session.deleteMany({ user: { $in: [userA._id, userB._id, userAdmin._id] } });
    await SecurityLog.deleteMany({ user: { $in: [userA._id, userB._id, userAdmin._id] } });
    await PasswordReset.deleteMany({ user: { $in: [userA._id, userB._id, userAdmin._id] } });

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await disconnectDB();
  }
}

runTests().catch((err) => {
  console.error("\n❌ PHASE 6 TEST FAILURE:", err);
  process.exit(1);
});
