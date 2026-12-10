import mongoose from "mongoose";
import bcrypt from "bcryptjs";

/**
 * NexBank – Mongoose Customer User Schema
 * Demonstrates:
 * - Mongoose Schema definition & strict types
 * - Field-level validations (required, minlength, maxlength, regex match)
 * - Mongoose pre-save middleware hook for bcrypt password hashing
 * - Document instance methods (comparePassword)
 * - toJSON transformation to exclude password & internal fields
 */
const UserSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      minlength: [2, "Full name must be at least 2 characters"],
      maxlength: [100, "Full name cannot exceed 100 characters"]
    },
    email: {
      type: String,
      required: [true, "Email address is required"],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid email address"]
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be at least 6 characters long"],
      select: false // Never returned in default queries
    },
    mobile: {
      type: String,
      trim: true,
      default: ""
    },
    accountNumber: {
      type: String,
      required: [true, "Account number is required"],
      unique: true,
      uppercase: true
    },
    accountType: {
      type: String,
      enum: {
        values: ["Savings Account", "Current Account", "Checking Account", "Premier Checking Account"],
        message: "Invalid account type"
      },
      default: "Savings Account"
    },
    accountStatus: {
      type: String,
      enum: {
        values: ["Active", "Deactivated", "Suspended"],
        message: "Invalid account status"
      },
      default: "Active"
    },
    balance: {
      type: Number,
      default: 84250.75,
      min: [0, "Account balance cannot be negative"]
    },
    importLedgerRevision: {
      type: Number,
      default: 0,
      select: false
    },
    currency: {
      type: String,
      default: "INR"
    },
    avatar: {
      type: String,
      default: "NX"
    },
    role: {
      type: String,
      enum: ["customer", "admin"],
      default: "customer",
      index: true
    },
    failedLoginAttempts: {
      type: Number,
      default: 0
    },
    lockUntil: {
      type: Date,
      default: null
    },
    lastPasswordChange: {
      type: Date,
      default: Date.now
    },
    lastLoginAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform: function (doc, ret) {
        ret.id = ret._id ? ret._id.toString() : ret.id;
        delete ret.password;
        delete ret.__v;
        return ret;
      }
    }
  }
);

// Mongoose Pre-Save Hook: Automatically hash password with bcrypt when modified

UserSchema.pre("save", async function () {
  if (!this.isModified("password")) return;

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Instance Method: Compare candidate password with stored bcrypt hash
UserSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) return false;
  return bcrypt.compare(candidatePassword, this.password);
};

// Instance Method: Check if account is temporarily locked
UserSchema.methods.isLocked = function () {
  return Boolean(this.lockUntil && this.lockUntil > Date.now());
};

// Instance Method: Increment failed login attempts & lock account if >= 5
UserSchema.methods.incrementLoginAttempts = async function () {
  // If a previous lock has expired, restart attempt counter at 1
  if (this.lockUntil && this.lockUntil < Date.now()) {
    return this.updateOne({
      $set: { failedLoginAttempts: 1 },
      $unset: { lockUntil: 1 }
    });
  }

  const updates = { $inc: { failedLoginAttempts: 1 } };
  // Lock account after 5 consecutive failed attempts for 15 minutes
  if (this.failedLoginAttempts + 1 >= 5) {
    updates.$set = { lockUntil: new Date(Date.now() + 15 * 60 * 1000) };
  }
  return this.updateOne(updates);
};

// Instance Method: Reset failed login attempts upon successful login
UserSchema.methods.resetLoginAttempts = async function () {
  return this.updateOne({
    $set: { failedLoginAttempts: 0 },
    $unset: { lockUntil: 1 }
  });
};

export const User = mongoose.models.User || mongoose.model("User", UserSchema);
export default User;
