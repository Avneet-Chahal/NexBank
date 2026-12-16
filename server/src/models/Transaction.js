//Display Transaction History
import mongoose from "mongoose";

/**
 * NexBank – Mongoose Transaction Schema
 * Demonstrates:
 * - Schema definition with strict field types
 * - Mongoose Document Reference linking to User model (ref: "User")
 * - Field-level validations (required, min, max, enum)
 * - Automatic createdAt and updatedAt timestamps
 */
const TransactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Transaction must reference a valid customer account"],
      index: true
    },
    accountNumber: {
      type: String,
      trim: true,
      uppercase: true,
      index: true,
      default: ""
    },
    cardId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Card",
      default: null,
      index: true
    },
    channel: {
      type: String,
      enum: ["Online", "POS", "ATM", "Contactless", "Transfer", "BillPay", "Other"],
      default: "Online"
    },
    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
      default: () => `TXN-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
    },
    title: {
      type: String,
      required: [true, "Transaction title is required"],
      trim: true,
      minlength: [2, "Title must be at least 2 characters"],
      maxlength: [100, "Title cannot exceed 100 characters"]
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
      minlength: [2, "Category must be at least 2 characters"],
      maxlength: [50, "Category cannot exceed 50 characters"]
    },
    type: {
      type: String,
      required: [true, "Transaction type is required"],
      enum: {
        values: ["income", "expense", "debit", "credit"],
        message: "Type must be 'income', 'expense', 'debit', or 'credit'"
      },
      lowercase: true
    },
    amount: {
      type: Number,
      required: [true, "Transaction amount is required"],
      min: [0.01, "Amount must be a positive number greater than 0"],
      max: [10000000, "Amount exceeds maximum transaction threshold limit of ₹10,000,000"]
    },
    date: {
      type: Date,
      default: Date.now
    },
    status: {
      type: String,
      enum: {
        values: ["Completed", "Pending", "Cancelled", "Failed", "Reversed"],
        message: "Status must be 'Completed', 'Pending', 'Cancelled', 'Failed', or 'Reversed'"
      },
      default: "Completed"
    },
    paymentMethod: {
      type: String,
      trim: true,
      default: "Debit Card"
    },
    description: {
      type: String,
      trim: true,
      default: ""
    },
    isReversed: {
      type: Boolean,
      default: false,
      index: true
    },
    reversalReason: {
      type: String,
      default: null,
      trim: true
    },
    reversedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null
    },
    reversedAt: {
      type: Date,
      default: null
    },
    originalTransactionId: {
      type: String,
      default: null,
      trim: true
    },
    reversalTransactionId: {
      type: String,
      default: null,
      trim: true
    },
    // Phase 7: Financial Data Management & Statement Import fields
    sourceType: {
      type: String,
      enum: ["nexbank_simulated", "imported", "manual"],
      default: "nexbank_simulated",
      index: true
    },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      default: null,
      index: true
    },
    goal: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SavingsGoal",
      default: null,
      index: true
    },
    allocationType: {
      type: String,
      enum: ["savings_goal"],
      default: undefined,
      index: true
    },
    reference: {
      type: String,
      trim: true,
      default: undefined,
      unique: true,
      sparse: true
    },
    sourceReference: {
      type: String,
      trim: true,
      default: ""
    },
    merchant: {
      type: String,
      trim: true,
      default: ""
    },
    subcategory: {
      type: String,
      trim: true,
      default: ""
    },
    importBatch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ImportBatch",
      default: null,
      index: true
    },
    balanceAfter: {
      type: Number,
      default: null
    },
    hashFingerprint: {
      type: String,
      trim: true,
      default: "",
      index: true
    },
    rawRowData: {
      type: mongoose.Schema.Types.Mixed,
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

TransactionSchema.index({ user: 1, date: -1 });
TransactionSchema.index({ date: -1 });
TransactionSchema.index({ status: 1 });

export const Transaction = mongoose.models.Transaction || mongoose.model("Transaction", TransactionSchema);
export default Transaction;
