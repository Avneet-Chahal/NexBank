import crypto from "crypto";
import SecurityLog from "../models/SecurityLog.js";
import { isDbConnected } from "../config/db.js";

/**
 * Extract browser and operating system from User-Agent string
 */
export function parseUserAgent(uaString = "") {
  const ua = String(uaString || "");

  let browser = "Chrome";
  if (ua.includes("Firefox")) browser = "Firefox";
  else if (ua.includes("Edg")) browser = "Microsoft Edge";
  else if (ua.includes("Safari") && !ua.includes("Chrome")) browser = "Safari";
  else if (ua.includes("Opera") || ua.includes("OPR")) browser = "Opera";
  else if (ua.includes("Postman") || ua.includes("node-fetch") || ua.includes("axios")) browser = "API Client";

  let os = "Windows";
  if (ua.includes("Macintosh") || ua.includes("Mac OS")) os = "macOS";
  else if (ua.includes("Linux") && !ua.includes("Android")) os = "Linux";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";

  let deviceType = "Desktop";
  if (ua.includes("Mobile") || ua.includes("Android") || ua.includes("iPhone")) {
    deviceType = "Mobile";
  } else if (ua.includes("iPad") || ua.includes("Tablet")) {
    deviceType = "Tablet";
  }

  return { browser, os, deviceType, userAgent: ua.slice(0, 200) };
}

/**
 * Extract client IP address safely
 */
export function getClientIp(req) {
  if (!req) return "127.0.0.1";
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket?.remoteAddress || req.ip || "127.0.0.1";
}

/**
 * Validate password complexity:
 * - At least 8 characters
 * - Uppercase, lowercase, digit, special symbol
 */
export function validatePasswordStrength(password) {
  if (!password || typeof password !== "string") {
    return { valid: false, message: "Password is required." };
  }
  if (password.length < 8) {
    return { valid: false, message: "Password must be at least 8 characters long." };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, message: "Password must contain at least one uppercase letter (A-Z)." };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, message: "Password must contain at least one lowercase letter (a-z)." };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, message: "Password must contain at least one number (0-9)." };
  }
  if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password)) {
    return { valid: false, message: "Password must contain at least one special character (e.g. !@#$%^&*)." };
  }
  return { valid: true };
}

/**
 * Generate cryptographically secure random token (64 hex characters)
 */
export function generateSecureToken() {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * SHA-256 hash a token for safe storage in MongoDB
 */
export function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

/**
 * Generates a cryptographically secure 6-digit numeric OTP
 */
export function generateNumericOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Computes HMAC-SHA256 hash of an OTP bound to its challengeId using server-side secret
 */
export function hashOtp(otp, challengeId) {
  const secret = process.env.OTP_HASH_SECRET || process.env.JWT_SECRET || "nexbank_otp_fallback_secret";
  return crypto
    .createHmac("sha256", secret)
    .update(`${String(challengeId)}:${String(otp)}`)
    .digest("hex");
}

/**
 * Constant-time verification of an OTP against a stored HMAC-SHA256 hash
 */
export function verifyOtpHash(otp, challengeId, storedHash) {
  if (!otp || !challengeId || !storedHash) return false;
  const candidate = hashOtp(otp, challengeId);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(String(storedHash), "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Masks an email address for safe UI display (e.g. "ad***@nexbank.com")
 */
export function maskEmail(email = "") {
  const clean = String(email || "").trim();
  const atIndex = clean.indexOf("@");
  if (atIndex <= 1) return clean;
  const local = clean.slice(0, atIndex);
  const domain = clean.slice(atIndex);
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"*".repeat(Math.max(3, local.length - visible.length))}${domain}`;
}

/**
 * Helper to record security audit logs asynchronously without crashing primary flow
 */
export async function recordSecurityEvent({
  user = null,
  userEmail = "",
  eventType,
  status = "SUCCESS",
  req = null,
  metadata = {}
}) {
  try {
    if (!isDbConnected()) return null;

    const ipAddress = req ? getClientIp(req) : "127.0.0.1";
    const userAgent = req ? req.headers["user-agent"] || "" : "";
    const email = userEmail || (user && user.email) || "";
    const userId = user && (user._id || user.id) ? (user._id || user.id) : null;

    return await SecurityLog.create({
      user: userId,
      userEmail: email,
      eventType,
      status,
      ipAddress,
      userAgent: userAgent.slice(0, 250),
      metadata,
      timestamp: new Date()
    });
  } catch (err) {
    console.warn("Security event logging error (non-fatal):", err.message);
    return null;
  }
}
