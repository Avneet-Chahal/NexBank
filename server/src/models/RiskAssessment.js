import mongoose from "mongoose";

const detectionReasonSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      enum: [
        "amount_deviation",
        "frequency_24h_deviation",
        "frequency_7d_deviation",
        "unusual_transaction_time",
        "unusual_transaction_type",
        "unusual_transaction_class",
        "unusual_category"
      ],
      required: true
    },
    observed: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    baseline: {
      type: mongoose.Schema.Types.Mixed,
      required: true
    },
    deviation: {
      type: Number,
      required: true,
      min: 0
    },
    unit: {
      type: String,
      required: true
    },
    explanation: {
      type: String,
      trim: true,
      default: undefined
    }
  },
  { _id: false }
);

const riskAssessmentSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    transaction: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Transaction",
      required: true,
      index: true
    },
    transactionId: {
      type: String,
      required: true,
      trim: true
    },
    riskScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100
    },
    riskLevel: {
      type: String,
      enum: ["low", "medium", "high"],
      required: true
    },
    reasons: {
      type: [detectionReasonSchema],
      default: []
    },
    modelVersion: {
      type: String,
      required: true,
      trim: true
    },
    assessedAt: {
      type: Date,
      required: true,
      default: Date.now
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

riskAssessmentSchema.index(
  { user: 1, transaction: 1, modelVersion: 1 },
  { unique: true, name: "unique_user_transaction_model_assessment" }
);
riskAssessmentSchema.index({ user: 1, assessedAt: -1 });

export const RiskAssessment =
  mongoose.models.RiskAssessment || mongoose.model("RiskAssessment", riskAssessmentSchema);
export default RiskAssessment;
