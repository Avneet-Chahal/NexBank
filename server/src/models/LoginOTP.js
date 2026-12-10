import mongoose from "mongoose";

/**
 * NexBank – Two-Factor Authentication Login OTP Challenge Schema
 *
 * Security invariants:
 * - Never stores plaintext OTPs (only HMAC-SHA256 hash)
 * - 5-minute TTL index for automatic MongoDB cleanup
 * - Application-level expiration, attempt limits (max 5), resend cooldown (60s), and atomic consumption
 */
const loginOtpSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    challengeId: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    otpHash: {
      type: String,
      required: true
    },
    expiresAt: {
      type: Date,
      required: true,
      index: { expireAfterSeconds: 300 }
    },
    attempts: {
      type: Number,
      default: 0
    },
    resendCount: {
      type: Number,
      default: 0
    },
    lastSentAt: {
      type: Date,
      required: true,
      default: Date.now
    },
    verifiedAt: {
      type: Date,
      default: null
    },
    consumed: {
      type: Boolean,
      default: false,
      index: true
    },
    rememberMe: {
      type: Boolean,
      default: false
    },
    ipAddress: {
      type: String,
      default: "127.0.0.1"
    },
    userAgent: {
      type: String,
      default: ""
    }
  },
  {
    timestamps: true
  }
);

export const LoginOTP =
  mongoose.models.LoginOTP || mongoose.model("LoginOTP", loginOtpSchema);

export default LoginOTP;
