//Displays Notification
import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    message: {
      type: String,
      required: true,
      trim: true
    },
    eventId: {
      type: String,
      trim: true
    },
    type: {
      type: String,
      enum: ["activity", "budget_warning", "bill_reminder", "security", "goal_reminder", "transaction"],
      default: "activity"
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true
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

notificationSchema.index(
  { user: 1, eventId: 1 },
  { unique: true, partialFilterExpression: { eventId: { $type: "string" } } }
);

export const Notification =
  mongoose.models.Notification || mongoose.model("Notification", notificationSchema);
export default Notification;
