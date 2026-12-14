import mongoose from "mongoose";

/**
 * NexBank Phase 8 – NexAIMessage Schema
 * Stores conversational interactions between authenticated customers and NexAI,
 * along with verified financial computation snapshots and data source attribution.
 */
const nexAiMessageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Message must reference an authenticated user"],
      index: true
    },
    conversationId: {
      type: String,
      default: () => `CONV-${Date.now().toString(36)}-${Math.floor(1000 + Math.random() * 9000)}`,
      index: true
    },
    card: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Card",
      default: null,
      index: true
    },
    role: {
      type: String,
      enum: ["user", "assistant", "system"],
      required: true
    },
    content: {
      type: String,
      required: [true, "Message content is required"],
      trim: true
    },
    queryType: {
      type: String,
      enum: [
        "TOP_SPENDING_CATEGORIES",
        "MONTH_OVER_MONTH_COMPARISON",
        "INCOME_SUMMARY",
        "SAVINGS_RATE",
        "CATEGORY_INCREASE",
        "RECURRING_COMMITMENTS",
        "SAVINGS_GOAL_ADVICE",
        "BUDGET_UTILIZATION",
        "FINANCIAL_HEALTH_SUMMARY",
        "WHAT_IF_SCENARIO",
        "ACCOUNT_BALANCE_SUMMARY",
        "RECENT_TRANSACTIONS",
        "WEBSITE_GUIDANCE",
        "GENERAL_FINANCIAL_HELP",
        "UNKNOWN_QUERY"
      ],
      default: "GENERAL_FINANCIAL_HELP"
    },
    // Authoritative verified calculation snapshot (never fabricated by LLM)
    financialData: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    sources: [
      {
        type: String,
        enum: [
          "NexBank Simulated",
          "Statement Import",
          "Manual External Account",
          "Budgets & Goals",
          "Recurring Subscriptions",
          "NexBank Website Navigation"
        ]
      }
    ],
    followUps: [
      {
        type: String,
        trim: true
      }
    ],
    provider: {
      type: String,
      default: "rule-based"
    },
    isLiveLLM: {
      type: Boolean,
      default: false
    },
    feedback: {
      type: String,
      enum: ["helpful", "unhelpful", null],
      default: null
    }
  },
  {
    timestamps: true
  }
);

// Index for efficient chronological retrieval per user
nexAiMessageSchema.index({ user: 1, createdAt: 1 });

export const NexAIMessage =
  mongoose.models.NexAIMessage || mongoose.model("NexAIMessage", nexAiMessageSchema);

export default NexAIMessage;
