// Displays Expenses and Limits
import mongoose from "mongoose";

const cardSchema = new mongoose.Schema(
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
      default: null,
      index: true
    },
    accountNumber: {
      type: String,
      default: "NB8577145",
      trim: true
    },
    cardNumber: {
      type: String,
      required: true,
      default: "4501 8820 9104 9104"
    },
    cardHolder: {
      type: String,
      default: "Demo Customer"
    },
    nickname: {
      type: String,
      default: "Primary Virtual Card",
      trim: true
    },
    expiryDate: {
      type: String,
      default: "08/29"
    },
    cvv: {
      type: String,
      default: "842"
    },
    cardType: {
      type: String,
      default: "Visa Infinite Virtual"
    },
    isVirtual: {
      type: Boolean,
      default: true
    },
    isPrimary: {
      type: Boolean,
      default: false
    },
    status: {
      type: String,
      enum: ["Active", "Frozen", "Blocked", "Inactive"],
      default: "Active",
      index: true
    },
    isFrozen: {
      type: Boolean,
      default: false
    },
    monthlyLimit: {
      type: Number,
      default: 50000,
      min: 1000
    },
    limits: {
      atmLimit: { type: Number, default: 25000, min: 0 },
      posLimit: { type: Number, default: 50000, min: 0 },
      onlineLimit: { type: Number, default: 75000, min: 0 },
      contactlessLimit: { type: Number, default: 5000, min: 0 },
      dailyLimit: { type: Number, default: 100000, min: 0 }
    },
    channels: {
      onlineTransactionsEnabled: { type: Boolean, default: true },
      contactlessEnabled: { type: Boolean, default: true },
      atmWithdrawalsEnabled: { type: Boolean, default: true },
      posTransactionsEnabled: { type: Boolean, default: true },
      internationalEnabled: { type: Boolean, default: false }
    },
    // Top-level aliases for backwards compatibility with v2 tests
    contactlessEnabled: {
      type: Boolean,
      default: true
    },
    internationalEnabled: {
      type: Boolean,
      default: false
    },
    onlineTransactionsEnabled: {
      type: Boolean,
      default: true
    },
    security: {
      isBlocked: { type: Boolean, default: false },
      blockReason: { type: String, default: null },
      blockedAt: { type: Date, default: null },
      reports: [
        {
          reportId: { type: String, default: () => `RPT-${Date.now()}` },
          type: { type: String, enum: ["Lost", "Stolen", "Suspicious Activity", "Card Damage", "Other"], required: true },
          description: { type: String, default: "" },
          reportedAt: { type: Date, default: Date.now },
          status: { type: String, enum: ["Investigating", "Resolved", "Card Blocked"], default: "Card Blocked" }
        }
      ]
    },
    academicDisclaimer: {
      type: String,
      default: "Simulated debit card for educational and prototyping purposes only. Real payment card details are never stored."
    }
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

// Virtual masked card number (e.g., •••• •••• •••• 9104)
cardSchema.virtual("maskedNumber").get(function () {
  if (!this.cardNumber) return "•••• •••• •••• ••••";
  const cleaned = this.cardNumber.replace(/\s+/g, "");
  const last4 = cleaned.slice(-4);
  return `•••• •••• •••• ${last4}`;
});

// Drop legacy unique index on user if it exists in MongoDB
export const Card = mongoose.models.Card || mongoose.model("Card", cardSchema);

// Safe index drop helper (executed lazily)
if (mongoose.connection && mongoose.connection.readyState === 1) {
  Card.collection.dropIndex("user_1").catch(() => {});
}

export default Card;
