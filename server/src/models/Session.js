import mongoose from "mongoose";

const sessionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    sessionIdentifier: {
      type: String,
      required: true,
      unique: true,
      index: true
    },
    tokenHash: {
      type: String,
      default: ""
    },
    device: {
      browser: { type: String, default: "Browser" },
      os: { type: String, default: "Operating System" },
      deviceType: { type: String, default: "Desktop" },
      userAgent: { type: String, default: "" }
    },
    ipAddress: {
      type: String,
      default: "127.0.0.1"
    },
    status: {
      type: String,
      enum: ["active", "revoked", "expired"],
      default: "active",
      index: true
    },
    lastActiveAt: {
      type: Date,
      default: Date.now,
      index: true
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    },
    revokedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: function (doc, ret) {
        ret.id = ret._id ? ret._id.toString() : ret.id;
        delete ret.__v;
        delete ret.tokenHash;
        return ret;
      }
    }
  }
);

// Auto-expire session if past expiresAt
sessionSchema.methods.isValid = function () {
  if (this.status !== "active") return false;
  if (this.expiresAt && this.expiresAt < Date.now()) return false;
  return true;
};

export const Session = mongoose.models.Session || mongoose.model("Session", sessionSchema);
export default Session;
