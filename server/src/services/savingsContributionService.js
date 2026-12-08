import mongoose from "mongoose";
import { Account } from "../models/Account.js";
import { SavingsGoal } from "../models/SavingsGoal.js";
import { Transaction } from "../models/Transaction.js";
import { computeAccountBalance } from "./accountBalanceService.js";

function createContributionError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

export async function contributeToSavingsGoal({ user, goalId, amount, reference }) {
  const userId = user?._id || user?.id;
  const contributionAmount = Number(amount);
  const roundedAmount = Math.round(contributionAmount * 100) / 100;
  const idempotencyReference = typeof reference === "string" ? reference.trim() : "";

  if (!Number.isFinite(contributionAmount) || contributionAmount <= 0 || roundedAmount <= 0) {
    throw createContributionError(400, "Contribution amount must be greater than zero.");
  }
  if (!mongoose.isValidObjectId(userId)) {
    throw createContributionError(401, "An authenticated customer account is required.");
  }
  if (!idempotencyReference || idempotencyReference.length > 128) {
    throw createContributionError(400, "A unique contribution reference is required.");
  }
  if (!mongoose.isValidObjectId(goalId)) {
    throw createContributionError(404, `Goal '${goalId}' not found.`);
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const previousAllocation = await Transaction.findOne({ reference: idempotencyReference }).session(session);
      if (previousAllocation) {
        const isSameRequest =
          previousAllocation.allocationType === "savings_goal" &&
          previousAllocation.user.toString() === userId.toString() &&
          previousAllocation.goal?.toString() === goalId.toString() &&
          Number(previousAllocation.amount) === roundedAmount;

        if (!isSameRequest) {
          throw createContributionError(409, "This contribution reference has already been used.");
        }

        const goal = await SavingsGoal.findOne({ _id: goalId, user: userId }).session(session);
        const account = await Account.findOne({
          user: userId,
          isExternal: false,
          accountStatus: "Active"
        }).sort({ isPrimary: -1, createdAt: 1 }).session(session);
        result = {
          goal,
          allocation: previousAllocation,
          availableBalance: account ? await computeAccountBalance(user, account, session) : null,
          duplicate: true,
          goalWasCompleted: true
        };
        return;
      }

      const goal = await SavingsGoal.findOne({ _id: goalId, user: userId }).session(session);
      if (!goal) {
        throw createContributionError(404, `Goal '${goalId}' not found.`);
      }

      const remainingTarget = Math.max(0, Number(goal.targetAmount) - Number(goal.savedAmount || 0));
      if (roundedAmount > remainingTarget) {
        throw createContributionError(400, "Contribution exceeds the goal's remaining target.");
      }

      const account = await Account.findOne({
        user: userId,
        isExternal: false,
        accountStatus: "Active"
      }).sort({ isPrimary: -1, createdAt: 1 }).session(session);
      if (!account) {
        throw createContributionError(409, "No active NexBank account is available for this contribution.");
      }

      const accountLock = await Account.updateOne(
        { _id: account._id, user: userId },
        { $inc: { ledgerRevision: 1 } },
        { session }
      );
      if (accountLock.matchedCount !== 1) {
        throw createContributionError(409, "The funding account is no longer available.");
      }

      const availableBalance = await computeAccountBalance(user, account, session);
      if (roundedAmount > availableBalance) {
        throw createContributionError(400, "Contribution exceeds available account funds.");
      }

      const newSavedAmount = Number(goal.savedAmount || 0) + roundedAmount;
      const updatedGoal = await SavingsGoal.findOneAndUpdate(
        {
          _id: goal._id,
          user: userId,
          savedAmount: goal.savedAmount,
          targetAmount: goal.targetAmount
        },
        {
          $set: {
            savedAmount: newSavedAmount,
            isCompleted: newSavedAmount >= Number(goal.targetAmount)
          }
        },
        { returnDocument: "after", runValidators: true, session }
      );
      if (!updatedGoal) {
        throw createContributionError(409, "The goal changed during contribution. Please retry.");
      }

      const allocation = new Transaction({
        user: userId,
        account: account._id,
        accountNumber: account.accountNumber,
        transactionId: `TX-SAV-${new mongoose.Types.ObjectId().toString().toUpperCase()}`,
        reference: idempotencyReference,
        goal: goal._id,
        allocationType: "savings_goal",
        title: `Savings Goal Allocation: ${goal.name}`,
        category: "Savings Goal Allocation",
        type: "expense",
        amount: roundedAmount,
        date: new Date(),
        status: "Completed",
        channel: "Transfer",
        paymentMethod: "Internal Savings Allocation",
        description: `Internal allocation to savings goal '${goal.name}'.`,
        sourceType: "nexbank_simulated"
      });
      await allocation.save({ session });

      result = {
        goal: updatedGoal,
        allocation,
        availableBalance: await computeAccountBalance(user, account, session),
        duplicate: false,
        goalWasCompleted: goal.isCompleted
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
}
