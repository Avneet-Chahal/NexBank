import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateFinancialInsights,
  calculateSavingsGoalProgress
} from "../src/services/financialInsightsCalculations.js";
import { calculateBudgetStatus } from "../../src/services/budgetService.js";
import { fetchFinancialInsights } from "../../src/services/analyticsService.js";

const transactions = [
  { type: "income", category: "Salary", amount: 50000, date: "2026-10-01" },
  { type: "expense", category: "Shopping", amount: 6000, date: "2026-08-31" },
  { type: "expense", category: "Shopping", amount: 20000, date: "2026-10-15" },
  { type: "expense", category: "Shopping", amount: 200, date: "2026-12-01" },
  { type: "expense", category: "Bills & Utilities", amount: 1750, date: "2026-12-10" },
  {
    type: "expense",
    category: "Transfer",
    title: "Transfer to own account",
    amount: 200,
    date: "2026-12-11"
  },
  {
    type: "expense",
    category: "Shopping",
    allocationType: "savings_goal",
    amount: 3000,
    date: "2026-12-12"
  },
  { type: "expense", category: "Savings Goal", amount: 2500, date: "2026-12-13" },
  { type: "expense", category: "Shopping", amount: 999, date: "2026-12-14", status: "reversed" }
];

const goalStatusNow = new Date("2026-12-05T18:24:08.066Z");

test("incomplete savings goals with passed target dates are overdue", () => {
  const progress = calculateSavingsGoalProgress({
    targetAmount: 10000,
    savedAmount: 5000,
    createdAt: "2026-10-01",
    targetDate: "2026-12-04"
  }, goalStatusNow);

  assert.equal(progress.status, "Overdue");
  assert.equal(progress.isOverdue, true);
  assert.equal(progress.timeProgressPct, 100);
});

test("the target calendar date itself is not overdue", () => {
  const progress = calculateSavingsGoalProgress({
    targetAmount: 10000,
    savedAmount: 5000,
    createdAt: "2026-11-01",
    targetDate: "2026-12-05"
  }, goalStatusNow);

  assert.equal(progress.status, "Behind Schedule");
  assert.equal(progress.isOverdue, false);
  assert.equal(progress.timeProgressPct, 100);
});

test("savings goals behind expected date-based progress are behind schedule", () => {
  const progress = calculateSavingsGoalProgress({
    targetAmount: 10000,
    savedAmount: 3000,
    createdAt: "2026-11-01",
    targetDate: "2026-12-31"
  }, goalStatusNow);

  assert.equal(progress.status, "Behind Schedule");
  assert.equal(progress.isBehind, true);
  assert.equal(progress.timeProgressPct, 56.7);
});

test("savings goals meeting expected date-based progress are on track", () => {
  const progress = calculateSavingsGoalProgress({
    targetAmount: 10000,
    savedAmount: 6000,
    createdAt: "2026-11-01",
    targetDate: "2026-12-31"
  }, goalStatusNow);

  assert.equal(progress.status, "On Track");
  assert.equal(progress.isBehind, false);
});

test("completed savings goals take precedence over deadline status", () => {
  const progress = calculateSavingsGoalProgress({
    targetAmount: 10000,
    savedAmount: 10000,
    isCompleted: true,
    createdAt: "2026-10-01",
    targetDate: "2026-12-04"
  }, goalStatusNow);

  assert.equal(progress.status, "Completed");
  assert.equal(progress.isCompleted, true);
  assert.equal(progress.isOverdue, false);
});

test("consumer spending includes purchases and bills, excluding transfers and goal allocations", () => {
  const insights = calculateFinancialInsights({
    transactions,
    now: new Date("2027-01-15T12:00:00Z")
  });

  assert.equal(insights.summary.totalExpense, 27950);
  assert.deepEqual(
    insights.categoryBreakdown.map(({ category, total }) => [category, total]),
    [["Shopping", 26200], ["Bills & Utilities", 1750]]
  );
  assert.equal(insights.categoryBreakdown.reduce((sum, item) => sum + item.percentage, 0), 100);
  assert.deepEqual(
    insights.monthlyTrends.map(({ month }) => month),
    ["2026-08", "2026-10", "2026-12"]
  );
  assert.equal(insights.monthlyTrends.find(({ month }) => month === "2026-12").expense, 1950);
});

test("month-over-month calculations return no baseline when the prior calendar month is zero", () => {
  const insights = calculateFinancialInsights({
    transactions: [
      { type: "income", amount: 2500, date: "2027-01-01" },
      { type: "expense", category: "Bills", amount: 250, date: "2027-01-31" }
    ],
    now: new Date("2027-01-15T12:00:00Z")
  });

  assert.equal(insights.momComparison.currentMonth, "2027-01");
  assert.equal(insights.momComparison.previousMonth, "2026-12");
  assert.equal(insights.momComparison.incomeChange, null);
  assert.equal(insights.momComparison.expenseChange, null);
  assert.equal(insights.momComparison.savingsChange, null);
});

test("December month-over-month comparison uses calendar dates and consumer income and expense", () => {
  const insights = calculateFinancialInsights({
    transactions: [
      { type: "credit", category: "Salary", amount: 10000, date: "2026-11-01" },
      { type: "debit", category: "Shopping", amount: 3000, date: "2026-11-30" },
      { type: "expense", category: "Shopping", allocationType: "savings_goal", amount: 2000, date: "2026-11-15" },
      { type: "expense", category: "Transfer", amount: 500, date: "2026-11-20" },
      { type: "income", category: "Salary", amount: 15000, date: "2026-12-01" },
      { type: "expense", category: "Bills & Utilities", channel: "BillPay", amount: 4000, date: "2026-12-31" }
    ],
    now: new Date("2026-12-15T12:00:00Z")
  });

  assert.equal(insights.momComparison.currentMonth, "2026-12");
  assert.equal(insights.momComparison.previousMonth, "2026-11");
  assert.equal(insights.momComparison.incomeChange, 50);
  assert.equal(insights.momComparison.expenseChange, 33.3);
  assert.equal(insights.momComparison.savingsChange, 57.1);
});

test("same-category budgets reconcile against their own calendar month", () => {
  const insights = calculateFinancialInsights({
    transactions,
    budgets: [
      { _id: "aug-shopping", category: "Shopping", amount: 10000, month: "2026-08" },
      { _id: "dec-shopping", category: "Shopping", amount: 4500, month: "2026-12" }
    ],
    now: new Date("2027-01-15T12:00:00Z")
  });

  assert.deepEqual(
    insights.budgetUtilization.map(({ id, spentAmount }) => [id, spentAmount]),
    [["aug-shopping", 6000], ["dec-shopping", 200]]
  );
});

test("budget status uses consumer expenses, the budget month, and actual transaction dates", () => {
  const budget = { category: "Shopping", amount: 10000, month: "2026-08" };
  const status = calculateBudgetStatus(budget, [
    { type: "expense", category: "Shopping", amount: 6000, date: "2026-08-31T23:59:59Z" },
    { type: "expense", category: "Shopping", amount: 200, date: "2026-09-01T00:00:00Z" },
    { type: "expense", category: "Shopping", allocationType: "savings_goal", amount: 500, date: "2026-08-20" },
    { type: "transfer", category: "Shopping", amount: 300, date: "2026-08-21" },
    { type: "expense", category: "Shopping", amount: 1000, date: "2026-08-22", status: "reversed" }
  ]);

  assert.equal(status.spent, 6000);
  assert.equal(status.remaining, 4000);
  assert.equal(status.percentage, 60);
  assert.equal(status.status, "normal");
});

test("transaction dates at calendar-month boundaries remain assigned to their recorded month", () => {
  const insights = calculateFinancialInsights({
    transactions: [
      { type: "expense", category: "Shopping", amount: 10, date: "2026-08-31T23:59:59-07:00" },
      { type: "expense", category: "Shopping", amount: 20, date: "2026-09-01T00:00:00Z" }
    ],
    now: new Date("2026-09-15T12:00:00Z")
  });

  assert.deepEqual(
    insights.monthlyTrends.map(({ month, expense }) => [month, expense]),
    [["2026-08", 10], ["2026-09", 20]]
  );
});

test("analytics API errors surface instead of returning demo financial values", async () => {
  const originalFetch = globalThis.fetch;
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: () => null }
  });
  globalThis.fetch = async (url) => {
    assert.match(url, /\/analytics\/financial-insights$/);
    return {
      ok: false,
      status: 503,
      json: async () => ({ error: { message: "Ledger database disconnected." } })
    };
  };

  try {
    await assert.rejects(fetchFinancialInsights(), /Ledger database disconnected/);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalStorage) {
      Object.defineProperty(globalThis, "localStorage", originalStorage);
    } else {
      delete globalThis.localStorage;
    }
  }
});
