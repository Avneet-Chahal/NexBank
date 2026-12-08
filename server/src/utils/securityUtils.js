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
