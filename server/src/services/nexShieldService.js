import mongoose from "mongoose";
import { Transaction } from "../models/Transaction.js";
import { getActiveTransactionQuery } from "../utils/activeTransactionQuery.js";
import { isDbConnected } from "../config/db.js";
import {
  isConsumerExpense,
  isConsumerIncome,
  isEligibleFinancialTransaction,
  isSavingsGoalAllocation,
  isTransferTransaction
} from "../../../shared/financialTransactionRules.js";

export const NEXSHIELD_MODEL_VERSION = "nexshield-isolation-forest-v2";

export function getNexShieldAssessmentQuery(userId) {
  return { user: userId, modelVersion: NEXSHIELD_MODEL_VERSION };
}

export function getNexShieldMinimumHistory() {
  const configuredMinimumHistory = Number.parseInt(process.env.NEXSHIELD_MIN_HISTORY || "10", 10);
  return Number.isInteger(configuredMinimumHistory)
    ? Math.max(10, configuredMinimumHistory)
    : 10;
}

const ANALYZED_TRANSACTION_FIELDS = [
  "_id",
  "transactionId",
  "amount",
  "date",
  "createdAt",
  "type",
  "category",
  "channel",
  "status",
  "isReversed",
  "allocationType"
].join(" ");

function getTransactionClass(transaction) {
  if (isSavingsGoalAllocation(transaction)) return "savings_goal_allocation";
  if (isTransferTransaction(transaction)) return "transfer";
  if (isConsumerExpense(transaction)) return "consumer_expense";
  if (isConsumerIncome(transaction)) return "consumer_income";
  return "other";
}

export function isNexShieldEligibleTransaction(transaction) {
  return isEligibleFinancialTransaction(transaction) &&
    String(transaction.status || "").toLowerCase() === "completed";
}

export function buildNexShieldPayload(
  userId,
  transactions,
  minimumHistory = getNexShieldMinimumHistory()
) {
  if (!Number.isInteger(minimumHistory) || minimumHistory < 10) {
    throw new Error("NexShield minimum history must be an integer of at least 10.");
  }

  return {
    userId: String(userId),
    minimumHistory,
    transactions: transactions
      .filter(isNexShieldEligibleTransaction)
      .map((transaction) => {
        const eventDate = transaction.date || transaction.createdAt;
        const parsedDate = eventDate instanceof Date ? eventDate : new Date(eventDate);
        if (Number.isNaN(parsedDate.getTime())) {
          throw new Error(`Transaction '${transaction.transactionId}' has no usable date.`);
        }
        return {
          id: transaction._id.toString(),
          amount: Number(transaction.amount),
          date: parsedDate.toISOString(),
          createdAt: transaction.createdAt instanceof Date
            ? transaction.createdAt.toISOString()
            : transaction.createdAt
              ? new Date(transaction.createdAt).toISOString()
              : undefined,
          type: String(transaction.type || "other").toLowerCase(),
          category: String(transaction.category || "Other"),
          transactionClass: getTransactionClass(transaction),
          status: transaction.status,
          isReversed: Boolean(transaction.isReversed)
        };
      })
  };
}

export function validateNexShieldResult(
  result,
  expectedUserId,
  expectedTransactionIds,
  expectedMinimumHistory = getNexShieldMinimumHistory()
) {
  if (!result || !["scored", "insufficient_history", "insufficient_class_history"].includes(result.status)) {
    throw new Error("NexShield ML service returned an invalid analysis status.");
  }
  if (String(result.userId) !== String(expectedUserId)) {
    throw new Error("NexShield ML service returned results for an unexpected user.");
  }
  if (result.modelVersion !== NEXSHIELD_MODEL_VERSION) {
    throw new Error("NexShield ML service returned an unsupported model version.");
  }
  if (!result.modelVersion || !Array.isArray(result.assessments) || !Array.isArray(result.unscoredTransactions)) {
    throw new Error("NexShield ML service returned an incomplete analysis.");
  }
  if (
    !Number.isInteger(result.eligibleHistoryCount) ||
    result.eligibleHistoryCount < 0 ||
    !Number.isInteger(result.requiredHistoryCount) ||
    result.requiredHistoryCount < 1 ||
    result.requiredHistoryCount !== expectedMinimumHistory
  ) {
    throw new Error("NexShield ML service returned invalid or mismatched history requirements.");
  }
  if (result.status === "insufficient_history") {
    if (
      result.eligibleHistoryCount >= result.requiredHistoryCount ||
      result.assessments.length !== 0 ||
      result.unscoredTransactions.length !== 0
    ) {
      throw new Error("NexShield ML service returned assessments without sufficient history.");
    }
    return result;
  }

  const expected = new Set(expectedTransactionIds.map(String));
  if (result.eligibleHistoryCount < result.requiredHistoryCount || expected.size !== result.eligibleHistoryCount) {
    throw new Error("NexShield ML service returned inconsistent eligible history counts.");
  }
  const returned = new Set();
  for (const assessment of result.assessments) {
    const transactionId = String(assessment.transactionId || "");
    if (!expected.has(transactionId) || returned.has(transactionId)) {
      throw new Error("NexShield ML service returned an unknown or duplicate transaction assessment.");
    }
    if (
      typeof assessment.riskScore !== "number" ||
      !Number.isFinite(assessment.riskScore) ||
      assessment.riskScore < 0 ||
      assessment.riskScore > 100 ||
      !["low", "medium", "high"].includes(assessment.riskLevel) ||
      !Array.isArray(assessment.reasons)
    ) {
      throw new Error("NexShield ML service returned an invalid risk assessment.");
    }
    for (const reason of assessment.reasons) {
      if (
        !reason ||
        typeof reason.code !== "string" ||
        typeof reason.deviation !== "number" ||
        !Number.isFinite(reason.deviation) ||
        reason.deviation < 0 ||
        typeof reason.unit !== "string" ||
        reason.observed === undefined ||
        reason.baseline === undefined ||
        typeof reason.explanation !== "string" ||
        reason.explanation.length === 0
      ) {
        throw new Error("NexShield ML service returned an invalid detection reason.");
      }
    }
    returned.add(transactionId);
  }
  for (const unscored of result.unscoredTransactions) {
    const transactionId = String(unscored?.transactionId || "");
    if (
      !expected.has(transactionId) ||
      returned.has(transactionId) ||
      !Number.isInteger(unscored.availableClassHistory) ||
      unscored.availableClassHistory < 0 ||
      !Number.isInteger(unscored.requiredClassHistory) ||
      unscored.requiredClassHistory < 1 ||
      unscored.availableClassHistory >= unscored.requiredClassHistory ||
      typeof unscored.transactionClass !== "string" ||
      typeof unscored.explanation !== "string" ||
      unscored.explanation.length === 0
    ) {
      throw new Error("NexShield ML service returned an invalid or duplicate unscored transaction.");
    }
    returned.add(transactionId);
  }
  if (returned.size !== expected.size) {
    throw new Error("NexShield ML service did not account for the complete eligible transaction history.");
  }
  if (result.status === "insufficient_class_history" && result.assessments.length !== 0) {
    throw new Error("NexShield ML service scored transactions despite insufficient class history.");
  }
  if (result.status === "scored" && result.assessments.length === 0) {
    throw new Error("NexShield ML service returned a scored status without assessments.");
  }
  return result;
}

export async function fetchEligibleUserTransactions(userId) {
  if (!isDbConnected()) {
    const error = new Error("NexShield analysis requires the MongoDB ledger.");
    error.statusCode = 503;
    throw error;
  }

  const records = await Transaction.find({
    user: userId,
    $and: [
      getActiveTransactionQuery(),
      { status: "Completed" }
    ]
  })
    .select(ANALYZED_TRANSACTION_FIELDS)
    .sort({ date: 1, _id: 1 })
    .lean();

  return records.filter(isNexShieldEligibleTransaction);
}

export async function countEligibleUserTransactions(userId) {
  if (!isDbConnected()) {
    const error = new Error("NexShield analysis requires the MongoDB ledger.");
    error.statusCode = 503;
    throw error;
  }

  return Transaction.countDocuments({
    user: userId,
    $and: [
      getActiveTransactionQuery(),
      { status: "Completed" }
    ]
  });
}

export async function requestNexShieldAnalysis(userId, transactions) {
  const serviceUrl = process.env.NEXSHIELD_ML_SERVICE_URL || "http://127.0.0.1:8001";
  const serviceToken = process.env.NEXSHIELD_SERVICE_TOKEN;
  if (!serviceToken) {
    const error = new Error("NexShield service authentication is not configured.");
    error.statusCode = 503;
    throw error;
  }

  const payload = buildNexShieldPayload(userId, transactions);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 30000);
  let response;
  try {
    response = await fetch(`${serviceUrl.replace(/\/+$/, "")}/v1/analyze`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-NexShield-Service-Token": serviceToken
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
  } catch (fetchError) {
    const error = new Error(
      fetchError.name === "AbortError"
        ? "NexShield ML service request timed out."
        : "NexShield ML service is unavailable."
    );
    error.statusCode = 503;
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    const error = new Error(`NexShield ML service returned HTTP ${response.status}.`);
    error.statusCode = 502;
    throw error;
  }

  let result;
  try {
    result = await response.json();
  } catch {
    const error = new Error("NexShield ML service returned an invalid response.");
    error.statusCode = 502;
    throw error;
  }

  return validateNexShieldResult(
    result,
    userId,
    payload.transactions.map((transaction) => transaction.id),
    payload.minimumHistory
  );
}

export function getMongoUserId(user) {
  const userId = user?._id || user?.id;
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    const error = new Error("An authenticated MongoDB user is required for NexShield.");
    error.statusCode = 401;
    throw error;
  }
  return new mongoose.Types.ObjectId(userId);
}
