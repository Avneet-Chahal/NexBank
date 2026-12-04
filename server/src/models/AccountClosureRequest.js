import mongoose from "mongoose";

/**
 * NexBank – Mongoose Account Closure Request Schema
 * Records and tracks account closure requests under educational simulation.
 * Preserves all underlying transaction history without deletion.
 */
const accountClosureRequestSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Closure request must reference an authenticated user"],
      index: true
    },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: [true, "Closure request must reference a specific account"],
      index: true
    },
    accountNumber: {
      type: String,
      required: true,
      trim: true,
      uppercase: true
    },
    requestId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true
    },
    reason: {
      type: String,
      required: [true, "A reason for account closure is required"],
      minlength: [5, "Reason must be at least 5 characters"],
      trim: true
    },
    transferRemainingBalanceTo: {
      type: String,
      trim: true,
      default: ""
    },
    status: {
      type: String,
      enum: ["Pending", "Under Review", "Approved", "Rejected"],
      default: "Pending",
      index: true
    },
    settledBalance: {
      type: Number,
      default: 0
    },
    rejectionReason: {
      type: String,
      trim: true,
      default: ""
    },
    adminRemarks: {
      type: String,
      trim: true,
      default: ""
    },
    academicDisclaimer: {
      type: String,
      default: "EDUCATIONAL SIMULATION: Account closure requested under academic review. Historical transaction records remain preserved."
    },
    reviewedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret) {
        ret.id = ret._id ? ret._id.toString() : ret.id;
        delete ret.__v;
        return ret;
      }
    }
  }
);

export const AccountClosureRequest =
  mongoose.models.AccountClosureRequest ||
  mongoose.model("AccountClosureRequest", accountClosureRequestSchema);
export default AccountClosureRequest;
