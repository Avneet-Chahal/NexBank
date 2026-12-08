import mongoose from "mongoose";
import Transaction from "../models/Transaction.js";
import Account from "../models/Account.js";
import Budget from "../models/Budget.js";
import SavingsGoal from "../models/SavingsGoal.js";
import RecurringPayment from "../models/RecurringPayment.js";
import { isDbConnected } from "../config/db.js";
import { getActiveTransactionQuery } from "../utils/activeTransactionQuery.js";

/**
 * NexBank Phase 8 – Financial Query Engine
 *
 * Authoritative, deterministic calculations powered strictly by MongoDB aggregation pipelines.
 * Never executes arbitrary LLM-generated code or hallucinates financial figures.
 */

// Supported Query Types
export const QUERY_TYPES = {
  TOP_SPENDING_CATEGORIES: "TOP_SPENDING_CATEGORIES",
  MONTH_OVER_MONTH_COMPARISON: "MONTH_OVER_MONTH_COMPARISON",
  INCOME_SUMMARY: "INCOME_SUMMARY",
  SAVINGS_RATE: "SAVINGS_RATE",
  CATEGORY_INCREASE: "CATEGORY_INCREASE",
  RECURRING_COMMITMENTS: "RECURRING_COMMITMENTS",
  SAVINGS_GOAL_ADVICE: "SAVINGS_GOAL_ADVICE",
  BUDGET_UTILIZATION: "BUDGET_UTILIZATION",
  FINANCIAL_HEALTH_SUMMARY: "FINANCIAL_HEALTH_SUMMARY",
  WHAT_IF_SCENARIO: "WHAT_IF_SCENARIO",
  GENERAL_FINANCIAL_HELP: "GENERAL_FINANCIAL_HELP",
  UNKNOWN_QUERY: "UNKNOWN_QUERY"
};

/**
 * Natural language intent parser
 * Maps customer prompt to a recognized query type and extracts query parameters
 */
export function classifyFinancialIntent(userInput = "") {
  const text = String(userInput).toLowerCase().trim();

  // 1. Top Spending Categories
  if (
    /top\s+(spending|categories|expenses|five|5|three|3)/i.test(text) ||
    /where\s+(did\s+i|do\s+i)\s+spend\s+(the\s+)?most/i.test(text) ||
    /biggest\s+expense/i.test(text) ||
    /highest\s+(spending|category)/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.TOP_SPENDING_CATEGORIES,
      dateRange: parseNaturalDateRange(text),
      limit: /top\s+([3-9]|10)/i.exec(text) ? parseInt(/top\s+([3-9]|10)/i.exec(text)[1], 10) : 5
    };
  }

  // 2. Month Over Month Comparison
  if (
    /compare.*(month|expenses|spending)/i.test(text) ||
    /month\s+over\s+month|mom/i.test(text) ||
    /compared\s+to\s+(last|previous)\s+month/i.test(text) ||
    /spending\s+diff(erence)?/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.MONTH_OVER_MONTH_COMPARISON,
      ...extractMonthsForComparison(text)
    };
  }

  // 3. Category Increase
  if (
    /which\s+category.*increased/i.test(text) ||
    /category.*(increased|grew|jumped)\s+(the\s+)?most/i.test(text) ||
    /biggest\s+increase\s+in\s+spending/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.CATEGORY_INCREASE,
      ...extractMonthsForComparison(text)
    };
  }

  // 4. Income Summary
  if (
    /how\s+much\s+(income|money\s+did\s+i\s+(make|earn|receive)|salary|deposit)/i.test(text) ||
    /total\s+(income|earnings|inflows|credits)/i.test(text) ||
    /income\s+received/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.INCOME_SUMMARY,
      dateRange: parseNaturalDateRange(text)
    };
  }

  // 5. Savings Rate
  if (
    /savings?\s+rate/i.test(text) ||
    /how\s+much\s+(am\s+i|did\s+i)\s+sav(e|ing)\s+(as\s+a\s+percentage|%)/i.test(text) ||
    /percent(age)?\s+of\s+income\s+saved/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.SAVINGS_RATE,
      dateRange: parseNaturalDateRange(text)
    };
  }

  // 6. Recurring Commitments & Subscriptions
  if (
    /recurring|subscription|monthly\s+bills?|fixed\s+costs?|regular\s+payments?/i.test(text) ||
    /how\s+much.*(subscriptions?|netflix|recurring).*cost/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.RECURRING_COMMITMENTS
    };
  }

  // 7. Savings Goal Advice
  if (
    /savings?\s+goal/i.test(text) ||
    /how\s+much\s+should\s+i\s+save.*goal/i.test(text) ||
    /reach\s+my\s+goal/i.test(text) ||
    /goal\s+recommendation/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.SAVINGS_GOAL_ADVICE,
      goalName: extractTargetGoalName(text)
    };
  }

  // 8. Budget Utilization
  if (
    /budget/i.test(text) ||
    /am\s+i\s+over\s+budget/i.test(text) ||
    /budget\s+(limits?|utilization|status|spent)/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.BUDGET_UTILIZATION,
      month: parseMonthString(text)
    };
  }

  // 9. What-If Scenario
  if (
    /what\s+if/i.test(text) ||
    /if\s+i\s+(cut|reduce|save)\s+.*by/i.test(text) ||
    /scenario/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.WHAT_IF_SCENARIO,
      ...extractWhatIfParams(text)
    };
  }

  // 10. Financial Health Summary
  if (
    /summary|overview|health|financial\s+status|financial\s+standing|how\s+am\s+i\s+doing/i.test(text) ||
    /overall\s+picture/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.FINANCIAL_HEALTH_SUMMARY
    };
  }

  // 11. General Financial Help / Greetings
  if (
    /^(hi|hello|hey|help|what\s+can\s+you\s+do|capabilities|who\s+are\s+you|guide)/i.test(text)
  ) {
    return {
      queryType: QUERY_TYPES.GENERAL_FINANCIAL_HELP
    };
  }

  return {
    queryType: QUERY_TYPES.UNKNOWN_QUERY,
    originalText: text
  };
}

/**
 * Natural language date range interpreter
 */
export function parseNaturalDateRange(text = "") {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0-indexed

  // "last month" / "previous month"
  if (/last\s+month|previous\s+month/i.test(text)) {
    const prevMonthDate = new Date(currentYear, currentMonth - 1, 1);
    const start = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth(), 1);
    const end = new Date(prevMonthDate.getFullYear(), prevMonthDate.getMonth() + 1, 0, 23, 59, 59, 999);
    return {
      label: start.toLocaleString("default", { month: "long", year: "numeric" }),
      start,
      end
    };
  }

  // Specific month check: e.g. "March 2026", "April"
  const monthMatch = text.match(/(january|february|march|april|may|june|july|august|september|october|november|december)\s*(\d{4})?/i);
  if (monthMatch) {
    const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
    const mIdx = monthNames.indexOf(monthMatch[1].toLowerCase());
    const y = monthMatch[2] ? parseInt(monthMatch[2], 10) : currentYear;
    const start = new Date(y, mIdx, 1);
    const end = new Date(y, mIdx + 1, 0, 23, 59, 59, 999);
    return {
      label: start.toLocaleString("default", { month: "long", year: "numeric" }),
      start,
      end
    };
  }

  // "past 30 days" / "last 30 days"
  if (/past\s+30\s+days|last\s+30\s+days/i.test(text)) {
    const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return { label: "Past 30 Days", start, end: now };
  }

  // "past 90 days" / "past 3 months"
  if (/past\s+(90\s+days|3\s+months)/i.test(text)) {
    const start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
    return { label: "Past 90 Days", start, end: now };
  }

  // Default: Current Month
  const start = new Date(currentYear, currentMonth, 1);
  const end = new Date(currentYear, currentMonth + 1, 0, 23, 59, 59, 999);
  return {
    label: start.toLocaleString("default", { month: "long", year: "numeric" }),
    start,
    end
  };
}

function parseMonthString(text = "") {
  const range = parseNaturalDateRange(text);
  const y = range.start.getFullYear();
  const m = String(range.start.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

function extractMonthsForComparison(text = "") {
  const now = new Date();
  const curY = now.getFullYear();
  const curM = String(now.getMonth() + 1).padStart(2, "0");

  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevY = prevDate.getFullYear();
  const prevM = String(prevDate.getMonth() + 1).padStart(2, "0");

  return {
    currentMonth: `${curY}-${curM}`,
    priorMonth: `${prevY}-${prevM}`
  };
}

function extractTargetGoalName(text = "") {
  const match = text.match(/for\s+(my\s+)?([a-z0-9\s]+?)(goal|\?|$)/i);
  if (match && match[2] && match[2].trim().length > 2) {
    return match[2].trim();
  }
  return null;
}

function extractWhatIfParams(text = "") {
  let reductionPercent = 20; // default 20%
  const pctMatch = text.match(/(\d{1,2})%/);
  if (pctMatch) {
    reductionPercent = parseInt(pctMatch[1], 10);
  }

  let category = "Food";
  const catNames = [
    "Food", "Shopping", "Transport", "Utilities", "Entertainment",
    "Travel", "Subscriptions", "Education", "Healthcare"
  ];
  for (const cat of catNames) {
    if (new RegExp(cat, "i").test(text)) {
      category = cat;
      break;
    }
  }

  return { category, reductionPercent };
}

// =============================================================================
// AUTHORITATIVE CALCULATION ENGINES (MongoDB Aggregations)
// =============================================================================

/**
 * 1. Top Spending Categories Aggregation
 */
export async function calculateCategorySpending(userId, dateRange = null, limit = 5) {
  const range = dateRange || parseNaturalDateRange();
  const matchStage = {
    user: new mongoose.Types.ObjectId(userId),
    type: { $in: ["debit", "expense"] },
    date: { $gte: range.start, $lte: range.end },
    ...getActiveTransactionQuery()
  };

  const results = await Transaction.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: "$category",
        totalAmount: { $sum: "$amount" },
        count: { $sum: 1 },
        sources: { $addToSet: "$sourceType" }
      }
    },
    { $sort: { totalAmount: -1 } }
  ]);

  const totalExpense = results.reduce((acc, r) => acc + r.totalAmount, 0);

  const categories = results.map((r) => {
    const amount = Math.round(r.totalAmount * 100) / 100;
    const percentage = totalExpense > 0 ? Math.round((amount / totalExpense) * 10000) / 100 : 0;
    return {
      category: r._id || "Other",
      amount,
      percentage,
      transactionCount: r.count,
      sources: mapSourceTypes(r.sources)
    };
  });

  return {
    period: range.label,
    totalExpenditure: Math.round(totalExpense * 100) / 100,
    topCategories: categories.slice(0, limit),
    allCategories: categories,
    primarySpendingCategory: categories[0]?.category || "None"
  };
}

/**
 * 2. Monthly Expense & Income Totals
 */
export async function calculateMonthlyCashflow(userId, dateRange = null) {
  const range = dateRange || parseNaturalDateRange();
  const matchStage = {
    user: new mongoose.Types.ObjectId(userId),
    date: { $gte: range.start, $lte: range.end },
    ...getActiveTransactionQuery()
  };

  const results = await Transaction.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: "$type",
        total: { $sum: "$amount" },
        count: { $sum: 1 },
        sources: { $addToSet: "$sourceType" }
      }
    }
  ]);

  let totalIncome = 0;
  let totalExpenses = 0;
  const sourcesSet = new Set();

  results.forEach((r) => {
    const typeStr = String(r._id).toLowerCase();
    if (typeStr === "credit" || typeStr === "income") {
      totalIncome += r.total;
    } else {
      totalExpenses += r.total;
    }
    r.sources?.forEach((s) => sourcesSet.add(s));
  });

  totalIncome = Math.round(totalIncome * 100) / 100;
  totalExpenses = Math.round(totalExpenses * 100) / 100;
  const netSavings = Math.round((totalIncome - totalExpenses) * 100) / 100;
  const savingsRate = totalIncome > 0 ? Math.max(0, Math.round((netSavings / totalIncome) * 10000) / 100) : 0;

  return {
    period: range.label,
    totalIncome,
    totalExpenses,
    netSavings,
    savingsRate,
    sources: mapSourceTypes(Array.from(sourcesSet))
  };
}

/**
 * 3. Month Over Month Comparison
 */
export async function calculateMonthOverMonth(userId, currentMonthStr, priorMonthStr) {
  const curRange = getRangeForMonthString(currentMonthStr);
  const priRange = getRangeForMonthString(priorMonthStr);

  const [currentCashflow, priorCashflow, currentCats, priorCats] = await Promise.all([
    calculateMonthlyCashflow(userId, curRange),
    calculateMonthlyCashflow(userId, priRange),
    calculateCategorySpending(userId, curRange, 20),
    calculateCategorySpending(userId, priRange, 20)
  ]);

  const expenseDelta = Math.round((currentCashflow.totalExpenses - priorCashflow.totalExpenses) * 100) / 100;
  const expensePercentChange =
    priorCashflow.totalExpenses > 0
      ? Math.round((expenseDelta / priorCashflow.totalExpenses) * 10000) / 100
      : 0;

  const incomeDelta = Math.round((currentCashflow.totalIncome - priorCashflow.totalIncome) * 100) / 100;

  // Compare categories
  const priorCatMap = new Map(priorCats.allCategories.map((c) => [c.category, c.amount]));
  const categoryChanges = currentCats.allCategories.map((cat) => {
    const priorAmt = priorCatMap.get(cat.category) || 0;
    const delta = Math.round((cat.amount - priorAmt) * 100) / 100;
    const pct = priorAmt > 0 ? Math.round((delta / priorAmt) * 10000) / 100 : 100;
    return {
      category: cat.category,
      currentAmount: cat.amount,
      priorAmount: priorAmt,
      absoluteChange: delta,
      percentChange: pct
    };
  });

  categoryChanges.sort((a, b) => b.absoluteChange - a.absoluteChange);

  return {
    currentPeriod: curRange.label,
    priorPeriod: priRange.label,
    currentExpenses: currentCashflow.totalExpenses,
    priorExpenses: priorCashflow.totalExpenses,
    expenseDelta,
    expensePercentChange,
    isSpendingHigher: expenseDelta > 0,
    currentIncome: currentCashflow.totalIncome,
    priorIncome: priorCashflow.totalIncome,
    incomeDelta,
    categoryChanges,
    highestIncreaseCategory: categoryChanges.find((c) => c.absoluteChange > 0) || null
  };
}

/**
 * 4. Recurring Commitments Calculation
 */
export async function calculateRecurringCommitments(userId) {
  const subs = await RecurringPayment.find({ user: userId, status: "Active" });

  let monthlyTotal = 0;
  const items = subs.map((sub) => {
    const amt = Number(sub.amount) || 0;
    let monthlyNorm = amt;

    switch (sub.frequency) {
      case "Daily":
        monthlyNorm = amt * 30;
        break;
      case "Weekly":
        monthlyNorm = amt * 4.33;
        break;
      case "Monthly":
        monthlyNorm = amt;
        break;
      case "Quarterly":
        monthlyNorm = amt / 3;
        break;
      case "Yearly":
        monthlyNorm = amt / 12;
        break;
      default:
        monthlyNorm = amt;
    }

    monthlyNorm = Math.round(monthlyNorm * 100) / 100;
    monthlyTotal += monthlyNorm;

    return {
      id: sub._id,
      name: sub.name,
      category: sub.category,
      amount: amt,
      frequency: sub.frequency,
      monthlyNormalizedCost: monthlyNorm,
      nextDueDate: sub.nextDueDate
    };
  });

  return {
    activeSubscriptionsCount: subs.length,
    totalMonthlyCommitment: Math.round(monthlyTotal * 100) / 100,
    annualizedCommitment: Math.round(monthlyTotal * 12 * 100) / 100,
    items
  };
}

/**
 * 5. Budget Utilization Calculation
 */
export async function calculateBudgetUtilization(userId, monthStr = null) {
  const currentMonth = monthStr || new Date().toISOString().slice(0, 7);
  const budgets = await Budget.find({ user: userId, month: currentMonth });

  const range = getRangeForMonthString(currentMonth);
  const catSpending = await calculateCategorySpending(userId, range, 50);
  const spendingMap = new Map(catSpending.allCategories.map((c) => [c.category, c.amount]));

  let totalBudgeted = 0;
  let totalSpentAcrossBudgets = 0;
  const budgetReports = budgets.map((b) => {
    const spent = spendingMap.get(b.category) || 0;
    totalBudgeted += b.amount;
    totalSpentAcrossBudgets += spent;

    const remaining = Math.round((b.amount - spent) * 100) / 100;
    const utilizationRate = Math.round((spent / b.amount) * 10000) / 100;

    return {
      category: b.category,
      budgetedAmount: b.amount,
      actualSpent: spent,
      remainingMargin: remaining,
      utilizationRate,
      isOverBudget: spent > b.amount,
      status: spent > b.amount ? "Exceeded" : utilizationRate >= 80 ? "Warning (80%+)" : "Healthy"
    };
  });

  return {
    month: currentMonth,
    totalBudgeted: Math.round(totalBudgeted * 100) / 100,
    totalSpentAcrossBudgets: Math.round(totalSpentAcrossBudgets * 100) / 100,
    overallBudgetUtilization: totalBudgeted > 0 ? Math.round((totalSpentAcrossBudgets / totalBudgeted) * 10000) / 100 : 0,
    budgetsCount: budgets.length,
    overBudgetCount: budgetReports.filter((b) => b.isOverBudget).length,
    budgets: budgetReports
  };
}

/**
 * 6. Savings Goal Recommendations
 */
export async function calculateSavingsGoalAdvice(userId, specificGoalName = null) {
  const query = { user: userId, isCompleted: false };
  if (specificGoalName) {
    query.name = { $regex: specificGoalName, $options: "i" };
  }

  const goals = await SavingsGoal.find(query);
  const now = new Date();

  const recommendations = goals.map((goal) => {
    const target = Number(goal.targetAmount) || 0;
    const current = Number(goal.savedAmount) || 0;
    const remainingToSave = Math.max(0, target - current);

    const targetDate = new Date(goal.targetDate);
    const msRemaining = targetDate.getTime() - now.getTime();
    const daysRemaining = Math.max(1, Math.ceil(msRemaining / (1000 * 60 * 60 * 24)));
    const monthsRemaining = Math.max(1, Math.ceil(daysRemaining / 30.44));

    const requiredMonthlyContribution = Math.round((remainingToSave / monthsRemaining) * 100) / 100;
    const currentProgressPercent = target > 0 ? Math.round((current / target) * 10000) / 100 : 0;

    return {
      goalId: goal._id,
      name: goal.name,
      targetAmount: target,
      savedAmount: current,
      remainingToSave,
      targetDate: goal.targetDate,
      daysRemaining,
      monthsRemaining,
      requiredMonthlyContribution,
      currentProgressPercent,
      isBehindSchedule: currentProgressPercent < 20 && monthsRemaining <= 2
    };
  });

  return {
    activeGoalsCount: goals.length,
    totalTargetAmount: recommendations.reduce((sum, g) => sum + g.targetAmount, 0),
    totalSavedAmount: recommendations.reduce((sum, g) => sum + g.savedAmount, 0),
    recommendations
  };
}

/**
 * 7. Comprehensive Financial Health Summary
 */
export async function calculateFinancialHealthSummary(userId) {
  const [cashflow, topCats, recurring, accounts, goals, budgets] = await Promise.all([
    calculateMonthlyCashflow(userId),
    calculateCategorySpending(userId, null, 3),
    calculateRecurringCommitments(userId),
    Account.find({ user: userId }),
    SavingsGoal.find({ user: userId }),
    calculateBudgetUtilization(userId)
  ]);

  const internalWealth = accounts
    .filter((a) => !a.isExternal)
    .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);
  const externalWealth = accounts
    .filter((a) => a.isExternal)
    .reduce((sum, a) => sum + (Number(a.balance) || 0), 0);

  const totalWealth = Math.round((internalWealth + externalWealth) * 100) / 100;

  // Generate Proactive Health Insights
  const insights = [];

  if (cashflow.savingsRate >= 20) {
    insights.push({
      type: "positive",
      title: "Strong Savings Velocity",
      message: `Your savings rate is ${cashflow.savingsRate}%, outperforming the standard 20% benchmark.`
    });
  } else if (cashflow.savingsRate < 10 && cashflow.totalIncome > 0) {
    insights.push({
      type: "warning",
      title: "Low Savings Buffer",
      message: `Savings rate is currently ${cashflow.savingsRate}%. Consider reallocating discretionary spending.`
    });
  }

  if (topCats.primarySpendingCategory !== "None") {
    insights.push({
      type: "neutral",
      title: `Highest Spending in ${topCats.primarySpendingCategory}`,
      message: `${topCats.primarySpendingCategory} accounted for ₹${topCats.topCategories[0]?.amount} (${topCats.topCategories[0]?.percentage}% of expenses).`
    });
  }

  if (recurring.totalMonthlyCommitment > 0 && cashflow.totalIncome > 0) {
    const recurringRatio = Math.round((recurring.totalMonthlyCommitment / cashflow.totalIncome) * 10000) / 100;
    if (recurringRatio > 15) {
      insights.push({
        type: "warning",
        title: "High Fixed Commitments",
        message: `Recurring subscriptions represent ${recurringRatio}% of monthly inflow.`
      });
    }
  }

  if (budgets.overBudgetCount > 0) {
    insights.push({
      type: "alert",
      title: `${budgets.overBudgetCount} Budget Limit(s) Exceeded`,
      message: `Review category budgets in your Budgets dashboard.`
    });
  }

  return {
    netTrackedWealth: totalWealth,
    internalWealth: Math.round(internalWealth * 100) / 100,
    externalWealth: Math.round(externalWealth * 100) / 100,
    monthlyIncome: cashflow.totalIncome,
    monthlyExpenditure: cashflow.totalExpenses,
    netCashflow: cashflow.netSavings,
    savingsRate: cashflow.savingsRate,
    topCategories: topCats.topCategories,
    recurringMonthlyCost: recurring.totalMonthlyCommitment,
    activeGoalsCount: goals.length,
    budgetsOverview: {
      budgeted: budgets.totalBudgeted,
      spent: budgets.totalSpentAcrossBudgets,
      overBudgetCount: budgets.overBudgetCount
    },
    insights,
    sources: [
      "NexBank Simulated",
      "Statement Import",
      "Manual External Account",
      "Budgets & Goals",
      "Recurring Subscriptions"
    ]
  };
}

/**
 * 8. What-If Budget Scenario Simulation
 */
export async function calculateWhatIfScenario(userId, category = "Food", reductionPercent = 20) {
  const catSpending = await calculateCategorySpending(userId, null, 20);
  const targetCategory = catSpending.allCategories.find((c) => c.category.toLowerCase() === category.toLowerCase()) || {
    category,
    amount: 0
  };

  const currentSpending = targetCategory.amount;
  const projectedSavings = Math.round(((currentSpending * reductionPercent) / 100) * 100) / 100;
  const newMonthlySpending = Math.round((currentSpending - projectedSavings) * 100) / 100;
  const annualProjectedSavings = Math.round(projectedSavings * 12 * 100) / 100;

  return {
    scenarioCategory: targetCategory.category,
    currentMonthlySpending: currentSpending,
    reductionPercent,
    projectedMonthlySavings: projectedSavings,
    newProjectedMonthlySpending: newMonthlySpending,
    annualProjectedSavings,
    disclaimer: "Estimated simulation. Projections do not guarantee future savings."
  };
}

// Helper: Maps Month String "YYYY-MM" to Date Range
function getRangeForMonthString(monthStr) {
  const [yStr, mStr] = monthStr.split("-");
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  const start = new Date(y, m - 1, 1);
  const end = new Date(y, m, 0, 23, 59, 59, 999);
  return {
    label: start.toLocaleString("default", { month: "long", year: "numeric" }),
    start,
    end
  };
}

function mapSourceTypes(sources = []) {
  const mapped = [];
  if (sources.includes("nexbank_simulated")) mapped.push("NexBank Simulated");
  if (sources.includes("imported")) mapped.push("Statement Import");
  if (sources.includes("manual")) mapped.push("Manual External Account");
  return mapped.length > 0 ? mapped : ["NexBank Simulated"];
}

export default {
  QUERY_TYPES,
  classifyFinancialIntent,
  parseNaturalDateRange,
  calculateCategorySpending,
  calculateMonthlyCashflow,
  calculateMonthOverMonth,
  calculateRecurringCommitments,
  calculateBudgetUtilization,
  calculateSavingsGoalAdvice,
  calculateFinancialHealthSummary,
  calculateWhatIfScenario
};
