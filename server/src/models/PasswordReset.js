import mongoose from "mongoose";

const passwordResetSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    userEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true
    },
    tokenHash: {
      type: String,
      required: true,
      index: true
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    },
    used: {
      type: Boolean,
      default: false,
      index: true
    },
    usedAt: {
      type: Date,
      default: null
    },
    ipAddress: {
      type: String,
      default: "127.0.0.1"
    }
  },
  {
    timestamps: true
  }
);

export const PasswordReset =
  mongoose.models.PasswordReset || mongoose.model("PasswordReset", passwordResetSchema);
export default PasswordReset;
