import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateAllTimeSpendingMetrics,
  calculateMonthlyFinancialMetrics,
  calculateCategoryBreakdown,
  isInternalTransferTransaction
} from "../../src/services/dashboardService.js";
import {
  createContributionReference,
  normalizeContributionAmount
} from "../../src/services/savingsService.js";

test("monthly metrics include only transactions in the selected calendar month", () => {
  const selectedDate = new Date(2026, 11, 5, 12);
  const metrics = calculateMonthlyFinancialMetrics([
    { type: "expense", amount: 27700, date: new Date(2026, 10, 30, 12) },
    { type: "credit", amount: 50000, date: new Date(2026, 11, 1, 12) },
    { type: "debit", amount: 200, date: new Date(2026, 11, 5, 12) },
    { type: "expense", amount: 900, date: new Date(2027, 0, 1, 12) },
    { type: "expense", amount: 300, date: "not-a-date" }
  ], selectedDate);

  assert.equal(metrics.totalIncome, 50000);
  assert.equal(metrics.totalExpenses, 200);
});

test("monthly metrics return zero flows for invalid inputs", () => {
  assert.equal(calculateMonthlyFinancialMetrics(null).totalExpenses, 0);
  assert.equal(calculateMonthlyFinancialMetrics([], new Date("invalid")).totalIncome, 0);
});

test("monthly and all-time spending exclude transfers and savings allocations", () => {
  const selectedDate = new Date(2026, 11, 5, 12);
  const transactions = [
    { type: "expense", category: "Groceries", amount: 1500, date: new Date(2026, 11, 1, 12) },
    { type: "expense", category: "Bills & Utilities", amount: 650, date: new Date(2026, 11, 2, 12) },
    {
      type: "expense",
      category: "Shopping",
      allocationType: "savings_goal",
      amount: 100,
      date: new Date(2026, 11, 2, 12)
    },
    {
      type: "expense",
      category: "Transfer",
      title: "Transfer to own account",
      paymentMethod: "NexBank Instant Transfer",
      amount: 200,
      date: new Date(2026, 11, 3, 12)
    },
    { type: "expense", category: "Savings Goal", amount: 500, date: new Date(2026, 11, 4, 12) },
    { type: "expense", category: "Shopping", amount: 300, date: new Date(2026, 10, 30, 12) }
  ];

  const monthlyMetrics = calculateMonthlyFinancialMetrics(transactions, selectedDate);
  const allTimeMetrics = calculateAllTimeSpendingMetrics(transactions);

  assert.equal(monthlyMetrics.totalExpenses, 2150);
  assert.equal(allTimeMetrics.totalExpenses, 2450);
  assert.deepEqual(
    calculateCategoryBreakdown(transactions).map(({ category }) => category).sort(),
    ["Bills & Utilities", "Groceries", "Shopping"]
  );
  assert.equal(
    isInternalTransferTransaction(transactions.find((transaction) => transaction.category === "Transfer")),
    true
  );
});

test("contribution client creates unique references and rejects invalid amounts", () => {
  const firstReference = createContributionReference();
  const secondReference = createContributionReference();

  assert.match(firstReference, /^goal-contribution-/);
  assert.notEqual(firstReference, secondReference);
  assert.equal(normalizeContributionAmount("12.5"), 12.5);
  assert.throws(() => normalizeContributionAmount(0), /greater than zero/);
  assert.throws(() => normalizeContributionAmount(-5), /greater than zero/);
  assert.throws(() => normalizeContributionAmount("invalid"), /greater than zero/);
});
