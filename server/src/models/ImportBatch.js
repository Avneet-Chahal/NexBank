import mongoose from "mongoose";

/**
 * NexBank Phase 7 – ImportBatch Model
 * Tracks imported bank statement files, parsed statistics, duplicate counts,
 * and allows isolated, non-destructive batch reversals.
 */
const importBatchSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Import batch must belong to an authenticated customer"],
      index: true
    },
    account: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Account",
      required: [true, "Import batch must target a valid account"],
      index: true
    },
    accountNumber: {
      type: String,
      trim: true,
      default: ""
    },
    institutionName: {
      type: String,
      trim: true,
      default: "External Institution"
    },
    filename: {
      type: String,
      required: [true, "Import filename is required"],
      trim: true
    },
    fileSize: {
      type: Number,
      default: 0
    },
    importDate: {
      type: Date,
      default: Date.now,
      index: true
    },
    status: {
      type: String,
      enum: ["Completed", "completed", "Partial", "partial", "Failed", "failed", "Reverted", "reverted"],
      default: "completed",
      index: true
    },
    totalRowsParsed: {
      type: Number,
      default: 0
    },
    successfulRecordsCount: {
      type: Number,
      default: 0
    },
    duplicateRecordsCount: {
      type: Number,
      default: 0
    },
    failedRecordsCount: {
      type: Number,
      default: 0
    },
    totalDebitAmount: {
      type: Number,
      default: 0
    },
    totalCreditAmount: {
      type: Number,
      default: 0
    },
    columnMapping: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    },
    rawHeaders: {
      type: [String],
      default: []
    },
    dateRange: {
      start: { type: Date, default: null },
      end: { type: Date, default: null }
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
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

export const ImportBatch =
  mongoose.models.ImportBatch || mongoose.model("ImportBatch", importBatchSchema);
export default ImportBatch;
