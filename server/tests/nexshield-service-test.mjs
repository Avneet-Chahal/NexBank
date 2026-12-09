import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import RiskAssessment from "../src/models/RiskAssessment.js";
import {
  buildNexShieldPayload,
  getNexShieldAssessmentQuery,
  getNexShieldMinimumHistory,
  isNexShieldEligibleTransaction,
  NEXSHIELD_MODEL_VERSION,
  validateNexShieldResult
} from "../src/services/nexShieldService.js";

function makeTransaction(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(),
    transactionId: "TX-NEXSHIELD-1",
    amount: 1250,
    date: new Date("2026-12-01T10:30:00.000Z"),
    type: "expense",
    category: "Shopping",
    status: "Completed",
    isReversed: false,
    ...overrides
  };
}

test("payload keeps transfers and consumer expenses as distinct transaction classes", () => {
  const consumerExpense = makeTransaction();
  const transfer = makeTransaction({
    transactionId: "TX-NEXSHIELD-2",
    type: "expense",
    category: "Transfer",
    paymentMethod: "NexBank Instant Transfer"
  });
  const savingsAllocation = makeTransaction({
    transactionId: "TX-NEXSHIELD-3",
    type: "expense",
    category: "Savings Goal Allocation",
    channel: "Transfer",
    allocationType: "savings_goal"
  });

  const payload = buildNexShieldPayload("user-1", [consumerExpense, transfer, savingsAllocation]);

  assert.equal(payload.transactions[0].transactionClass, "consumer_expense");
  assert.equal(payload.transactions[1].transactionClass, "transfer");
  assert.equal(payload.transactions[2].transactionClass, "savings_goal_allocation");
  assert.equal(payload.transactions[0].amount, consumerExpense.amount);
  assert.equal(payload.minimumHistory, 10);
  assert.equal(buildNexShieldPayload("user-1", [consumerExpense], 14).minimumHistory, 14);
});

test("payload excludes reversed, failed, and pending transactions", () => {
  const completed = makeTransaction();
  const reversed = makeTransaction({
    transactionId: "TX-NEXSHIELD-2",
    status: "Reversed",
    isReversed: true
  });
  const pending = makeTransaction({
    transactionId: "TX-NEXSHIELD-3",
    status: "Pending"
  });

  assert.equal(isNexShieldEligibleTransaction(completed), true);
  assert.equal(isNexShieldEligibleTransaction(reversed), false);
  assert.equal(isNexShieldEligibleTransaction(pending), false);
  assert.equal(buildNexShieldPayload("user-1", [completed, reversed, pending]).transactions.length, 1);
});

test("imported transactions are not excluded based on source or description", () => {
  const imported = makeTransaction({
    sourceType: "imported",
    importBatch: new mongoose.Types.ObjectId(),
    title: "Import Test Transaction"
  });

  const payload = buildNexShieldPayload("user-1", [imported]);

  assert.equal(payload.transactions.length, 1);
  assert.equal(payload.transactions[0].transactionClass, "consumer_expense");
});

test("model response validation rejects foreign and duplicate transaction assessments", () => {
  const expectedIds = Array.from({ length: 14 }, () => new mongoose.Types.ObjectId().toString());
  const base = {
    status: "scored",
    userId: "user-1",
    modelVersion: "nexshield-isolation-forest-v2",
    eligibleHistoryCount: expectedIds.length,
    requiredHistoryCount: 10,
    assessments: expectedIds.map((transactionId) => ({
      transactionId,
      riskScore: 62.5,
      riskLevel: "low",
      reasons: []
    })),
    unscoredTransactions: []
  };

  assert.doesNotThrow(() => validateNexShieldResult(base, "user-1", expectedIds));
  assert.throws(
    () => validateNexShieldResult({ ...base, userId: "other-user" }, "user-1", expectedIds),
    /unexpected user/
  );
  assert.throws(
    () => validateNexShieldResult({
      ...base,
      assessments: [base.assessments[0], base.assessments[0], ...base.assessments.slice(2)]
    }, "user-1", expectedIds),
    /unknown or duplicate/
  );
  assert.throws(
    () => validateNexShieldResult({ ...base, modelVersion: "unknown-version" }, "user-1", expectedIds),
    /unsupported model version/
  );
  assert.throws(
    () => validateNexShieldResult({ ...base, requiredHistoryCount: 30 }, "user-1", expectedIds),
    /mismatched history requirements/
  );
  assert.throws(
    () => validateNexShieldResult({
      ...base,
      assessments: base.assessments.slice(1)
    }, "user-1", expectedIds),
    /complete eligible transaction history/
  );
  assert.throws(
    () => validateNexShieldResult({
      ...base,
      modelVersion: "nexshield-isolation-forest-v1",
      unscoredTransactions: undefined
    }, "user-1", expectedIds),
    /unsupported model version/
  );
});

test("validates scored and sparse-class transactions as a complete partition", () => {
  const expectedIds = Array.from({ length: 10 }, (_, index) =>
    new mongoose.Types.ObjectId().toString()
  );
  const result = {
    status: "scored",
    userId: "user-1",
    modelVersion: NEXSHIELD_MODEL_VERSION,
    eligibleHistoryCount: 10,
    requiredHistoryCount: 10,
    assessments: expectedIds.slice(0, 6).map((transactionId) => ({
      transactionId,
      riskScore: 0,
      riskLevel: "low",
      reasons: []
    })),
    unscoredTransactions: expectedIds.slice(6).map((transactionId) => ({
      transactionId,
      transactionClass: "transfer",
      availableClassHistory: 4,
      requiredClassHistory: 5,
      explanation: "Only 4 comparable transfers are available; no risk score was assigned."
    }))
  };

  assert.doesNotThrow(() => validateNexShieldResult(result, "user-1", expectedIds));
  assert.throws(
    () => validateNexShieldResult({
      ...result,
      unscoredTransactions: result.unscoredTransactions.slice(1)
    }, "user-1", expectedIds),
    /complete eligible transaction history/
  );
  assert.throws(
    () => validateNexShieldResult({
      ...result,
      unscoredTransactions: [{
        ...result.unscoredTransactions[0],
        availableClassHistory: 5
      }, ...result.unscoredTransactions.slice(1)]
    }, "user-1", expectedIds),
    /invalid or duplicate unscored transaction/
  );
});

test("insufficient-history results cannot contain assessments", () => {
  const result = {
    status: "insufficient_history",
    userId: "user-1",
    modelVersion: NEXSHIELD_MODEL_VERSION,
    eligibleHistoryCount: 9,
    requiredHistoryCount: 10,
    assessments: [],
    unscoredTransactions: []
  };

  assert.doesNotThrow(() => validateNexShieldResult(result, "user-1", []));
  assert.throws(
    () => validateNexShieldResult({
      ...result,
      assessments: [{ transactionId: "unexpected" }]
    }, "user-1", []),
    /without sufficient history/
  );
});

test("assessment reads and summaries are scoped to model version 2", () => {
  assert.equal(NEXSHIELD_MODEL_VERSION, "nexshield-isolation-forest-v2");
  assert.deepEqual(getNexShieldAssessmentQuery("user-1"), {
    user: "user-1",
    modelVersion: "nexshield-isolation-forest-v2"
  });
});

test("Node summary minimum defaults to 10 and cannot be configured below 10", () => {
  const original = process.env.NEXSHIELD_MIN_HISTORY;
  try {
    delete process.env.NEXSHIELD_MIN_HISTORY;
    assert.equal(getNexShieldMinimumHistory(), 10);
    process.env.NEXSHIELD_MIN_HISTORY = "5";
    assert.equal(getNexShieldMinimumHistory(), 10);
    process.env.NEXSHIELD_MIN_HISTORY = "14";
    assert.equal(getNexShieldMinimumHistory(), 14);
  } finally {
    if (original === undefined) delete process.env.NEXSHIELD_MIN_HISTORY;
    else process.env.NEXSHIELD_MIN_HISTORY = original;
  }
});

test("risk assessment schema enforces one record per user, transaction, and model version", () => {
  const uniqueIndex = RiskAssessment.schema.indexes().find(([fields, options]) =>
    fields.user === 1 &&
    fields.transaction === 1 &&
    fields.modelVersion === 1 &&
    options.unique === true
  );

  assert.ok(uniqueIndex);
});
