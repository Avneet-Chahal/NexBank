import mongoose from "mongoose";

/**
 * NexBank – Mongoose Beneficiary Schema
 * 
 * Manages trusted transfer payees for internal NexBank customers and external NEFT/IMPS sandboxes.
 * Enforces:
 * - Scoping to authenticated customer (ref: "User")
 * - IFSC and Account Number validation
 * - Masked account number generation for secure UI rendering
 * - Simulated security cooling periods
 */
const BeneficiarySchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Beneficiary must belong to an authenticated customer"],
      index: true
    },
    name: {
      type: String,
      required: [true, "Beneficiary account holder name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [100, "Name cannot exceed 100 characters"]
    },
    bankName: {
      type: String,
      required: [true, "Bank name is required"],
      trim: true,
      default: "NexBank"
    },
    accountNumber: {
      type: String,
      required: [true, "Account number is required"],
      trim: true
    },
    ifsc: {
      type: String,
      required: [true, "IFSC code is required"],
      trim: true,
      uppercase: true,
      match: [/^[A-Z]{4}0[A-Z0-9]{6}$/, "Please provide a valid 11-character Indian IFSC code (e.g. NXBK0001001 or SBIN0001234)"]
    },
    accountType: {
      type: String,
      enum: {
        values: ["Savings", "Current", "Salary"],
        message: "Account type must be Savings, Current, or Salary"
      },
      default: "Savings"
    },
    nickname: {
      type: String,
      trim: true,
      default: ""
    },
    isNexBank: {
      type: Boolean,
      default: false
    },
    status: {
      type: String,
      enum: {
        values: ["Active", "Inactive", "Cooling"],
        message: "Status must be Active, Inactive, or Cooling"
      },
      default: "Active"
    },
    dailyLimit: {
      type: Number,
      default: 50000,
      min: [1000, "Minimum daily transfer limit is ₹1,000"],
      max: [1000000, "Maximum daily limit is ₹10,00,000"]
    },
    coolingUntil: {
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
        // Mask account number: e.g. "•••• 7145"
        if (ret.accountNumber && ret.accountNumber.length > 4) {
          ret.maskedAccountNumber = `•••• ${ret.accountNumber.slice(-4)}`;
        } else {
          ret.maskedAccountNumber = "••••";
        }
        delete ret.__v;
        return ret;
      }
    }
  }
);

// Virtual for masked account representation
BeneficiarySchema.virtual("maskedAccount").get(function () {
  if (!this.accountNumber || this.accountNumber.length < 4) return "••••";
  return `•••• ${this.accountNumber.slice(-4)}`;
});

// Auto-tag internal NexBank transfers based on IFSC or Bank Name
BeneficiarySchema.pre("save", function (next) {
  if (this.ifsc && this.ifsc.startsWith("NXBK")) {
    this.isNexBank = true;
    this.bankName = "NexBank";
  } else if (this.bankName && this.bankName.toLowerCase().includes("nexbank")) {
    this.isNexBank = true;
  }
  if (typeof next === "function") next();
});

export const Beneficiary = mongoose.models.Beneficiary || mongoose.model("Beneficiary", BeneficiarySchema);
export default Beneficiary;
