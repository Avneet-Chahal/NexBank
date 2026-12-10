import { Router } from "express";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import {
  findUserByEmail,
  createUser,
  verifyPassword,
  sanitizeUser,
  updateFallbackUser
} from "../data/userStore.js";
import { User } from "../models/User.js";
import { Account } from "../models/Account.js";
import { Session } from "../models/Session.js";
import { LoginOTP } from "../models/LoginOTP.js";
import { SecurityLog } from "../models/SecurityLog.js";
import { PasswordReset } from "../models/PasswordReset.js";
import { isDbConnected } from "../config/db.js";
import {
  validateRegisterInput,
  validateLoginInput
} from "../middleware/authValidation.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import {
  loginRateLimiter,
  passwordResetRateLimiter,
  otpVerifyRateLimiter,
  otpResendRateLimiter
} from "../middleware/rateLimiter.js";
import {
  parseUserAgent,
  getClientIp,
  validatePasswordStrength,
  generateSecureToken,
  hashToken,
  generateNumericOtp,
  hashOtp,
  verifyOtpHash,
  maskEmail,
  recordSecurityEvent
} from "../utils/securityUtils.js";
import { sendRegistrationEmail, sendLoginOtpEmail } from "../utils/emailService.js";

const router = Router();

function logAuthFlow(event, details = {}) {
  if (process.env.NODE_ENV !== "production") {
    console.info(`[AUTH FLOW] ${event}`, details);
  }
}

/**
 * Signs a JSON Web Token (JWT) with standard claims, role and optional sessionId
 */
function generateToken(user, sessionId = null, rememberMe = false) {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is not configured in server environment.");
  }

  const userId = user._id ? user._id.toString() : user.id;
  const expiresIn = rememberMe ? "7d" : process.env.JWT_EXPIRES_IN || "24h";

  const payload = {
    id: userId,
    _id: userId,
    email: user.email,
    role: user.role || "customer"
  };
  if (sessionId) {
    payload.sessionId = sessionId;
  }

  return jwt.sign(payload, secret, { expiresIn });
}

/**
 * @route   POST /api/auth/register
 * @desc    Register a new customer account
 * @access  Public
 */
router.post("/register", validateRegisterInput, async (req, res, next) => {
  try {
    const { fullName, email, password, mobile, accountType } = req.validatedRegister;

    // Validate password strength according to Phase 6 rules
    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      return res.status(400).json({
        success: false,
        error: {
          message: strength.message,
          statusCode: 400,
          field: "password"
        },
        timestamp: new Date().toISOString()
      });
    }

    // A. When MongoDB Atlas is connected
    if (isDbConnected()) {
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        return res.status(409).json({
          success: false,
          error: {
            message: "An account with this email address already exists. Please sign in instead.",
            statusCode: 409,
            field: "email"
          },
          timestamp: new Date().toISOString()
        });
      }

      const randomSuffix = Math.floor(100000 + Math.random() * 900000);
      const accountNumber = `NB${randomSuffix}`;
      const avatar = fullName
        .trim()
        .split(/\s+/)
        .map((p) => p[0])
        .join("")
        .toUpperCase()
        .slice(0, 2) || "NX";

      const newDbUser = await User.create({
        name: fullName,
        email,
        password,
        mobile,
        accountNumber,
        accountType: accountType || "Savings Account",
        avatar,
        balance: accountType && accountType.toLowerCase().includes("current") ? 3500.0 : 1500.0,
        currency: "INR",
        role: "customer"
      });

      await Account.create({
        user: newDbUser._id,
        accountNumber: newDbUser.accountNumber,
        accountType: newDbUser.accountType,
        nickname: "Primary Account",
        balance: newDbUser.balance,
        currency: newDbUser.currency,
        accountStatus: newDbUser.accountStatus || "Active",
        isPrimary: true,
        isExternal: false
      }).catch(() => {});

      const sanitized = newDbUser.toJSON();
      const sessionIdentifier = `SES-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
      const device = parseUserAgent(req.headers["user-agent"]);

      await Session.create({
        user: newDbUser._id,
        sessionIdentifier,
        device,
        ipAddress: getClientIp(req),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: "active"
      });

      const token = generateToken(sanitized, sessionIdentifier);

      await recordSecurityEvent({
        user: newDbUser,
        eventType: "SESSION_CREATED",
        req,
        metadata: { action: "User Registered" }
      });

      // Send welcome email once after successful registration
      const emailResult = await sendRegistrationEmail({
        to: newDbUser.email,
        name: newDbUser.name,
        accountNumber: newDbUser.accountNumber,
        accountType: newDbUser.accountType
      });

      await recordSecurityEvent({
        user: newDbUser,
        eventType: emailResult.sent ? "REGISTRATION_EMAIL_SENT" : "REGISTRATION_EMAIL_FAILED",
        status: emailResult.sent ? "SUCCESS" : "WARNING",
        req,
        metadata: {
          messageId: emailResult.messageId || null,
          reason: emailResult.reason || null
        }
      });

      return res.status(201).json({
        success: true,
        message: "Your NexBank account has been created successfully.",
        emailSent: emailResult.sent,
        token,
        sessionId: sessionIdentifier,
        user: sanitized,
        timestamp: new Date().toISOString()
      });
    }

    // B. Development fallback
    const existing = findUserByEmail(email);
    if (existing) {
      return res.status(409).json({
        success: false,
        error: {
          message: "An account with this email address already exists. Please sign in instead.",
          statusCode: 409,
          field: "email"
        },
        timestamp: new Date().toISOString()
      });
    }

    const newUser = await createUser({
      fullName,
      email,
      password,
      mobile,
      accountType
    });

    const token = generateToken(newUser);
    res.status(201).json({
      success: true,
      message: "Your NexBank account has been created successfully.",
      token,
      user: newUser,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/auth/login
 * @desc    Authenticate customer credentials with rate-limiting, failed attempt lock, and session tracking
 * @access  Public
 */
function logLoginRoute(req, res, next) {
  logAuthFlow("Login route reached", {
    payloadKeys: Object.keys(req.body || {})
  });
  res.on("finish", () => {
    logAuthFlow("Login response completed", { status: res.statusCode });
  });
  next();
}

router.post("/login", logLoginRoute, loginRateLimiter, validateLoginInput, async (req, res, next) => {
  try {
    const { email, password } = req.validatedLogin;
    const clientIp = getClientIp(req);
    const userAgent = req.headers["user-agent"] || "";

    // A. When MongoDB Atlas is connected
    if (isDbConnected()) {
      const user = await User.findOne({ email }).select("+password");
      logAuthFlow("MongoDB user lookup completed", { found: Boolean(user) });

      // Generic authentication error message to prevent account enumeration
      const GENERIC_AUTH_ERROR = "Invalid email address or password. Please verify your credentials.";

      if (!user) {
        await recordSecurityEvent({
          userEmail: email,
          eventType: "LOGIN_FAILED",
          status: "FAILED",
          req,
          metadata: { reason: "User does not exist" }
        });

        return res.status(401).json({
          success: false,
          error: {
            message: GENERIC_AUTH_ERROR,
            statusCode: 401
          },
          timestamp: new Date().toISOString()
        });
      }

      // Check if user is temporarily locked out due to consecutive failed attempts
      if (user.isLocked()) {
        const remainingMinutes = Math.max(1, Math.ceil((user.lockUntil.getTime() - Date.now()) / 60000));
        await recordSecurityEvent({
          user,
          eventType: "LOGIN_FAILED",
          status: "WARNING",
          req,
          metadata: { reason: "Attempted login during account lock period", remainingMinutes }
        });

        return res.status(423).json({
          success: false,
          error: {
            message: `Account is temporarily locked due to 5 consecutive failed login attempts. Please try again after ${remainingMinutes} minute(s).`,
            statusCode: 423,
            lockedUntil: user.lockUntil,
            remainingMinutes
          },
          timestamp: new Date().toISOString()
        });
      }

      // Check account status
      if (user.accountStatus !== "Active") {
        return res.status(403).json({
          success: false,
          error: {
            message: "Your NexBank account is deactivated or suspended. Please contact customer support.",
            statusCode: 403
          },
          timestamp: new Date().toISOString()
        });
      }

      // Verify bcrypt password hash
      const isMatch = await user.comparePassword(password);
      logAuthFlow("MongoDB password comparison completed", { matched: isMatch });
      if (!isMatch) {
        // Increment consecutive failed attempts
        await user.incrementLoginAttempts();

        // Refresh user record to check if threshold triggered lock
        const freshUser = await User.findById(user._id);
        if (freshUser && freshUser.isLocked()) {
          await recordSecurityEvent({
            user: freshUser,
            eventType: "ACCOUNT_LOCKED",
            status: "WARNING",
            req,
            metadata: { lockDurationMinutes: 15, consecutiveFailures: freshUser.failedLoginAttempts }
          });

          return res.status(401).json({
            success: false,
            error: {
              message: "Account has been temporarily locked for 15 minutes due to multiple failed login attempts. Please try again later or reset your password.",
              statusCode: 401,
              lockedUntil: freshUser.lockUntil
            },
            timestamp: new Date().toISOString()
          });
        }

        await recordSecurityEvent({
          user,
          eventType: "LOGIN_FAILED",
          status: "FAILED",
          req,
          metadata: { reason: "Invalid password", failedAttempts: (user.failedLoginAttempts || 0) + 1 }
        });

        return res.status(401).json({
          success: false,
          error: {
            message: GENERIC_AUTH_ERROR,
            statusCode: 401
          },
          timestamp: new Date().toISOString()
        });
      }

      // Password matches: reset failed login attempts counter
      await user.resetLoginAttempts();

      // Account-based sliding window OTP abuse protection (max 8 OTP sends per 15 min across challenges)
      const otpWindowStart = new Date(Date.now() - 15 * 60 * 1000);
      const recentAccountOtpCount = await SecurityLog.countDocuments({
        user: user._id,
        eventType: { $in: ["LOGIN_OTP_REQUESTED", "LOGIN_OTP_RESENT"] },
        timestamp: { $gte: otpWindowStart }
      });

      if (recentAccountOtpCount >= 8) {
        return res.status(429).json({
          success: false,
          error: {
            message: "Too many OTP verification requests for this account. Please wait 15 minutes before trying again.",
            statusCode: 429
          },
          timestamp: new Date().toISOString()
        });
      }

      // Invalidate any prior unconsumed OTP challenges for this user
      await LoginOTP.updateMany(
        { user: user._id, consumed: false },
        { $set: { consumed: true } }
      );

      // Generate cryptographically secure 6-digit OTP and login challenge
      const challengeId = crypto.randomBytes(24).toString("hex");
      const otp = generateNumericOtp();
      const otpHash = hashOtp(otp, challengeId);
      const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
      const device = parseUserAgent(userAgent);
      const deviceSummary = `${device.browser} on ${device.os}`;

      await LoginOTP.create({
        user: user._id,
        challengeId,
        otpHash,
        expiresAt,
        attempts: 0,
        resendCount: 0,
        lastSentAt: new Date(),
        consumed: false,
        rememberMe: Boolean(req.body?.rememberMe),
        ipAddress: clientIp,
        userAgent: deviceSummary
      });

      await recordSecurityEvent({
        user,
        eventType: "LOGIN_OTP_REQUESTED",
        status: "SUCCESS",
        req,
        metadata: { challengeId, device: deviceSummary }
      });

      // Deliver 6-digit OTP to user's registered email address
      const emailResult = await sendLoginOtpEmail({
        to: user.email,
        name: user.name,
        otp,
        expiresInMinutes: 5,
        timestamp: new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }),
        deviceInfo: deviceSummary,
        ipAddress: clientIp
      });

      if (!emailResult.sent) {
        // Fail closed: invalidate challenge and do NOT issue JWT or session
        await LoginOTP.updateOne({ challengeId }, { $set: { consumed: true } });

        await recordSecurityEvent({
          user,
          eventType: "LOGIN_OTP_FAILED",
          status: "FAILED",
          req,
          metadata: { challengeId, reason: emailResult.reason || "SMTP delivery failed" }
        });

        return res.status(503).json({
          success: false,
          error: {
            message:
              "Unable to deliver your verification OTP email right now. Login cannot proceed without email two-factor verification.",
            statusCode: 503
          },
          timestamp: new Date().toISOString()
        });
      }

      await recordSecurityEvent({
        user,
        eventType: "LOGIN_OTP_SENT",
        status: "SUCCESS",
        req,
        metadata: { challengeId, messageId: emailResult.messageId || null, device: deviceSummary }
      });

      return res.status(200).json({
        success: true,
        requiresOtp: true,
        challengeId,
        maskedEmail: maskEmail(user.email),
        expiresInSeconds: 300,
        resendCooldownSeconds: 60,
        message: "A 6-digit verification code has been sent to your registered email address.",
        timestamp: new Date().toISOString()
      });
    }

    // Fail closed if MongoDB is offline (never bypass email OTP verification in offline mode)
    return res.status(503).json({
      success: false,
      error: {
        message: "Email two-factor authentication requires an active database connection. Please try again shortly.",
        statusCode: 503
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/auth/verify-login-otp
 * @desc    Stage 2 of 2FA Login: Verify 6-digit email OTP, consume challenge atomically, create session & issue JWT
 * @access  Public (requires valid Stage 1 challengeId + OTP)
 */
router.post("/verify-login-otp", otpVerifyRateLimiter, async (req, res, next) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        error: { message: "Authentication service unavailable without database connection.", statusCode: 503 }
      });
    }

    const { challengeId, otp } = req.body || {};
    const cleanChallengeId = String(challengeId || "").trim();
    const cleanOtp = String(otp || "").trim();

    if (!cleanChallengeId || !/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({
        success: false,
        error: { message: "Please enter a valid 6-digit verification code.", statusCode: 400 }
      });
    }

    const challenge = await LoginOTP.findOne({ challengeId: cleanChallengeId });
    if (!challenge) {
      return res.status(401).json({
        success: false,
        error: { message: "Invalid or expired login verification session. Please sign in again.", statusCode: 401 }
      });
    }

    const user = await User.findById(challenge.user);
    if (!user || user.accountStatus !== "Active") {
      await LoginOTP.updateOne({ _id: challenge._id }, { $set: { consumed: true } });
      return res.status(403).json({
        success: false,
        error: { message: "Account is unavailable or suspended. Please contact customer support.", statusCode: 403 }
      });
    }

    if (challenge.consumed) {
      return res.status(401).json({
        success: false,
        error: { message: "This verification code has already been used or invalidated. Please sign in again.", statusCode: 401 }
      });
    }

    if (challenge.expiresAt.getTime() < Date.now()) {
      await LoginOTP.updateOne({ _id: challenge._id }, { $set: { consumed: true } });
      await recordSecurityEvent({
        user,
        eventType: "LOGIN_OTP_EXPIRED",
        status: "WARNING",
        req,
        metadata: { challengeId: cleanChallengeId }
      });

      return res.status(401).json({
        success: false,
        error: {
          message: "Your verification code has expired. Please request a new OTP or sign in again.",
          statusCode: 401,
          code: "OTP_EXPIRED"
        }
      });
    }

    if (challenge.attempts >= 5) {
      await LoginOTP.updateOne({ _id: challenge._id }, { $set: { consumed: true } });
      return res.status(429).json({
        success: false,
        error: {
          message: "Maximum OTP verification attempts exceeded. Please sign in again to request a new code.",
          statusCode: 429,
          code: "OTP_MAX_ATTEMPTS"
        }
      });
    }

    const isValid = verifyOtpHash(cleanOtp, cleanChallengeId, challenge.otpHash);
    if (!isValid) {
      const updated = await LoginOTP.findOneAndUpdate(
        { _id: challenge._id, consumed: false },
        { $inc: { attempts: 1 } },
        { new: true }
      );
      const currentAttempts = updated ? updated.attempts : challenge.attempts + 1;
      const exhausted = currentAttempts >= 5;
      if (exhausted) {
        await LoginOTP.updateOne({ _id: challenge._id }, { $set: { consumed: true } });
      }

      await recordSecurityEvent({
        user,
        eventType: "LOGIN_OTP_FAILED",
        status: "FAILED",
        req,
        metadata: { challengeId: cleanChallengeId, attempts: currentAttempts }
      });

      return res.status(exhausted ? 429 : 401).json({
        success: false,
        error: {
          message: exhausted
            ? "Maximum OTP verification attempts exceeded. Please sign in again."
            : `Invalid verification code. ${Math.max(0, 5 - currentAttempts)} attempt(s) remaining.`,
          statusCode: exhausted ? 429 : 401,
          attemptsRemaining: Math.max(0, 5 - currentAttempts)
        }
      });
    }

    // Atomic single-use consumption to prevent concurrent double-consumption
    const consumedChallenge = await LoginOTP.findOneAndUpdate(
      {
        _id: challenge._id,
        consumed: false,
        expiresAt: { $gt: new Date() },
        attempts: { $lt: 5 }
      },
      {
        $set: { consumed: true, verifiedAt: new Date() }
      },
      { new: true }
    );

    if (!consumedChallenge) {
      return res.status(401).json({
        success: false,
        error: {
          message: "This verification code has already been used or expired. Please sign in again.",
          statusCode: 401
        }
      });
    }

    // Update lastLoginAt and create persistent session + JWT
    const loginTimestamp = new Date();
    user.lastLoginAt = loginTimestamp;
    await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: loginTimestamp } }).catch(() => {});

    const sessionIdentifier = `SES-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
    const device = parseUserAgent(req.headers["user-agent"] || "");
    const sessionDurationMs = consumedChallenge.rememberMe ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000;

    await Session.create({
      user: user._id,
      sessionIdentifier,
      device,
      ipAddress: getClientIp(req),
      expiresAt: new Date(Date.now() + sessionDurationMs),
      status: "active"
    });

    const sanitized = user.toJSON();
    const token = generateToken(sanitized, sessionIdentifier, consumedChallenge.rememberMe);

    await recordSecurityEvent({
      user,
      eventType: "LOGIN_OTP_VERIFIED",
      status: "SUCCESS",
      req,
      metadata: { challengeId: cleanChallengeId, sessionId: sessionIdentifier }
    });

    await recordSecurityEvent({
      user,
      eventType: "LOGIN_SUCCESS",
      status: "SUCCESS",
      req,
      metadata: { sessionId: sessionIdentifier, device: `${device.browser} on ${device.os}`, twoFactor: "EMAIL_OTP" }
    });

    return res.status(200).json({
      success: true,
      message: `Welcome back, ${sanitized.name}! Sign in successful.`,
      token,
      sessionId: sessionIdentifier,
      user: sanitized,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/auth/resend-login-otp
 * @desc    Resend 6-digit email OTP with 60s cooldown, max 3 resends, and previous OTP invalidation
 * @access  Public (requires valid unconsumed challengeId)
 */
router.post("/resend-login-otp", otpResendRateLimiter, async (req, res, next) => {
  try {
    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        error: { message: "Authentication service unavailable without database connection.", statusCode: 503 }
      });
    }

    const { challengeId } = req.body || {};
    const cleanChallengeId = String(challengeId || "").trim();
    if (!cleanChallengeId) {
      return res.status(400).json({
        success: false,
        error: { message: "Challenge identifier is required.", statusCode: 400 }
      });
    }

    const challenge = await LoginOTP.findOne({ challengeId: cleanChallengeId, consumed: false });
    if (!challenge) {
      return res.status(404).json({
        success: false,
        error: { message: "Login challenge not found or already completed. Please sign in again.", statusCode: 404 }
      });
    }

    const user = await User.findById(challenge.user);
    if (!user || user.accountStatus !== "Active") {
      await LoginOTP.updateOne({ _id: challenge._id }, { $set: { consumed: true } });
      return res.status(403).json({
        success: false,
        error: { message: "Account is unavailable or suspended.", statusCode: 403 }
      });
    }

    if (challenge.resendCount >= 3) {
      return res.status(429).json({
        success: false,
        error: {
          message: "Maximum OTP resend limit (3) reached for this login session. Please sign in again.",
          statusCode: 429
        }
      });
    }

    const elapsedMs = Date.now() - new Date(challenge.lastSentAt).getTime();
    if (elapsedMs < 60000) {
      const retryAfterSeconds = Math.ceil((60000 - elapsedMs) / 1000);
      return res.status(429).json({
        success: false,
        error: {
          message: `Please wait ${retryAfterSeconds} second(s) before requesting a new verification code.`,
          statusCode: 429,
          retryAfterSeconds
        }
      });
    }

    // Account-based sliding window OTP abuse protection across challenges
    const otpWindowStart = new Date(Date.now() - 15 * 60 * 1000);
    const recentAccountOtpCount = await SecurityLog.countDocuments({
      user: user._id,
      eventType: { $in: ["LOGIN_OTP_REQUESTED", "LOGIN_OTP_RESENT"] },
      timestamp: { $gte: otpWindowStart }
    });
    if (recentAccountOtpCount >= 8) {
      return res.status(429).json({
        success: false,
        error: {
          message: "Too many OTP requests for this account. Please wait 15 minutes before trying again.",
          statusCode: 429
        }
      });
    }

    const newOtp = generateNumericOtp();
    const newOtpHash = hashOtp(newOtp, cleanChallengeId);
    const newExpiresAt = new Date(Date.now() + 5 * 60 * 1000);
    const device = parseUserAgent(req.headers["user-agent"] || "");
    const deviceSummary = `${device.browser} on ${device.os}`;
    const clientIp = getClientIp(req);

    // Send email first before overwriting or fail closed if SMTP fails
    const emailResult = await sendLoginOtpEmail({
      to: user.email,
      name: user.name,
      otp: newOtp,
      expiresInMinutes: 5,
      timestamp: new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }),
      deviceInfo: deviceSummary,
      ipAddress: clientIp
    });

    if (!emailResult.sent) {
      await recordSecurityEvent({
        user,
        eventType: "LOGIN_OTP_FAILED",
        status: "FAILED",
        req,
        metadata: { challengeId: cleanChallengeId, reason: emailResult.reason || "SMTP resend failed" }
      });

      return res.status(503).json({
        success: false,
        error: {
          message: "Unable to resend verification OTP email right now. Please try again shortly.",
          statusCode: 503
        }
      });
    }

    const updated = await LoginOTP.findOneAndUpdate(
      { _id: challenge._id, consumed: false },
      {
        $set: {
          otpHash: newOtpHash,
          expiresAt: newExpiresAt,
          attempts: 0,
          lastSentAt: new Date()
        },
        $inc: { resendCount: 1 }
      },
      { new: true }
    );

    await recordSecurityEvent({
      user,
      eventType: "LOGIN_OTP_RESENT",
      status: "SUCCESS",
      req,
      metadata: { challengeId: cleanChallengeId, resendCount: updated?.resendCount || challenge.resendCount + 1 }
    });

    return res.status(200).json({
      success: true,
      challengeId: cleanChallengeId,
      maskedEmail: maskEmail(user.email),
      expiresInSeconds: 300,
      resendCooldownSeconds: 60,
      resendsRemaining: Math.max(0, 3 - (updated?.resendCount || challenge.resendCount + 1)),
      message: "A new 6-digit verification code has been sent to your registered email address.",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/auth/change-password
 * @desc    Secure password change requiring current password verification, strength validation, and session revocation
 * @access  Private
 */
router.patch("/change-password", requireAuth, async (req, res, next) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    const userId = req.user.id || req.user._id;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        error: {
          message: "Current password, new password, and confirmation are all required.",
          statusCode: 400
        },
        timestamp: new Date().toISOString()
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        error: {
          message: "New password and confirm password do not match.",
          statusCode: 400,
          field: "confirmPassword"
        },
        timestamp: new Date().toISOString()
      });
    }

    // Enforce password strength
    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return res.status(400).json({
        success: false,
        error: {
          message: strength.message,
          statusCode: 400,
          field: "newPassword"
        },
        timestamp: new Date().toISOString()
      });
    }

    if (isDbConnected()) {
      const user = await User.findById(userId).select("+password");
      if (!user) {
        return res.status(404).json({
          success: false,
          error: { message: "User account not found.", statusCode: 404 }
        });
      }

      // Verify current password
      const isMatch = await user.comparePassword(currentPassword);
      if (!isMatch) {
        await recordSecurityEvent({
          user,
          eventType: "PASSWORD_CHANGED",
          status: "FAILED",
          req,
          metadata: { reason: "Incorrect current password" }
        });

        return res.status(401).json({
          success: false,
          error: {
            message: "Current password verification failed. Please verify your current credentials.",
            statusCode: 401,
            field: "currentPassword"
          },
          timestamp: new Date().toISOString()
        });
      }

      // Prevent reuse of existing password
      const isSamePassword = await user.comparePassword(newPassword);
      if (isSamePassword) {
        return res.status(400).json({
          success: false,
          error: {
            message: "New password cannot be identical to your current password. Please choose a different password.",
            statusCode: 400,
            field: "newPassword"
          },
          timestamp: new Date().toISOString()
        });
      }

      // Update password (triggers pre-save bcrypt hash)
      user.password = newPassword;
      user.lastPasswordChange = new Date();
      await user.save();

      // Revoke all existing sessions for security
      await Session.updateMany(
        { user: user._id, status: "active" },
        { $set: { status: "revoked", revokedAt: new Date() } }
      );

      // Issue a fresh active session and token for the current client
      const newSessionIdentifier = `SES-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
      const device = parseUserAgent(req.headers["user-agent"]);
      await Session.create({
        user: user._id,
        sessionIdentifier: newSessionIdentifier,
        device,
        ipAddress: getClientIp(req),
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
        status: "active"
      });

      const sanitized = user.toJSON();
      const newToken = generateToken(sanitized, newSessionIdentifier);

      await recordSecurityEvent({
        user,
        eventType: "PASSWORD_CHANGED",
        status: "SUCCESS",
        req,
        metadata: { newSessionId: newSessionIdentifier }
      });

      return res.status(200).json({
        success: true,
        message: "Your password has been changed successfully. All other active sessions have been revoked.",
        token: newToken,
        sessionId: newSessionIdentifier,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      message: "Password changed successfully (Demo mode).",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/auth/forgot-password
 * @desc    Request short-lived, single-use password reset token with generic responses to prevent user enumeration
 * @access  Public
 */
router.post("/forgot-password", passwordResetRateLimiter, async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email || !String(email).trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Registered email address is required.", statusCode: 400 },
        timestamp: new Date().toISOString()
      });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const GENERIC_RESPONSE = {
      success: true,
      message: "If an account with this email address is registered, password reset instructions have been dispatched.",
      timestamp: new Date().toISOString()
    };

    if (isDbConnected()) {
      const user = await User.findOne({ email: normalizedEmail });

      if (user) {
        // Invalidate any previous pending reset tokens for this user
        await PasswordReset.deleteMany({ user: user._id });

        // Generate cryptographically secure random token (64 hex characters)
        const rawToken = generateSecureToken();
        const tokenHash = hashToken(rawToken);
        const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes validity

        await PasswordReset.create({
          user: user._id,
          userEmail: normalizedEmail,
          tokenHash,
          expiresAt,
          used: false,
          ipAddress: getClientIp(req)
        });

        await recordSecurityEvent({
          user,
          eventType: "PASSWORD_RESET_REQUESTED",
          status: "SUCCESS",
          req,
          metadata: { emailMasked: `${normalizedEmail[0]}***@${normalizedEmail.split("@")[1]}` }
        });

        // Safe development mode handling (never exposed in production)
        if (process.env.NODE_ENV !== "production") {
          return res.status(200).json({
            ...GENERIC_RESPONSE,
            devResetToken: rawToken,
            devDisclaimer: "[DEVELOPMENT SIMULATION ONLY]: In production, this token is dispatched solely via SMTP email."
          });
        }
      } else {
        await recordSecurityEvent({
          userEmail: normalizedEmail,
          eventType: "PASSWORD_RESET_REQUESTED",
          status: "WARNING",
          req,
          metadata: { reason: "Email not found" }
        });
      }

      return res.status(200).json(GENERIC_RESPONSE);
    }

    res.status(200).json(GENERIC_RESPONSE);
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/auth/reset-password
 * @desc    Reset password using single-use cryptographic token, invalidating all sessions
 * @access  Public
 */
router.post("/reset-password", passwordResetRateLimiter, async (req, res, next) => {
  try {
    const { token, newPassword, confirmPassword } = req.body;

    if (!token || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        error: {
          message: "Reset token, new password, and confirmation are required.",
          statusCode: 400
        },
        timestamp: new Date().toISOString()
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        error: {
          message: "New password and confirm password do not match.",
          statusCode: 400,
          field: "confirmPassword"
        },
        timestamp: new Date().toISOString()
      });
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return res.status(400).json({
        success: false,
        error: {
          message: strength.message,
          statusCode: 400,
          field: "newPassword"
        },
        timestamp: new Date().toISOString()
      });
    }

    if (isDbConnected()) {
      const hashedToken = hashToken(token);
      const resetRecord = await PasswordReset.findOne({
        tokenHash: hashedToken,
        used: false,
        expiresAt: { $gt: new Date() }
      });

      if (!resetRecord) {
        return res.status(400).json({
          success: false,
          error: {
            message: "Invalid, expired, or already used password reset token. Please request a new link.",
            statusCode: 400
          },
          timestamp: new Date().toISOString()
        });
      }

      const user = await User.findById(resetRecord.user).select("+password");
      if (!user) {
        return res.status(404).json({
          success: false,
          error: { message: "Associated customer account no longer exists.", statusCode: 404 }
        });
      }

      // Prevent reusing same password
      const isSamePassword = await user.comparePassword(newPassword);
      if (isSamePassword) {
        return res.status(400).json({
          success: false,
          error: {
            message: "New password cannot be identical to your previous password.",
            statusCode: 400,
            field: "newPassword"
          },
          timestamp: new Date().toISOString()
        });
      }

      // Mark token as used immediately (single-use enforcement)
      resetRecord.used = true;
      resetRecord.usedAt = new Date();
      await resetRecord.save();

      // Update password & reset attempt counter
      user.password = newPassword;
      user.lastPasswordChange = new Date();
      user.failedLoginAttempts = 0;
      user.lockUntil = null;
      await user.save();

      // Invalidate all existing sessions
      await Session.updateMany(
        { user: user._id, status: "active" },
        { $set: { status: "revoked", revokedAt: new Date() } }
      );

      await recordSecurityEvent({
        user,
        eventType: "PASSWORD_RESET_COMPLETED",
        status: "SUCCESS",
        req,
        metadata: { tokenUsedAt: resetRecord.usedAt }
      });

      return res.status(200).json({
        success: true,
        message: "Your password has been reset successfully. Please sign in with your new credentials.",
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      message: "Password reset completed (Demo mode).",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/auth/sessions
 * @desc    View all active device sessions for authenticated user
 * @access  Private
 */
router.get("/sessions", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id || req.user._id;

    if (isDbConnected()) {
      const sessions = await Session.find({
        user: userId,
        status: "active",
        expiresAt: { $gt: new Date() }
      }).sort({ lastActiveAt: -1 });

      const currentSessionId = req.sessionId || null;

      const formatted = sessions.map((s) => ({
        id: s._id,
        sessionId: s.sessionIdentifier,
        device: s.device,
        ipAddress: s.ipAddress,
        createdAt: s.createdAt,
        lastActiveAt: s.lastActiveAt,
        expiresAt: s.expiresAt,
        status: s.status,
        isCurrent: Boolean(currentSessionId && s.sessionIdentifier === currentSessionId)
      }));

      return res.status(200).json({
        success: true,
        data: formatted,
        count: formatted.length,
        currentSessionId,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      data: [
        {
          id: "DEMO-SES-1",
          sessionId: "SES-DEMO-CURRENT",
          device: { browser: "Chrome", os: "Windows", deviceType: "Desktop" },
          ipAddress: "127.0.0.1",
          createdAt: new Date().toISOString(),
          lastActiveAt: new Date().toISOString(),
          status: "active",
          isCurrent: true
        }
      ],
      count: 1,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/auth/sessions/:sessionId
 * @desc    Revoke an individual session
 * @access  Private
 */
router.delete("/sessions/:sessionId", requireAuth, async (req, res, next) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user.id || req.user._id;

    if (isDbConnected()) {
      const session = await Session.findOne({
        sessionIdentifier: sessionId,
        user: userId
      });

      if (!session) {
        return res.status(404).json({
          success: false,
          error: { message: "Session not found or already revoked.", statusCode: 404 }
        });
      }

      session.status = "revoked";
      session.revokedAt = new Date();
      await session.save();

      await recordSecurityEvent({
        user: req.user,
        eventType: "SESSION_REVOKED",
        status: "SUCCESS",
        req,
        metadata: { revokedSessionId: sessionId }
      });

      return res.status(200).json({
        success: true,
        message: "Session successfully revoked.",
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      message: "Session revoked (Demo mode).",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/auth/logout-all
 * @desc    Revoke all sessions except (or including) current session
 * @access  Private
 */
router.post("/logout-all", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id || req.user._id;
    const { keepCurrent = true } = req.body;

    if (isDbConnected()) {
      const filter = { user: userId, status: "active" };
      if (keepCurrent && req.sessionId) {
        filter.sessionIdentifier = { $ne: req.sessionId };
      }

      const result = await Session.updateMany(filter, {
        $set: { status: "revoked", revokedAt: new Date() }
      });

      await recordSecurityEvent({
        user: req.user,
        eventType: "LOGOUT_ALL",
        status: "SUCCESS",
        req,
        metadata: { revokedCount: result.modifiedCount, keptCurrent: Boolean(keepCurrent) }
      });

      return res.status(200).json({
        success: true,
        message: `Successfully revoked ${result.modifiedCount} other active session(s).`,
        revokedCount: result.modifiedCount,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      message: "All other sessions revoked (Demo mode).",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/auth/logout
 * @desc    Revoke current session and record logout event
 * @access  Private
 */
router.post("/logout", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user.id || req.user._id;

    if (isDbConnected() && req.sessionId) {
      await Session.updateOne(
        { sessionIdentifier: req.sessionId, user: userId },
        { $set: { status: "revoked", revokedAt: new Date() } }
      );
    }

    await recordSecurityEvent({
      user: req.user,
      eventType: "LOGOUT",
      status: "SUCCESS",
      req,
      metadata: { sessionId: req.sessionId || null }
    });

    res.status(200).json({
      success: true,
      message: "Successfully signed out.",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/auth/me
 * @desc    Retrieve currently authenticated user profile
 * @access  Private (Bearer JWT)
 */
router.get("/me", requireAuth, (req, res) => {
  res.status(200).json({
    success: true,
    message: "Authenticated customer session verified.",
    data: req.user,
    sessionId: req.sessionId || null,
    timestamp: new Date().toISOString()
  });
});

export default router;
