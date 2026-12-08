import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateFinancialInsights,
  calculateSavingsGoalProgress
} from "../src/services/financialInsightsCalculations.js";
import { calculateFinancialReportMetrics } from "../src/services/financialReportCalculations.js";
import { calculateBudgetStatus } from "../../src/services/budgetService.js";
import { fetchFinancialInsights } from "../../src/services/analyticsService.js";
import {
  calculateAllTimeSpendingMetrics,
  calculateCategoryBreakdown,
  calculateFinancialMetrics,
  calculateMonthlyFinancialMetrics,
  calculateMonthlyTrends,
  filterAndSortTransactions
} from "../../src/services/dashboardService.js";
import Transaction from "../src/models/Transaction.js";
import {
  calculateCategorySpending,
  calculateMonthlyCashflow
} from "../src/services/financialQueryService.js";
import {
  getFinancialTransactionTypeLabel,
  isCreditTransaction,
  isDebitTransaction,
  isEligibleFinancialTransaction
} from "../../shared/financialTransactionRules.js";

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

test("December report excludes transfers and savings allocations from consumer expense metrics", () => {
  const decemberTransactions = [
    { _id: "shopping", type: "expense", category: "Shopping", amount: 699, date: "2026-12-01" },
    { _id: "bills", type: "expense", category: "Bills & Utilities", amount: 1750, date: "2026-12-10" },
    { _id: "transfer", type: "expense", category: "Transfer", amount: 200, date: "2026-12-11" },
    {
      _id: "goal-allocation",
      type: "expense",
      category: "Shopping",
      allocationType: "savings_goal",
      amount: 3000,
      date: "2026-12-12"
    },
    { _id: "goal-category", type: "expense", category: "Savings Goal", amount: 2500, date: "2026-12-13" },
    { _id: "next-month", type: "expense", category: "Shopping", amount: 1000, date: "2027-01-01" }
  ];
  const decemberOnly = decemberTransactions.filter(({ date }) => date.startsWith("2026-12-"));
  const report = calculateFinancialReportMetrics(decemberOnly);

  assert.deepEqual(report.summary, {
    totalIncome: 0,
    incomeCount: 0,
    totalExpense: 2449,
    expenseCount: 2,
    netSavings: -2449,
    savingsRate: null,
    transactionCount: 5
  });
  assert.deepEqual(
    report.categoryBreakdown.map(({ category, total, percentage }) => [category, total, percentage]),
    [["Bills & Utilities", 1750, 71.5], ["Shopping", 699, 28.5]]
  );
  assert.deepEqual(
    decemberOnly.map(({ _id, type }) => [_id, type]),
    [
      ["shopping", "expense"],
      ["bills", "expense"],
      ["transfer", "expense"],
      ["goal-allocation", "expense"],
      ["goal-category", "expense"]
    ]
  );
  assert.equal(getFinancialTransactionTypeLabel(decemberOnly[2]), "expense (transfer)");
  assert.equal(getFinancialTransactionTypeLabel(decemberOnly[3]), "expense (savings goal allocation)");
  assert.equal(getFinancialTransactionTypeLabel(decemberOnly[4]), "expense (savings goal allocation)");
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

test("reversed import duplicates do not affect Dashboard, charts, reports, insights, or budgets", () => {
  const originalRows = [
    { type: "expense", category: "Shopping", amount: 1000, date: "2026-08-01", transactionId: "ORIGINAL-01" },
    { type: "expense", category: "Shopping", amount: 5000, date: "2026-08-01", transactionId: "ORIGINAL-02" },
    { type: "income", category: "Salary", amount: 50000, date: "2026-10-26", transactionId: "ORIGINAL-03" },
    { type: "expense", category: "Shopping", amount: 20000, date: "2026-10-26", transactionId: "ORIGINAL-04" },
    { type: "expense", category: "Bills & Utilities", amount: 1500, date: "2026-12-04", transactionId: "ORIGINAL-05" },
    { type: "expense", category: "Shopping", amount: 200, date: "2026-12-05", transactionId: "ORIGINAL-06" },
    { type: "expense", category: "Transfer", amount: 200, date: "2026-12-05", transactionId: "ORIGINAL-07" },
    { type: "expense", category: "Bills & Utilities", amount: 250, date: "2026-12-05", transactionId: "ORIGINAL-08" },
    { type: "expense", category: "Savings Goal Allocation", allocationType: "savings_goal", amount: 3000, date: "2026-12-05", transactionId: "ORIGINAL-09" },
    { type: "expense", category: "Savings Goal Allocation", allocationType: "savings_goal", amount: 2500, date: "2026-12-05", transactionId: "ORIGINAL-10" },
    { type: "expense", category: "Subscriptions", amount: 499, date: "2026-12-08", transactionId: "ORIGINAL-11" }
  ];
  const reversedImportRows = originalRows.map((transaction) => ({
    ...transaction,
    type: transaction.type === "income" ? "credit" : "debit",
    status: "Reversed",
    isReversed: true,
    importBatch: "6b181120abd4ae39996840a7"
  }));
  const ledger = [...originalRows, ...reversedImportRows];

  const monthlyMetrics = calculateMonthlyFinancialMetrics(
    ledger,
    new Date("2026-12-15T12:00:00Z")
  );
  assert.equal(monthlyMetrics.totalExpenses, 2449);
  assert.equal(monthlyMetrics.totalIncome, 0);

  const allTimeMetrics = calculateAllTimeSpendingMetrics(ledger);
  assert.equal(allTimeMetrics.totalExpenses, 28449);
  assert.equal(allTimeMetrics.totalIncome, 50000);
  assert.deepEqual(
    calculateMonthlyTrends(ledger).monthlyData.map(({ monthKey, expense }) => [monthKey, expense]),
    [["2026-08", 6000], ["2026-10", 20000], ["2026-12", 2449]]
  );
  assert.deepEqual(
    calculateCategoryBreakdown(ledger).map(({ category, total }) => [category, total]),
    [["Shopping", 26200], ["Bills & Utilities", 1750], ["Subscriptions", 499]]
  );

  const decemberReport = calculateFinancialReportMetrics(
    ledger.filter((transaction) => transaction.date.startsWith("2026-12"))
  );
  assert.equal(decemberReport.summary.totalExpense, 2449);
  assert.equal(decemberReport.summary.expenseCount, 4);
  const insights = calculateFinancialInsights({ transactions: ledger, now: new Date("2027-01-15T12:00:00Z") });
  assert.equal(insights.summary.totalExpense, 28449);
  assert.equal(insights.summary.totalIncome, 50000);

  const shoppingBudget = calculateBudgetStatus(
    { category: "Shopping", amount: 1000, month: "2026-12" },
    ledger
  );
  assert.equal(shoppingBudget.spent, 200);

  const legacyBalance = calculateFinancialMetrics([
    { type: "income", amount: 50000, date: "2026-10-26", status: "Reverted" },
    { type: "expense", amount: 2449, date: "2026-12-04", isReversed: true },
    { type: "income", amount: 100, date: "2026-12-01", status: "Completed" }
  ], 1500);
  assert.equal(legacyBalance.totalIncome, 100);
  assert.equal(legacyBalance.totalExpenses, 0);

  const visibleRows = filterAndSortTransactions(ledger);
  assert.equal(visibleRows.length, 22);
  assert.ok(visibleRows.some((transaction) => transaction.status === "Reversed"));
  assert.equal(isEligibleFinancialTransaction({ status: "Reverted" }), false);
});

test("reversed credits and debits preserve their direction while staying out of active totals", () => {
  const reversedCredit = { type: "credit", amount: 50000, status: "Reversed", isReversed: true };
  const reversedDebit = { type: "debit", amount: 1250, status: "Reversed", isReversed: true };

  assert.equal(isCreditTransaction(reversedCredit), true);
  assert.equal(isDebitTransaction(reversedCredit), false);
  assert.equal(isCreditTransaction(reversedDebit), false);
  assert.equal(isDebitTransaction(reversedDebit), true);
  assert.equal(isEligibleFinancialTransaction(reversedCredit), false);
  assert.equal(isEligibleFinancialTransaction(reversedDebit), false);
  assert.equal(calculateFinancialMetrics([reversedCredit, reversedDebit]).totalIncome, 0);
  assert.equal(calculateFinancialMetrics([reversedCredit, reversedDebit]).totalExpenses, 0);
});

test("Mongo financial category and cashflow queries exclude reversed and reverted entries", async () => {
  const originalAggregate = Transaction.aggregate;
  const pipelines = [];
  Transaction.aggregate = async (pipeline) => {
    pipelines.push(pipeline);
    return [];
  };

  try {
    const userId = "6a0000000000000000000001";
    const dateRange = {
      start: new Date("2026-12-01T00:00:00Z"),
      end: new Date("2026-12-31T23:59:59Z"),
      label: "December 2026"
    };
    await calculateCategorySpending(userId, dateRange);
    await calculateMonthlyCashflow(userId, dateRange);

    assert.equal(pipelines.length, 2);
    for (const pipeline of pipelines) {
      const match = pipeline[0].$match;
      assert.equal(match.isReversed.$ne, true);
      assert.equal(match.status.$not.test("Reverted"), true);
      assert.equal(match.status.$not.test("REVERSED"), true);
      assert.equal(match.status.$not.test("Completed"), false);
      assert.equal(match.status.$not.test("Cancelled"), true);
      assert.equal(match.status.$not.test("Failed"), true);
    }
  } finally {
    Transaction.aggregate = originalAggregate;
  }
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
