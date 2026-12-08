import mongoose from "mongoose";
import { Account } from "../models/Account.js";
import { RecurringPayment } from "../models/RecurringPayment.js";
import { Transaction } from "../models/Transaction.js";
import { isDbConnected } from "../config/db.js";
import { computeAccountBalance } from "./accountBalanceService.js";
import { isConsumerExpense } from "../../../shared/financialTransactionRules.js";

function createPaymentError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function advanceDueDate(currentDate, frequency) {
  const date = new Date(currentDate);
  switch (frequency) {
    case "Daily":
      date.setDate(date.getDate() + 1);
      break;
    case "Weekly":
      date.setDate(date.getDate() + 7);
      break;
    case "Quarterly":
      date.setMonth(date.getMonth() + 3);
      break;
    case "Yearly":
      date.setFullYear(date.getFullYear() + 1);
      break;
    case "Monthly":
    default:
      date.setMonth(date.getMonth() + 1);
      break;
  }
  return date;
}

function createPaymentReference(subscriptionId, dueDate) {
  return `SUBPAY-${subscriptionId}-${new Date(dueDate).getTime()}`;
}

export async function resolveRecurringPaymentAccount({ userId, subscription, session }) {
  const accountQuery = {
    user: userId,
    isExternal: false,
    accountStatus: "Active"
  };
  if (subscription.account) {
    accountQuery._id = subscription.account;
  } else {
    throw createPaymentError(
      409,
      "No linked account is saved for this subscription. Select and save an active account you own before logging payment."
    );
  }

  let accountQueryBuilder = Account.findOne(accountQuery);
  if (session) accountQueryBuilder = accountQueryBuilder.session(session);
  const account = await accountQueryBuilder;
  if (!account) {
    throw createPaymentError(
      409,
      "The saved account is not an active NexBank account owned by you. Select and save an active account you own before logging payment."
    );
  }
  return account;
}

export async function logRecurringPayment({ user, subscriptionId, expectedNextDueDate }) {
  const userId = user?._id || user?.id;
  if (!mongoose.isValidObjectId(userId)) {
    throw createPaymentError(401, "An authenticated customer account is required.");
  }
  if (!mongoose.isValidObjectId(subscriptionId)) {
    throw createPaymentError(404, "Subscription not found.");
  }
  if (!expectedNextDueDate || Number.isNaN(new Date(expectedNextDueDate).getTime())) {
    throw createPaymentError(400, "A valid expected renewal date is required to identify this payment.");
  }
  if (!isDbConnected()) {
    throw createPaymentError(503, "Subscription payments are unavailable while the ledger database is disconnected.");
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const subscription = await RecurringPayment.findOne({
        _id: subscriptionId,
        user: userId
      }).session(session);
      if (!subscription) {
        throw createPaymentError(404, "Subscription not found or access denied.");
      }

      const dueDate = new Date(subscription.nextDueDate);
      if (
        expectedNextDueDate &&
        new Date(expectedNextDueDate).getTime() !== dueDate.getTime()
      ) {
        const previousPayment = await Transaction.findOne({
          user: userId,
          reference: createPaymentReference(subscription._id, expectedNextDueDate)
        }).session(session);
        if (previousPayment) {
          const previousAccount = previousPayment.account
            ? await Account.findOne({ _id: previousPayment.account, user: userId }).session(session)
            : null;
          result = {
            subscription,
            transaction: previousPayment,
            availableBalance: previousAccount
              ? await computeAccountBalance(user, previousAccount, session)
              : null,
            duplicate: true
          };
          return;
        }
        throw createPaymentError(409, "The subscription renewal changed. Refresh and try again.");
      }

      const reference = createPaymentReference(subscription._id, dueDate);
      const existingPayment = await Transaction.findOne({ reference }).session(session);
      if (existingPayment) {
        if (existingPayment.user.toString() !== userId.toString()) {
          throw createPaymentError(409, "This subscription payment reference has already been used.");
        }
        const existingAccount = existingPayment.account
          ? await Account.findOne({ _id: existingPayment.account, user: userId }).session(session)
          : null;
        result = {
          subscription,
          transaction: existingPayment,
          availableBalance: existingAccount
            ? await computeAccountBalance(user, existingAccount, session)
            : null,
          duplicate: true
        };
        return;
      }

      if (subscription.status !== "Active") {
        throw createPaymentError(409, `Cannot log payment for a ${subscription.status.toLowerCase()} subscription.`);
      }

      const amount = Number(subscription.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
        throw createPaymentError(409, "The stored subscription amount is invalid.");
      }
      if (!subscription.name || subscription.name.trim().length < 2 || subscription.name.trim().length > 100) {
        throw createPaymentError(409, "The stored subscription name cannot be recorded as a ledger transaction.");
      }
      if (!subscription.category || subscription.category.trim().length < 2 || subscription.category.trim().length > 50) {
        throw createPaymentError(409, "The stored subscription category cannot be recorded as a ledger transaction.");
      }

      const account = await resolveRecurringPaymentAccount({
        userId,
        subscription,
        session
      });

      const accountLock = await Account.updateOne(
        { _id: account._id, user: userId, accountStatus: "Active" },
        { $inc: { ledgerRevision: 1 } },
        { session }
      );
      if (accountLock.matchedCount !== 1) {
        throw createPaymentError(409, "The linked account is no longer available.");
      }

      const availableBalance = await computeAccountBalance(user, account, session);
      if (amount > availableBalance) {
        throw createPaymentError(400, "Insufficient available balance for this subscription payment.");
      }

      const paymentDate = new Date();
      const transaction = new Transaction({
        user: userId,
        account: account._id,
        accountNumber: account.accountNumber,
        transactionId: `TX-SUB-${new mongoose.Types.ObjectId().toString().toUpperCase()}`,
        reference,
        title: subscription.name,
        merchant: subscription.name,
        category: subscription.category,
        type: "expense",
        amount,
        date: paymentDate,
        status: "Completed",
        paymentMethod: subscription.paymentMethod,
        description: subscription.name,
        sourceType: "nexbank_simulated",
        balanceAfter: Math.round((availableBalance - amount) * 100) / 100
      });
      if (!isConsumerExpense(transaction)) {
        throw createPaymentError(409, "The stored subscription category cannot be recorded as a consumer expense.");
      }
      await transaction.save({ session });

      const updatedSubscription = await RecurringPayment.findOneAndUpdate(
        {
          _id: subscription._id,
          user: userId,
          status: "Active",
          nextDueDate: subscription.nextDueDate
        },
        {
          $set: {
            lastPaidDate: paymentDate,
            nextDueDate: advanceDueDate(subscription.nextDueDate, subscription.frequency)
          },
          $push: {
            history: {
              $each: [{
                date: paymentDate,
                amount,
                status: "Paid",
                reference
              }],
              $position: 0
            }
          }
        },
        { returnDocument: "after", runValidators: true, session }
      );
      if (!updatedSubscription) {
        throw createPaymentError(409, "The subscription changed while payment was being recorded. Please retry.");
      }

      result = {
        subscription: updatedSubscription,
        transaction,
        availableBalance: transaction.balanceAfter,
        duplicate: false
      };
    });

    return result;
  } catch (error) {
    if (
      /transaction numbers are only allowed|transactions are not supported|replica set|transaction support/i.test(
        error.message || ""
      )
    ) {
      throw createPaymentError(
        503,
        "MongoDB transactions are unavailable; no payment was processed. Configure a replica set or transaction-capable MongoDB deployment."
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
