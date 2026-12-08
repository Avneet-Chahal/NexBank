import mongoose from "mongoose";

const recurringPaymentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      default: null
    },
    accountNumber: {
      type: String,
      default: ""
    },
    card: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Card",
      default: null
    },
    name: {
      type: String,
      required: [true, "Subscription or merchant name is required"],
      trim: true
    },
    category: {
      type: String,
      default: "Subscriptions",
      trim: true
    },
    amount: {
      type: Number,
      required: [true, "Subscription amount is required"],
      min: [1, "Amount must be at least 1"]
    },
    frequency: {
      type: String,
      enum: ["Daily", "Weekly", "Monthly", "Quarterly", "Yearly"],
      default: "Monthly"
    },
    nextDueDate: {
      type: Date,
      required: [true, "Next due date is required"]
    },
    lastPaidDate: {
      type: Date,
      default: null
    },
    status: {
      type: String,
      enum: ["Active", "Paused", "Cancelled"],
      default: "Active",
      index: true
    },
    paymentMethod: {
      type: String,
      default: "Debit Card"
    },
    autoReminder: {
      type: Boolean,
      default: true
    },
    reminderDaysBefore: {
      type: Number,
      default: 3
    },
    academicDisclaimer: {
      type: String,
      default: "Expense tracking and reminder records only. NexBank will not perform unauthorized real-money debits."
    },
    history: [
      {
        date: { type: Date, default: Date.now },
        amount: { type: Number, required: true },
        status: { type: String, enum: ["Recorded", "Paid", "Skipped"], default: "Paid" },
        reference: { type: String, default: () => `REC-${Date.now()}` }
      }
    ]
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

export const RecurringPayment =
  mongoose.models.RecurringPayment || mongoose.model("RecurringPayment", recurringPaymentSchema);
export default RecurringPayment;
