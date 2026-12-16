import mongoose from "mongoose";

/**
 * NexBank – Mongoose Account Opening Application Schema
 * Records and tracks applications for additional customer accounts under educational simulation.
 */
const accountApplicationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Application must belong to an authenticated customer"],
      index: true
    },
    applicationId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true
    },
    accountType: {
      type: String,
      enum: ["Savings Account", "Current Account", "Salary Account"],
      required: [true, "Account type is required"]
    },
    initialDeposit: {
      type: Number,
      default: 1000,
      min: [500, "Minimum initial deposit is ₹500"]
    },
    sourceOfFunds: {
      type: String,
      enum: ["Salary", "Business", "Savings", "Investments", "Other"],
      default: "Salary"
    },
    occupation: {
      type: String,
      required: [true, "Occupation is required"],
      trim: true
    },
    annualIncomeRange: {
      type: String,
      default: "₹5L - ₹10L"
    },
    purpose: {
      type: String,
      trim: true,
      default: "Personal Savings & Everyday Banking"
    },
    branch: {
      type: String,
      default: "Connaught Place Flagship Branch, New Delhi [SIMULATED]"
    },
    status: {
      type: String,
      enum: ["Pending", "Under Review", "Approved", "Rejected"],
      default: "Pending",
      index: true
    },
    academicDisclaimer: {
      type: String,
      default: "EDUCATIONAL SIMULATION: Account application submitted for academic workflow review. Does not constitute official KYC or statutory bank account opening."
    },
    adminRemarks: {
      type: String,
      trim: true,
      default: ""
    },
    reviewedBy: {
      type: String,
      default: ""
    },
    reviewedAt: {
      type: Date,
      default: null
    },
    resultingAccountNumber: {
      type: String,
      default: ""
    },
    resultingAccountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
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

export const AccountApplication =
  mongoose.models.AccountApplication ||
  mongoose.model("AccountApplication", accountApplicationSchema);
export default AccountApplication;
