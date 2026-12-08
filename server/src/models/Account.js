import mongoose from "mongoose";

/**
 * NexBank – Mongoose Customer Account Schema
 * Supports multiple accounts per authenticated customer.
 */
const accountSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Account must belong to an authenticated customer"],
      index: true
    },
    accountNumber: {
      type: String,
      required: [true, "Account number is required"],
      unique: true,
      trim: true,
      uppercase: true,
      index: true
    },
    accountType: {
      type: String,
      enum: [
        "Savings Account",
        "Current Account",
        "Salary Account",
        "Checking Account",
        "Premier Checking Account",
        "Credit Card",
        "Loan Account",
        "Investment",
        "Other"
      ],
      default: "Savings Account"
    },
    nickname: {
      type: String,
      trim: true,
      default: ""
    },
    // Phase 7: External & Manual Account Tracking
    isExternal: {
      type: Boolean,
      default: false,
      index: true
    },
    institutionName: {
      type: String,
      trim: true,
      default: "NexBank"
    },
    isVerified: {
      type: Boolean,
      default: true
    },
    unverifiedDisclaimer: {
      type: String,
      default: ""
    },
    openingBalance: {
      type: Number,
      default: 0
    },
    openingDate: {
      type: Date,
      default: Date.now
    },
    externalBankLabel: {
      type: String,
      trim: true,
      default: ""
    },
    balance: {
      type: Number,
      default: 0,
      min: [0, "Account balance cannot be negative"]
    },
    ledgerRevision: {
      type: Number,
      default: 0
    },
    currency: {
      type: String,
      default: "INR"
    },
    accountStatus: {
      type: String,
      enum: ["Active", "Dormant", "Suspended", "Closed"],
      default: "Active",
      index: true
    },
    isPrimary: {
      type: Boolean,
      default: false,
      index: true
    },
    ifsc: {
      type: String,
      default: "NXBK0001001"
    },
    branchName: {
      type: String,
      default: "Connaught Place Flagship Branch, New Delhi [SIMULATED]"
    },
    branchCode: {
      type: String,
      default: "NXBK-DEL-01"
    },
    // Configurable simulated account limits
    limits: {
      perTransactionLimit: {
        type: Number,
        default: 50000,
        min: 1000,
        max: 500000
      },
      dailyTransferLimit: {
        type: Number,
        default: 100000,
        min: 5000,
        max: 1000000
      },
      dailyTransactionCount: {
        type: Number,
        default: 20,
        min: 1,
        max: 100
      }
    },
    // Account preferences
    preferences: {
      statementFrequency: {
        type: String,
        enum: ["Monthly", "Quarterly", "Annual"],
        default: "Monthly"
      },
      emailAlerts: {
        type: Boolean,
        default: true
      },
      smsAlerts: {
        type: Boolean,
        default: true
      },
      internationalTransfers: {
        type: Boolean,
        default: false
      }
    },
    closureReason: {
      type: String,
      trim: true,
      default: ""
    },
    closedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret) {
        ret.id = ret._id ? ret._id.toString() : ret.id;
        if (ret.accountNumber && ret.accountNumber.length > 4) {
          ret.maskedAccountNumber = `•••• ${ret.accountNumber.slice(-4)}`;
        } else {
          ret.maskedAccountNumber = ret.accountNumber;
        }
        delete ret.__v;
        return ret;
      }
    }
  }
);

// Virtual for masked account number
accountSchema.virtual("maskedNumber").get(function () {
  if (!this.accountNumber) return "";
  return `•••• ${this.accountNumber.slice(-4)}`;
});

export const Account =
  mongoose.models.Account || mongoose.model("Account", accountSchema);
export default Account;
