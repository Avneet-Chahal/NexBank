import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { connectDB, disconnectDB } from "../config/db.js";
import User from "../models/User.js";
import Session from "../models/Session.js";
import { validatePasswordStrength } from "../utils/securityUtils.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

/**
 * NexBank – Secure One-Time Admin Provisioning & Safe Migration Script
 *
 * Usage:
 *   $env:ADMIN_SEED_PASSWORD="YourStrongPassword@123"
 *   node src/scripts/seedAdmin.js
 *
 * Behavior:
 * - Reads target admin email from INITIAL_ADMIN_EMAIL or BREVO_SENDER_EMAIL.
 * - Validates both match if both are set.
 * - If an older demo admin account exists (e.g. role === "admin" with a different email),
 *   safely migrates it to the target email (or demotes old admin accounts if target already exists).
 * - Never creates duplicate admin accounts.
 */
async function seedAndMigrateAdmin() {
  const initialAdminEmail = (process.env.INITIAL_ADMIN_EMAIL || "").trim().toLowerCase();
  const brevoSenderEmail = (process.env.BREVO_SENDER_EMAIL || "").trim().toLowerCase();

  if (initialAdminEmail && brevoSenderEmail && initialAdminEmail !== brevoSenderEmail) {
    console.error(
      `[SEED ADMIN] Configuration mismatch: INITIAL_ADMIN_EMAIL (${initialAdminEmail}) does not match BREVO_SENDER_EMAIL (${brevoSenderEmail}).`
    );
    process.exit(1);
  }

  const targetEmail = initialAdminEmail || brevoSenderEmail;
  if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
    console.error(
      "[SEED ADMIN] Error: Set INITIAL_ADMIN_EMAIL or BREVO_SENDER_EMAIL in server/.env to a valid email address."
    );
    process.exit(1);
  }

  const adminPassword = process.env.ADMIN_SEED_PASSWORD;
  const adminName = (process.env.ADMIN_NAME || "NexBank System Admin").trim();

  if (adminPassword) {
    const strength = validatePasswordStrength(adminPassword);
    if (!strength.valid) {
      console.error(`[SEED ADMIN] Error: ${strength.message}`);
      process.exit(1);
    }
  }

  const connected = await connectDB();
  if (!connected) {
    console.error("[SEED ADMIN] Error: Could not connect to MongoDB. Check MONGO_URI in server/.env.");
    process.exit(1);
  }

  try {
    const existingTarget = await User.findOne({ email: targetEmail });
    const legacyAdmins = await User.find({ role: "admin", email: { $ne: targetEmail } });

    if (existingTarget) {
      // Target account already exists: ensure it has active admin role and update password if provided
      existingTarget.role = "admin";
      existingTarget.accountStatus = "Active";
      if (adminPassword) {
        existingTarget.password = adminPassword;
      }
      await existingTarget.save();
      console.log(`[SEED ADMIN] Verified active administrator account: ${targetEmail}`);

      // Demote any legacy admin accounts so old demo credentials cannot grant admin access
      if (legacyAdmins.length > 0) {
        const legacyIds = legacyAdmins.map((u) => u._id);
        await User.updateMany({ _id: { $in: legacyIds } }, { $set: { role: "customer" } });
        await Session.updateMany({ user: { $in: legacyIds }, status: "active" }, { $set: { status: "revoked" } });
        console.log(
          `[SEED ADMIN] Safely demoted ${legacyAdmins.length} legacy admin account(s) to customer role.`
        );
      }
    } else if (legacyAdmins.length > 0) {
      // Safely migrate the primary legacy admin account to targetEmail without duplicating records
      const primaryLegacy = legacyAdmins[0];
      const oldEmail = primaryLegacy.email;
      primaryLegacy.email = targetEmail;
      primaryLegacy.accountStatus = "Active";
      if (adminPassword) {
        primaryLegacy.password = adminPassword;
      }
      await primaryLegacy.save();
      await Session.updateMany({ user: primaryLegacy._id, status: "active" }, { $set: { status: "revoked" } });
      console.log(`[SEED ADMIN] Safely migrated administrator identity from ${oldEmail} -> ${targetEmail}`);

      // Demote any extra legacy admins if more than one existed
      if (legacyAdmins.length > 1) {
        const extraIds = legacyAdmins.slice(1).map((u) => u._id);
        await User.updateMany({ _id: { $in: extraIds } }, { $set: { role: "customer" } });
        await Session.updateMany({ user: { $in: extraIds }, status: "active" }, { $set: { status: "revoked" } });
      }
    } else {
      // Fresh provisioning
      if (!adminPassword) {
        console.error("[SEED ADMIN] Error: ADMIN_SEED_PASSWORD is required when provisioning a new admin account.");
        process.exit(1);
      }

      await User.create({
        name: adminName,
        email: targetEmail,
        password: adminPassword,
        accountNumber: "NB0000001",
        accountType: "Premier Checking Account",
        balance: 0,
        currency: "INR",
        avatar: "SA",
        accountStatus: "Active",
        role: "admin"
      });
      console.log(`[SEED ADMIN] Provisioned new administrator account: ${targetEmail}`);
    }
  } finally {
    await disconnectDB();
  }
}

seedAndMigrateAdmin().catch((err) => {
  console.error("[SEED ADMIN] Unexpected failure:", err.message);
  process.exit(1);
});
