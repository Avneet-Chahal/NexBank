import mongoose from "mongoose";

const securityLogSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true
    },
    userEmail: {
      type: String,
      default: "",
      trim: true,
      index: true
    },
    eventType: {
      type: String,
      required: true,
      enum: [
        "LOGIN_SUCCESS",
        "LOGIN_FAILED",
        "LOGOUT",
        "PASSWORD_CHANGED",
        "PASSWORD_RESET_REQUESTED",
        "PASSWORD_RESET_COMPLETED",
        "SESSION_CREATED",
        "SESSION_REVOKED",
        "LOGOUT_ALL",
        "ACCOUNT_LOCKED",
        "ACCOUNT_UNLOCKED",
        "CARD_FROZEN",
        "CARD_BLOCKED",
        "SENSITIVE_ACTION_VERIFIED",
        "ADMIN_ACTION",
        "PROMPT_INJECTION_BLOCKED",
        "REGISTRATION_EMAIL_SENT",
        "REGISTRATION_EMAIL_FAILED",
        "LOGIN_OTP_REQUESTED",
        "LOGIN_OTP_SENT",
        "LOGIN_OTP_FAILED",
        "LOGIN_OTP_EXPIRED",
        "LOGIN_OTP_VERIFIED",
        "LOGIN_OTP_RESENT"
      ],
      index: true
    },
    status: {
      type: String,
      enum: ["SUCCESS", "FAILED", "WARNING"],
      default: "SUCCESS",
      index: true
    },
    ipAddress: {
      type: String,
      default: "127.0.0.1"
    },
    userAgent: {
      type: String,
      default: ""
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true
    }
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: function (doc, ret) {
        ret.id = ret._id ? ret._id.toString() : ret.id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

export const SecurityLog =
  mongoose.models.SecurityLog || mongoose.model("SecurityLog", securityLogSchema);
export default SecurityLog;
