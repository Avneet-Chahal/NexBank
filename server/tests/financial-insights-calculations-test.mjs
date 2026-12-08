import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateFinancialInsights,
  calculateSavingsGoalProgress
} from "../src/services/financialInsightsCalculations.js";
import { calculateFinancialReportMetrics } from "../src/services/financialReportCalculations.js";
import { calculateBudgetStatus } from "../../src/services/budgetService.js";
import { fetchFinancialInsights } from "../../src/services/analyticsService.js";
import { generateDeterministicRuleExplanation } from "../src/services/aiProvider.js";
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
  calculateWhatIfScenario,
  calculateCategorySpending,
  calculateMonthlyCashflow,
  classifyFinancialIntent,
  parseNaturalDateRange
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

test("NexAI consumer spending matches Reports and excludes transfers, allocations, and reversed rows", async () => {
  const originalFind = Transaction.find;
  const userId = "6a0000000000000000000001";
  const otherUserId = "6a0000000000000000000002";
  const records = [
    { user: userId, type: "expense", category: "Bills & Utilities", amount: 1750, date: "2026-12-04", status: "Completed", sourceType: "imported" },
    { user: userId, type: "debit", category: "Shopping", amount: 699, date: "2026-12-05", status: "Completed", sourceType: "imported" },
    { user: userId, type: "expense", category: "Transfer", title: "Internal Transfer", amount: 200, date: "2026-12-05", status: "Completed" },
    { user: userId, type: "expense", category: "Savings Goal Allocation", allocationType: "savings_goal", amount: 3000, date: "2026-12-05", status: "Completed" },
    { user: userId, type: "expense", category: "Savings Goal Allocation", allocationType: "savings_goal", amount: 2500, date: "2026-12-05", status: "Completed" },
    { user: userId, type: "expense", category: "Shopping", amount: 3000, date: "2026-12-06", status: "Reversed", isReversed: true },
    { user: userId, type: "credit", category: "Salary", amount: 50000, date: "2026-10-26", status: "Completed" },
    { user: userId, type: "income", category: "Transfer", title: "Internal Transfer", amount: 10000, date: "2026-11-15", status: "Completed" },
    { user: otherUserId, type: "expense", category: "Shopping", amount: 99999, date: "2026-12-05", status: "Completed" }
  ];
  const queries = [];
  Transaction.find = (query) => {
    queries.push(query);
    return {
      select() {
        return this;
      },
      async lean() {
        return records.filter((transaction) =>
          String(transaction.user) === String(query.user) &&
          new Date(transaction.date) >= query.date.$gte &&
          new Date(transaction.date) <= query.date.$lte
        );
      }
    };
  };

  try {
    const now = new Date(2026, 11, 8, 12);
    const expenseIntent = classifyFinancialIntent("What were my expenses in December 2026?", now);
    assert.equal(expenseIntent.queryType, "TOP_SPENDING_CATEGORIES");
    assert.equal(expenseIntent.dateRange.start.getTime(), new Date(2026, 11, 1).getTime());
    assert.equal(expenseIntent.dateRange.end.getTime(), new Date(2026, 11, 31, 23, 59, 59, 999).getTime());

    const monthlyIncomeIntent = classifyFinancialIntent(
      "How much income did I receive in December 2026?",
      now
    );
    assert.equal(monthlyIncomeIntent.queryType, "INCOME_SUMMARY");
    assert.equal(monthlyIncomeIntent.dateRange.start.getTime(), expenseIntent.dateRange.start.getTime());
    assert.equal(monthlyIncomeIntent.dateRange.end.getTime(), expenseIntent.dateRange.end.getTime());

    const annualIncomeIntent = classifyFinancialIntent("annual income I received", now);
    assert.equal(annualIncomeIntent.queryType, "INCOME_SUMMARY");
    assert.equal(annualIncomeIntent.dateRange.start.getTime(), new Date(2026, 0, 1).getTime());
    assert.equal(annualIncomeIntent.dateRange.end.getTime(), new Date(2026, 11, 31, 23, 59, 59, 999).getTime());

    const decemberCategories = await calculateCategorySpending(userId, expenseIntent.dateRange);
    const decemberCashflow = await calculateMonthlyCashflow(userId, monthlyIncomeIntent.dateRange);
    const report = calculateFinancialReportMetrics(
      records.filter((transaction) =>
        String(transaction.user) === userId &&
        new Date(transaction.date) >= expenseIntent.dateRange.start &&
        new Date(transaction.date) <= expenseIntent.dateRange.end
      )
    );
    assert.equal(decemberCategories.totalExpenditure, report.summary.totalExpense);
    assert.equal(decemberCategories.totalExpenditure, 2449);
    assert.deepEqual(
      decemberCategories.allCategories.map(({ category, amount }) => [category, amount]),
      [["Bills & Utilities", 1750], ["Shopping", 699]]
    );
    assert.equal(decemberCashflow.totalIncome, 0);
    assert.equal(decemberCashflow.totalExpenses, 2449);

    const annualCashflow = await calculateMonthlyCashflow(userId, annualIncomeIntent.dateRange);
    assert.equal(annualCashflow.totalIncome, 50000);
    assert.equal(annualCashflow.totalExpenses, 2449);

    const shoppingScenario = await calculateWhatIfScenario(
      userId,
      "Shopping",
      20,
      expenseIntent.dateRange
    );
    assert.equal(shoppingScenario.currentMonthlySpending, 699);
    assert.equal(shoppingScenario.projectedMonthlySavings, 139.8);
    assert.equal(shoppingScenario.hasRecordedSpending, true);

    const emptyScenario = await calculateWhatIfScenario(
      userId,
      "Travel",
      20,
      expenseIntent.dateRange
    );
    assert.equal(emptyScenario.currentMonthlySpending, 0);
    assert.equal(emptyScenario.hasRecordedSpending, false);
    const emptyScenarioExplanation = generateDeterministicRuleExplanation({
      user: { name: "Test User" },
      userPrompt: "What if I reduce Travel spending by 20%?",
      queryType: "WHAT_IF_SCENARIO",
      financialData: emptyScenario
    }).explanation;
    assert.match(emptyScenarioExplanation, /no recorded consumer spending in \*\*Travel\*\*/i);

    assert.ok(queries.length >= 5);
    for (const query of queries) {
      assert.equal(String(query.user), userId);
      assert.equal(query.isReversed.$ne, true);
      assert.equal(query.status.$not.test("Reverted"), true);
      assert.equal(query.status.$not.test("REVERSED"), true);
      assert.equal(query.status.$not.test("Completed"), false);
      assert.equal(query.status.$not.test("Cancelled"), true);
      assert.equal(query.status.$not.test("Failed"), true);
    }
  } finally {
    Transaction.find = originalFind;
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
