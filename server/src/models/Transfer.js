import mongoose from "mongoose";

/**
 * NexBank – Mongoose Transfer Schema
 * 
 * Records authoritative double-entry fund transfer events:
 * - Links sender and recipient accounts (ref: "User")
 * - Generates Unique Transaction References (UTR)
 * - Tracks idempotency keys to strictly prevent duplicate processing
 * - Records linked debit and credit Transaction documents
 */
const TransferSchema = new mongoose.Schema(
  {
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Transfer must originate from an authenticated customer"],
      index: true
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true
    },
    transferId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    type: {
      type: String,
      enum: {
        values: ["Internal", "Own Account", "External Simulation"],
        message: "Transfer type must be Internal, Own Account, or External Simulation"
      },
      required: true
    },
    sourceAccount: {
      type: String,
      required: [true, "Source account number is required"],
      trim: true
    },
    card: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Card",
      default: null,
      index: true
    },
    destinationAccount: {
      type: String,
      required: [true, "Destination account number is required"],
      trim: true
    },
    recipientName: {
      type: String,
      required: [true, "Recipient name is required"],
      trim: true
    },
    bankName: {
      type: String,
      trim: true,
      default: "NexBank"
    },
    ifsc: {
      type: String,
      trim: true,
      uppercase: true,
      default: "NXBK0001001"
    },
    amount: {
      type: Number,
      required: [true, "Transfer amount is required"],
      min: [1, "Transfer amount must be at least ₹1.00"],
      max: [500000, "Single transfer threshold limit is ₹5,00,000"]
    },
    fee: {
      type: Number,
      default: 0
    },
    totalDebited: {
      type: Number,
      required: true
    },
    remarks: {
      type: String,
      trim: true,
      default: ""
    },
    utr: {
      type: String,
      trim: true,
      default: ""
    },
    status: {
      type: String,
      enum: {
        values: ["Completed", "Failed", "Pending", "Reversed"],
        message: "Status must be Completed, Failed, Pending, or Reversed"
      },
      default: "Completed"
    },
    failureReason: {
      type: String,
      default: null
    },
    idempotencyKey: {
      type: String,
      trim: true,
      index: true,
      sparse: true
    },
    debitTransaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Transaction",
      default: null
    },
    creditTransaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Transaction",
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

export const Transfer = mongoose.models.Transfer || mongoose.model("Transfer", TransferSchema);
export default Transfer;
