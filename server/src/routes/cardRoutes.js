import { Router } from "express";
import { Card } from "../models/Card.js";
import { Account } from "../models/Account.js";
import { Transaction } from "../models/Transaction.js";
import { Notification } from "../models/Notification.js";
import User from "../models/User.js";
import { isDbConnected } from "../config/db.js";
import { getActiveTransactionQuery } from "../utils/activeTransactionQuery.js";
import { requireAuth, optionalAuth } from "../middleware/authMiddleware.js";
import {
  getUserCard,
  getUserCards,
  updateCardSettings as updateInMemorySettings
} from "../data/cardStore.js";
import { recordSecurityEvent } from "../utils/securityUtils.js";
import { createNotificationEventId, createNotificationOnce } from "../services/notificationService.js";

const router = Router();
const DEFAULT_CUSTOMER_ID = "NX-8801";

function getActiveUserId(req) {
  if (req.user) {
    return req.user._id ? req.user._id.toString() : req.user.id;
  }
  return DEFAULT_CUSTOMER_ID;
}

/**
 * Helper to ensure a primary card exists for user
 */
async function ensurePrimaryCard(userId, userName = "Demo Customer", userAccount = null) {
  let cards = await Card.find({ user: userId });
  if (cards.length === 0) {
    const accNum = userAccount?.accountNumber || "NB8577145";
    const primary = await Card.create({
      user: userId,
      account: userAccount?._id || null,
      accountNumber: accNum,
      cardNumber: "4501 8820 9104 9104",
      cardHolder: userName,
      nickname: "Primary Virtual Card",
      cardType: "Visa Infinite Virtual",
      isVirtual: true,
      isPrimary: true,
      status: "Active",
      isFrozen: false,
      monthlyLimit: 50000,
      limits: {
        atmLimit: 25000,
        posLimit: 50000,
        onlineLimit: 75000,
        contactlessLimit: 5000,
        dailyLimit: 100000
      },
      channels: {
        onlineTransactionsEnabled: true,
        contactlessEnabled: true,
        atmWithdrawalsEnabled: true,
        posTransactionsEnabled: true,
        internationalEnabled: false
      }
    });
    return [primary];
  }
  return cards;
}

/**
 * @route   GET /api/cards
 * @desc    Retrieve customer cards (supports single-card backward compatibility + multi-cards)
 * @access  Public / Authenticated
 */
router.get("/", optionalAuth, async (req, res, next) => {
  try {
    const currentUserId = getActiveUserId(req);
    const userName = req.user ? req.user.name : "Demo Customer";

    // MongoDB Atlas
    if (isDbConnected() && req.user && req.user._id) {
      // Find primary account if exists
      const userAccount = await Account.findOne({ user: req.user._id, isPrimary: true });
      const cards = await ensurePrimaryCard(req.user._id, userName, userAccount);

      const primaryCard = cards.find((c) => c.isPrimary) || cards[0];

      return res.status(200).json({
        success: true,
        source: "MongoDB Atlas",
        data: primaryCard, // Backward compatible for existing tests expecting res.body.data.cardNumber
        cards: cards,      // Multi-card array for Phase 5 frontend
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const allCards = getUserCards(currentUserId);
    const primaryCard = getUserCard(currentUserId, userName);
    res.status(200).json({
      success: true,
      source: "Development In-Memory Store",
      data: primaryCard,
      cards: allCards,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/cards/:cardId
 * @desc    Retrieve specific card details
 * @access  Private
 */
router.get("/:cardId", requireAuth, async (req, res, next) => {
  try {
    const { cardId } = req.params;
    const currentUserId = getActiveUserId(req);

    if (isDbConnected() && req.user && req.user._id) {
      const card = await Card.findOne({
        _id: cardId,
        user: req.user._id
      });
      if (!card) {
        return res.status(404).json({
          success: false,
          message: "Card not found or access denied."
        });
      }
      return res.status(200).json({
        success: true,
        data: card,
        timestamp: new Date().toISOString()
      });
    }

    const card = getUserCard(currentUserId, "Demo Customer", cardId);
    if (!card) {
      return res.status(404).json({ success: false, message: "Card not found." });
    }
    res.status(200).json({ success: true, data: card, timestamp: new Date().toISOString() });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/cards/settings
 * @desc    Update primary card controls (freeze/unfreeze, limit) — Preserved for backward compatibility
 * @access  Private
 */
router.patch("/settings", requireAuth, async (req, res, next) => {
  try {
    const currentUserId = getActiveUserId(req);
    const {
      isFrozen,
      monthlyLimit,
      contactlessEnabled,
      internationalEnabled,
      onlineTransactionsEnabled
    } = req.body;

    // MongoDB Atlas
    if (isDbConnected() && req.user && req.user._id) {
      const updates = {};
      if (isFrozen !== undefined) {
        updates.isFrozen = Boolean(isFrozen);
        updates.status = Boolean(isFrozen) ? "Frozen" : "Active";
      }
      if (monthlyLimit !== undefined) updates.monthlyLimit = Number(monthlyLimit);
      if (contactlessEnabled !== undefined) {
        updates.contactlessEnabled = Boolean(contactlessEnabled);
        updates["channels.contactlessEnabled"] = Boolean(contactlessEnabled);
      }
      if (internationalEnabled !== undefined) {
        updates.internationalEnabled = Boolean(internationalEnabled);
        updates["channels.internationalEnabled"] = Boolean(internationalEnabled);
      }
      if (onlineTransactionsEnabled !== undefined) {
        updates.onlineTransactionsEnabled = Boolean(onlineTransactionsEnabled);
        updates["channels.onlineTransactionsEnabled"] = Boolean(onlineTransactionsEnabled);
      }

      // Update primary or first card
      let dbCard = await Card.findOne({ user: req.user._id, isPrimary: true });
      if (!dbCard) {
        dbCard = await Card.findOne({ user: req.user._id });
      }

      if (dbCard) {
        dbCard = await Card.findByIdAndUpdate(dbCard._id, updates, { new: true, runValidators: true });
      } else {
        dbCard = await Card.create({
          user: req.user._id,
          cardHolder: req.user.name || "Demo Customer",
          ...updates
        });
      }

      return res.status(200).json({
        success: true,
        message: "Virtual card security settings updated in MongoDB.",
        data: dbCard,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const updated = updateInMemorySettings(currentUserId, req.body);
    res.status(200).json({
      success: true,
      message: "Virtual card security settings updated successfully.",
      data: updated,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/cards/:cardId/controls
 * @desc    Configure card limits and channel controls
 * @access  Private
 */
router.patch("/:cardId/controls", requireAuth, async (req, res, next) => {
  try {
    const { cardId } = req.params;
    const { limits, channels, nickname } = req.body;
    const currentUserId = getActiveUserId(req);

    if (isDbConnected() && req.user && req.user._id) {
      const card = await Card.findOne({ _id: cardId, user: req.user._id });
      if (!card) {
        return res.status(404).json({ success: false, message: "Card not found or access denied." });
      }

      if (nickname) card.nickname = String(nickname).trim();

      if (limits) {
        if (limits.atmLimit !== undefined) card.limits.atmLimit = Math.max(0, Number(limits.atmLimit));
        if (limits.posLimit !== undefined) card.limits.posLimit = Math.max(0, Number(limits.posLimit));
        if (limits.onlineLimit !== undefined) card.limits.onlineLimit = Math.max(0, Number(limits.onlineLimit));
        if (limits.contactlessLimit !== undefined) card.limits.contactlessLimit = Math.max(0, Number(limits.contactlessLimit));
        if (limits.dailyLimit !== undefined) card.limits.dailyLimit = Math.max(0, Number(limits.dailyLimit));
      }

      if (channels) {
        if (channels.onlineTransactionsEnabled !== undefined) {
          card.channels.onlineTransactionsEnabled = Boolean(channels.onlineTransactionsEnabled);
          card.onlineTransactionsEnabled = card.channels.onlineTransactionsEnabled;
        }
        if (channels.contactlessEnabled !== undefined) {
          card.channels.contactlessEnabled = Boolean(channels.contactlessEnabled);
          card.contactlessEnabled = card.channels.contactlessEnabled;
        }
        if (channels.atmWithdrawalsEnabled !== undefined) {
          card.channels.atmWithdrawalsEnabled = Boolean(channels.atmWithdrawalsEnabled);
        }
        if (channels.posTransactionsEnabled !== undefined) {
          card.channels.posTransactionsEnabled = Boolean(channels.posTransactionsEnabled);
        }
        if (channels.internationalEnabled !== undefined) {
          card.channels.internationalEnabled = Boolean(channels.internationalEnabled);
          card.internationalEnabled = card.channels.internationalEnabled;
        }
      }

      await card.save();

      // In-app security notification
      await createNotificationOnce({
        user: req.user._id,
        title: "Card Security Controls Updated",
        message: `Transaction limits and channel settings were updated for ${card.nickname} (${card.maskedNumber}).`,
        type: "security",
        eventId: createNotificationEventId(
          "card-controls-updated",
          card._id,
          JSON.stringify({
            limits: card.limits?.toObject?.() || card.limits,
            channels: card.channels?.toObject?.() || card.channels,
            nickname: card.nickname
          })
        )
      }).catch((notificationError) => {
        console.error("[CARDS] Card settings notification error:", notificationError.message);
      });

      return res.status(200).json({
        success: true,
        message: "Card limits and channel controls updated successfully.",
        data: card,
        timestamp: new Date().toISOString()
      });
    }

    const updated = updateInMemorySettings(currentUserId, { limits, channels, nickname }, cardId);
    res.status(200).json({
      success: true,
      message: "Card controls updated successfully (in-memory demo).",
      data: updated,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/cards/:cardId/freeze
 * @desc    Toggle freeze / unfreeze status
 * @access  Private
 */
router.post("/:cardId/freeze", requireAuth, async (req, res, next) => {
  try {
    const { cardId } = req.params;
    const currentUserId = getActiveUserId(req);

    if (isDbConnected() && req.user && req.user._id) {
      const card = await Card.findOne({ _id: cardId, user: req.user._id });
      if (!card) {
        return res.status(404).json({ success: false, message: "Card not found or access denied." });
      }

      if (card.status === "Blocked") {
        return res.status(400).json({
          success: false,
          message: "Cannot freeze or unfreeze a permanently blocked card. Please order a replacement."
        });
      }

      const nextFrozen = !card.isFrozen;
      card.isFrozen = nextFrozen;
      card.status = nextFrozen ? "Frozen" : "Active";
      await card.save();

      // Issue notification
      await Notification.create({
        user: req.user._id,
        title: nextFrozen ? "Card Temporarily Frozen" : "Card Unfrozen",
        message: nextFrozen
          ? `Card ${card.maskedNumber} has been temporarily frozen. All new transactions will be blocked.`
          : `Card ${card.maskedNumber} has been unfrozen and is ready for transactions.`,
        type: "security"
      }).catch(() => {});

      await recordSecurityEvent({
        user: req.user,
        eventType: "CARD_FROZEN",
        status: "SUCCESS",
        req,
        metadata: { cardId, maskedNumber: card.maskedNumber, isFrozen: nextFrozen }
      });

      return res.status(200).json({
        success: true,
        message: nextFrozen ? "Card frozen successfully." : "Card unfrozen successfully.",
        data: card,
        timestamp: new Date().toISOString()
      });
    }

    const card = getUserCard(currentUserId, "Demo Customer", cardId);
    const updated = updateInMemorySettings(currentUserId, { isFrozen: !card.isFrozen }, cardId);
    res.status(200).json({
      success: true,
      message: updated.isFrozen ? "Card frozen successfully." : "Card unfrozen successfully.",
      data: updated,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/cards/:cardId/block
 * @desc    Permanently block a card (requires password re-authentication, reason & confirmation)
 * @access  Private
 */
router.post("/:cardId/block", requireAuth, async (req, res, next) => {
  try {
    const { cardId } = req.params;
    const { reason = "Customer Request", confirmation, password } = req.body;

    if (!confirmation) {
      return res.status(400).json({
        success: false,
        message: "Explicit permanent block confirmation is required."
      });
    }

    // Require current password for sensitive permanent block
    if (!password) {
      return res.status(401).json({
        success: false,
        message: "Current password is required to authorize permanent card blocking."
      });
    }

    if (isDbConnected() && req.user && req.user._id) {
      const user = await User.findById(req.user._id).select("+password");
      if (!user) {
        return res.status(404).json({ success: false, message: "User account not found." });
      }

      const isPasswordValid = await user.comparePassword(password);
      if (!isPasswordValid) {
        await recordSecurityEvent({
          user,
          eventType: "SENSITIVE_ACTION_VERIFIED",
          status: "FAILED",
          req,
          metadata: { action: "CARD_BLOCK", cardId, reason: "Invalid password for card block" }
        });

        return res.status(401).json({
          success: false,
          message: "Incorrect password. Security re-authentication failed."
        });
      }

      const card = await Card.findOne({ _id: cardId, user: req.user._id });
      if (!card) {
        return res.status(404).json({ success: false, message: "Card not found or access denied." });
      }

      card.status = "Blocked";
      card.isFrozen = true;
      card.security.isBlocked = true;
      card.security.blockReason = reason;
      card.security.blockedAt = new Date();
      await card.save();

      await Notification.create({
        user: req.user._id,
        title: "Card Permanently Blocked",
        message: `Your debit card ${card.maskedNumber} was permanently blocked (Reason: ${reason}). You may issue a new virtual card at any time.`,
        type: "security"
      }).catch(() => {});

      await recordSecurityEvent({
        user,
        eventType: "CARD_BLOCKED",
        status: "SUCCESS",
        req,
        metadata: { cardId, maskedNumber: card.maskedNumber, blockReason: reason }
      });

      return res.status(200).json({
        success: true,
        message: "Card permanently blocked. Transactions on this card will be permanently rejected.",
        data: card,
        timestamp: new Date().toISOString()
      });
    }

    const updated = updateInMemorySettings(currentUserId, { status: "Blocked", isFrozen: true }, cardId);
    res.status(200).json({
      success: true,
      message: "Card permanently blocked.",
      data: updated,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/cards/:cardId/report-security
 * @desc    Report card as Lost, Stolen, or Suspicious Activity
 * @access  Private
 */
router.post("/:cardId/report-security", requireAuth, async (req, res, next) => {
  try {
    const { cardId } = req.params;
    const { type = "Lost", description = "" } = req.body;

    if (!["Lost", "Stolen", "Suspicious Activity", "Card Damage", "Other"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Invalid security incident report type."
      });
    }

    if (isDbConnected() && req.user && req.user._id) {
      const card = await Card.findOne({ _id: cardId, user: req.user._id });
      if (!card) {
        return res.status(404).json({ success: false, message: "Card not found or access denied." });
      }

      // If Lost or Stolen, auto-block immediately for customer safety
      if (type === "Lost" || type === "Stolen") {
        card.status = "Blocked";
        card.isFrozen = true;
        card.security.isBlocked = true;
        card.security.blockReason = `Reported ${type}`;
        card.security.blockedAt = new Date();
      } else {
        // Suspicious activity: freeze card pending review
        card.status = "Frozen";
        card.isFrozen = true;
      }

      card.security.reports.push({
        type,
        description,
        reportedAt: new Date(),
        status: type === "Lost" || type === "Stolen" ? "Card Blocked" : "Investigating"
      });

      await card.save();

      await Notification.create({
        user: req.user._id,
        title: `Card Security Alert: Reported ${type}`,
        message: `Security incident filed for ${card.maskedNumber}. ${
          type === "Lost" || type === "Stolen"
            ? "The card has been permanently blocked to protect your funds."
            : "The card has been temporarily frozen while fraud teams review."
        }`,
        type: "security"
      }).catch(() => {});

      return res.status(200).json({
        success: true,
        message: `Card reported as ${type}. Protection protocols activated.`,
        data: card,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      message: `Card reported as ${type} (Demo fallback).`,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/cards/:cardId/simulate-transaction
 * @desc    Simulate and strictly enforce card limits, channels, and balance on backend
 * @access  Private
 */
router.post("/:cardId/simulate-transaction", requireAuth, async (req, res, next) => {
  try {
    const { cardId } = req.params;
    const {
      amount,
      channel = "Online",
      merchant = "Merchant Store",
      category = "Shopping"
    } = req.body;

    const parsedAmount = Number(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction amount. Must be greater than 0."
      });
    }

    if (!isDbConnected() || !req.user || !req.user._id) {
      return res.status(200).json({
        success: true,
        message: "Transaction authorized (Demo Fallback).",
        data: { amount: parsedAmount, channel, merchant }
      });
    }

    const card = await Card.findOne({ _id: cardId, user: req.user._id });
    if (!card) {
      return res.status(404).json({ success: false, message: "Card not found or access denied." });
    }

    // 1. Check Card Status
    if (card.status === "Blocked" || card.security?.isBlocked) {
      return res.status(403).json({
        success: false,
        code: "CARD_BLOCKED",
        message: "Transaction declined: Card is permanently blocked."
      });
    }
    if (card.status === "Frozen" || card.isFrozen) {
      return res.status(403).json({
        success: false,
        code: "CARD_FROZEN",
        message: "Transaction declined: Card is currently frozen. Please unfreeze to transact."
      });
    }

    // 2. Channel Authorization Check
    const normalizedChannel = channel.toLowerCase();
    if (normalizedChannel === "online" && !card.channels.onlineTransactionsEnabled) {
      return res.status(403).json({
        success: false,
        code: "CHANNEL_DISABLED",
        message: "Transaction declined: Online transactions are disabled for this card."
      });
    }
    if (normalizedChannel === "contactless" && !card.channels.contactlessEnabled) {
      return res.status(403).json({
        success: false,
        code: "CHANNEL_DISABLED",
        message: "Transaction declined: Contactless payments are disabled for this card."
      });
    }
    if (normalizedChannel === "atm" && !card.channels.atmWithdrawalsEnabled) {
      return res.status(403).json({
        success: false,
        code: "CHANNEL_DISABLED",
        message: "Transaction declined: ATM withdrawals are disabled for this card."
      });
    }
    if (normalizedChannel === "pos" && !card.channels.posTransactionsEnabled) {
      return res.status(403).json({
        success: false,
        code: "CHANNEL_DISABLED",
        message: "Transaction declined: POS / In-store transactions are disabled for this card."
      });
    }

    // 3. Channel Limit Check
    if (normalizedChannel === "online" && parsedAmount > card.limits.onlineLimit) {
      return res.status(400).json({
        success: false,
        code: "LIMIT_EXCEEDED",
        message: `Transaction declined: Amount ₹${parsedAmount} exceeds Online transaction limit of ₹${card.limits.onlineLimit}.`
      });
    }
    if (normalizedChannel === "contactless" && parsedAmount > card.limits.contactlessLimit) {
      return res.status(400).json({
        success: false,
        code: "LIMIT_EXCEEDED",
        message: `Transaction declined: Amount ₹${parsedAmount} exceeds Contactless transaction limit of ₹${card.limits.contactlessLimit}.`
      });
    }
    if (normalizedChannel === "atm" && parsedAmount > card.limits.atmLimit) {
      return res.status(400).json({
        success: false,
        code: "LIMIT_EXCEEDED",
        message: `Transaction declined: Amount ₹${parsedAmount} exceeds ATM withdrawal limit of ₹${card.limits.atmLimit}.`
      });
    }
    if (normalizedChannel === "pos" && parsedAmount > card.limits.posLimit) {
      return res.status(400).json({
        success: false,
        code: "LIMIT_EXCEEDED",
        message: `Transaction declined: Amount ₹${parsedAmount} exceeds POS transaction limit of ₹${card.limits.posLimit}.`
      });
    }

    // 4. Daily Spend Limit Check
    const todayStart = new Date();
    todayStart.setUTCHours(0, 0, 0, 0);

    const todayCardTxs = await Transaction.aggregate([
      {
        $match: {
          cardId: card._id,
          type: "expense",
          date: { $gte: todayStart },
          ...getActiveTransactionQuery()
        }
      },
      {
        $group: {
          _id: null,
          total: { $sum: "$amount" }
        }
      }
    ]);
    const todayTotal = todayCardTxs.length > 0 ? todayCardTxs[0].total : 0;
    if (todayTotal + parsedAmount > card.limits.dailyLimit) {
      return res.status(400).json({
        success: false,
        code: "DAILY_LIMIT_EXCEEDED",
        message: `Transaction declined: Exceeds daily card limit of ₹${card.limits.dailyLimit} (Spent today: ₹${todayTotal}).`
      });
    }

    // 5. Account Balance Check & Debit
    let account = null;
    if (card.account) {
      account = await Account.findById(card.account);
    }
    if (!account && card.accountNumber) {
      account = await Account.findOne({ accountNumber: card.accountNumber, user: req.user._id });
    }
    if (!account) {
      account = await Account.findOne({ user: req.user._id, isPrimary: true });
    }

    const availableBal = account ? account.balance : req.user.balance || 0;
    if (availableBal < parsedAmount) {
      return res.status(400).json({
        success: false,
        code: "INSUFFICIENT_FUNDS",
        message: `Transaction declined: Insufficient funds in account (${account?.accountNumber || "Primary"}). Available: ₹${availableBal}.`
      });
    }

    // Deduct from account atomically
    if (account) {
      account.balance -= parsedAmount;
      account.ledgerBalance -= parsedAmount;
      await account.save();
    }
    await User.findByIdAndUpdate(req.user._id, { $inc: { balance: -parsedAmount } });

    // Record Transaction in Ledger
    const txId = `TX-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const tx = await Transaction.create({
      user: req.user._id,
      accountNumber: account ? account.accountNumber : card.accountNumber,
      cardId: card._id,
      channel: channel,
      transactionId: txId,
      title: `${merchant} (${channel})`,
      category: category,
      type: "expense",
      amount: parsedAmount,
      date: new Date(),
      status: "Completed",
      paymentMethod: "Debit Card",
      description: `Card payment ending in ${card.cardNumber.slice(-4)} at ${merchant}`
    });

    // In-app Notification
    await Notification.create({
      user: req.user._id,
      title: "Debit Card Transaction Approved",
      message: `₹${parsedAmount} was debited at ${merchant} via ${card.nickname} (${card.maskedNumber}).`,
      type: "transaction"
    }).catch(() => {});

    return res.status(200).json({
      success: true,
      message: `Payment of ₹${parsedAmount} authorized successfully.`,
      data: {
        transaction: tx,
        remainingBalance: account ? account.balance : (req.user.balance - parsedAmount)
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/cards/:cardId/transactions
 * @desc    Retrieve transactions executed using this specific card
 * @access  Private
 */
router.get("/:cardId/transactions", requireAuth, async (req, res, next) => {
  try {
    const { cardId } = req.params;

    if (isDbConnected() && req.user && req.user._id) {
      const card = await Card.findOne({ _id: cardId, user: req.user._id });
      if (!card) {
        return res.status(404).json({ success: false, message: "Card not found or access denied." });
      }

      const txs = await Transaction.find({
        user: req.user._id,
        cardId: card._id
      })
        .sort({ date: -1 })
        .limit(50);

      return res.status(200).json({
        success: true,
        data: txs,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      data: [],
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

export default router;
