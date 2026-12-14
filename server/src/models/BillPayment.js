import mongoose from "mongoose";

/**
 * NexBank – Mongoose BillPayment Schema
 * 
 * Records utility bill payments across:
 * - Electricity, Water, Gas, Broadband, and Mobile Recharge
 * - Associates payment with the authenticated customer (ref: "User")
 * - Stores consumer references, bill numbers, and ledger transaction links
 */
const BillPaymentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Bill payment must be associated with an authenticated customer"],
      index: true
    },
    paymentId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    category: {
      type: String,
      required: [true, "Utility category is required"],
      enum: {
        values: ["Electricity", "Water", "Gas", "Broadband", "Mobile", "Mobile Recharge", "DTH", "DTH / Cable TV"],
        message: "Invalid utility category"
      }
    },
    billerName: {
      type: String,
      required: [true, "Biller provider name is required"],
      trim: true
    },
    consumerNumber: {
      type: String,
      required: [true, "Consumer or Account number is required"],
      trim: true
    },
    billNumber: {
      type: String,
      trim: true,
      default: ""
    },
    billingPeriod: {
      type: String,
      trim: true,
      default: ""
    },
    dueDate: {
      type: Date,
      default: Date.now
    },
    amount: {
      type: Number,
      required: [true, "Payment amount is required"],
      min: [1, "Bill payment amount must be at least ₹1.00"],
      max: [200000, "Maximum bill payment threshold is ₹2,00,000"]
    },
    paymentAccount: {
      type: String,
      required: [true, "Payment source account is required"],
      trim: true
    },
    card: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Card",
      default: null,
      index: true
    },
    status: {
      type: String,
      enum: {
        values: ["Paid", "Pending", "Failed"],
        message: "Status must be Paid, Pending, or Failed"
      },
      default: "Paid"
    },
    paymentMethod: {
      type: String,
      default: "NexBank Direct Debit"
    },
    transactionReference: {
      type: String,
      required: true,
      trim: true
    },
    transaction: {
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

export const BillPayment = mongoose.models.BillPayment || mongoose.model("BillPayment", BillPaymentSchema);
export default BillPayment;
