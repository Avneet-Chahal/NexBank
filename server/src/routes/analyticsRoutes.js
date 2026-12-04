import { Router } from "express";
import mongoose from "mongoose";
import Transaction from "../models/Transaction.js";
import Budget from "../models/Budget.js";
import SavingsGoal from "../models/SavingsGoal.js";
import RecurringPayment from "../models/RecurringPayment.js";
import { isDbConnected } from "../config/db.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

/**
 * Format Year-Month (e.g. 2026-11)
 */
function getMonthKey(date) {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

/**
 * @route   GET /api/analytics/financial-insights
 * @desc    Compute comprehensive financial analytics & deterministic intelligence from MongoDB
 * @access  Private
 */
router.get("/financial-insights", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id;

    if (!isDbConnected() || !userId) {
      return res.status(200).json({
        success: true,
        source: "Demo Analytics (Offline)",
        data: {
          summary: { totalIncome: 0, totalExpense: 0, netSavings: 0, savingsRate: 0 },
          monthlyTrends: [],
          categoryBreakdown: [],
          highestCategories: [],
          momComparison: { incomeChange: 0, expenseChange: 0, savingsChange: 0 },
          budgetUtilization: [],
          savingsGoalsProgress: [],
          intelligenceAlerts: []
        }
      });
    }

    // 1. Fetch all user transactions sorted by date
    const transactions = await Transaction.find({ user: userId }).sort({ date: 1 }).lean();

    // 2. Fetch user active budgets
    const budgets = await Budget.find({ user: userId }).lean();

    // 3. Fetch user savings goals
    const goals = await SavingsGoal.find({ user: userId }).lean();

    // 4. Fetch recurring payments
    const subscriptions = await RecurringPayment.find({ user: userId, status: "Active" }).lean();

    // Determine current month & previous month
    const now = new Date();
    const currentMonthKey = getMonthKey(now);
    const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const prevMonthKey = getMonthKey(prevMonthDate);

    // Group transactions by month
    const monthlyMap = {}; // 'YYYY-MM' -> { month, income: 0, expense: 0, savings: 0, count: 0 }
    const categoryMap = {}; // 'Category' -> { category, total: 0, count: 0 }

    let totalIncome = 0;
    let totalExpense = 0;

    let currentMonthIncome = 0;
    let currentMonthExpense = 0;
    let prevMonthIncome = 0;
    let prevMonthExpense = 0;

    transactions.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      const type = (tx.type || "").toLowerCase();
      const mKey = getMonthKey(tx.date || tx.createdAt);

      if (!monthlyMap[mKey]) {
        monthlyMap[mKey] = { month: mKey, income: 0, expense: 0, savings: 0, count: 0 };
      }
      monthlyMap[mKey].count += 1;

      if (type === "income") {
        totalIncome += amt;
        monthlyMap[mKey].income += amt;
        if (mKey === currentMonthKey) currentMonthIncome += amt;
        if (mKey === prevMonthKey) prevMonthIncome += amt;
      } else if (type === "expense") {
        totalExpense += amt;
        monthlyMap[mKey].expense += amt;
        if (mKey === currentMonthKey) currentMonthExpense += amt;
        if (mKey === prevMonthKey) prevMonthExpense += amt;

        const cat = tx.category || "Uncategorized";
        if (!categoryMap[cat]) {
          categoryMap[cat] = { category: cat, total: 0, count: 0 };
        }
        categoryMap[cat].total += amt;
        categoryMap[cat].count += 1;
      }
    });

    // Compute savings per month
    const monthlyTrends = Object.values(monthlyMap)
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((m) => ({
        ...m,
        income: Math.round(m.income * 100) / 100,
        expense: Math.round(m.expense * 100) / 100,
        savings: Math.round((m.income - m.expense) * 100) / 100,
        savingsRate: m.income > 0 ? Math.round(((m.income - m.expense) / m.income) * 1000) / 10 : 0
      }));

    // Category breakdown sorted descending
    const categoryBreakdown = Object.values(categoryMap)
      .map((c) => ({
        category: c.category,
        total: Math.round(c.total * 100) / 100,
        count: c.count,
        percentage: totalExpense > 0 ? Math.round((c.total / totalExpense) * 1000) / 10 : 0
      }))
      .sort((a, b) => b.total - a.total);

    const highestCategories = categoryBreakdown.slice(0, 5);

    // Month-over-month comparison
    const currentMonthSavings = currentMonthIncome - currentMonthExpense;
    const prevMonthSavings = prevMonthIncome - prevMonthExpense;

    const calcMoM = (curr, prev) => {
      if (prev === 0) return curr > 0 ? 100 : 0;
      return Math.round(((curr - prev) / prev) * 1000) / 10;
    };

    const momComparison = {
      currentMonth: currentMonthKey,
      previousMonth: prevMonthKey,
      currentIncome: currentMonthIncome,
      prevIncome: prevMonthIncome,
      incomeChange: calcMoM(currentMonthIncome, prevMonthIncome),
      currentExpense: currentMonthExpense,
      prevExpense: prevMonthExpense,
      expenseChange: calcMoM(currentMonthExpense, prevMonthExpense),
      currentSavings: currentMonthSavings,
      prevSavings: prevMonthSavings,
      savingsChange: calcMoM(currentMonthSavings, prevMonthSavings)
    };

    // Budget utilization
    const currentMonthTxs = transactions.filter((tx) => getMonthKey(tx.date || tx.createdAt) === currentMonthKey);
    const budgetUtilization = budgets.map((b) => {
      const spent = currentMonthTxs
        .filter((tx) => (tx.type || "").toLowerCase() === "expense" && tx.category?.toLowerCase() === b.category?.toLowerCase())
        .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
      const cap = Number(b.amount) || 1;
      const pct = Math.round((spent / cap) * 1000) / 10;
      let status = "Normal";
      if (pct >= 100) status = "Exceeded";
      else if (pct >= 80) status = "Warning";

      return {
        id: b._id,
        category: b.category,
        budgetAmount: cap,
        spentAmount: Math.round(spent * 100) / 100,
        remainingAmount: Math.max(0, Math.round((cap - spent) * 100) / 100),
        utilizationPercentage: pct,
        status
      };
    });

    // Savings goals progress
    const savingsGoalsProgress = goals.map((g) => {
      const target = Number(g.targetAmount) || 1;
      const saved = Number(g.savedAmount) || 0;
      const pct = Math.min(100, Math.round((saved / target) * 1000) / 10);

      const targetD = new Date(g.targetDate);
      const createdD = new Date(g.createdAt || now);
      const totalDuration = targetD.getTime() - createdD.getTime();
      const elapsed = now.getTime() - createdD.getTime();
      const timeProgressPct = totalDuration > 0 ? Math.min(100, Math.round((elapsed / totalDuration) * 100)) : 100;

      const isBehind = !g.isCompleted && timeProgressPct > pct + 15;

      return {
        id: g._id,
        name: g.name,
        targetAmount: target,
        savedAmount: saved,
        percentage: pct,
        targetDate: g.targetDate,
        isCompleted: g.isCompleted || saved >= target,
        isBehind,
        timeProgressPct
      };
    });

    // Recurring subscriptions total
    const recurringMonthlyTotal = subscriptions.reduce((sum, s) => {
      const amt = Number(s.amount) || 0;
      if (s.frequency === "Yearly") return sum + amt / 12;
      if (s.frequency === "Weekly") return sum + amt * 4.33;
      if (s.frequency === "Daily") return sum + amt * 30;
      return sum + amt;
    }, 0);

    // =========================================================================
    // Financial Intelligence Deterministic Insights
    // =========================================================================
    const intelligenceAlerts = [];

    // Rule 1: MoM Expense Surge
    if (momComparison.expenseChange > 10) {
      const topCurrentCat = categoryBreakdown[0]?.category || "General";
      intelligenceAlerts.push({
        id: "alert-mom-expense",
        type: "warning",
        category: "Spending Surge",
        title: "Monthly Spending Increased",
        description: `Your spending rose by ${momComparison.expenseChange}% this month compared to ${prevMonthKey}. The largest share was in ${topCurrentCat}.`,
        metric: `+${momComparison.expenseChange}% MoM`,
        suggestedAction: "Review recent card and expense transactions to control discretionary outlays."
      });
    } else if (momComparison.expenseChange < -5) {
      intelligenceAlerts.push({
        id: "alert-mom-expense-reduced",
        type: "positive",
        category: "Budget Discipline",
        title: "Expenditure Reduced",
        description: `Great discipline! Your spending dropped by ${Math.abs(momComparison.expenseChange)}% compared to last month.`,
        metric: `${momComparison.expenseChange}% MoM`,
        suggestedAction: "Consider funneling the surplus into one of your high-yield savings goals."
      });
    }

    // Rule 2: Budget Cap Warning
    const stressedBudgets = budgetUtilization.filter((b) => b.utilizationPercentage >= 80);
    stressedBudgets.forEach((b) => {
      intelligenceAlerts.push({
        id: `alert-budget-${b.id}`,
        type: b.utilizationPercentage >= 100 ? "danger" : "warning",
        category: "Budget Alert",
        title: b.utilizationPercentage >= 100 ? `Budget Exceeded: ${b.category}` : `Budget Near Limit: ${b.category}`,
        description: `${b.category} budget has reached ${b.utilizationPercentage}% capacity (₹${b.spentAmount} spent of ₹${b.budgetAmount} limit).`,
        metric: `${b.utilizationPercentage}% Used`,
        suggestedAction: `Pause non-essential ${b.category} purchases until next month.`
      });
    });

    // Rule 3: Goal Velocity Behind Schedule
    const laggingGoals = savingsGoalsProgress.filter((g) => g.isBehind);
    laggingGoals.forEach((g) => {
      intelligenceAlerts.push({
        id: `alert-goal-${g.id}`,
        type: "info",
        category: "Savings Goal",
        title: `Goal Behind Schedule: ${g.name}`,
        description: `${g.name} is at ${g.percentage}% completion while timeline is ${g.timeProgressPct}% elapsed.`,
        metric: `${g.percentage}% vs ${g.timeProgressPct}% Time`,
        suggestedAction: "Increase scheduled monthly contributions to reach target date on time."
      });
    });

    // Rule 4: Savings Rate Health
    const currentSavingsRate = currentMonthIncome > 0
      ? Math.round((currentMonthSavings / currentMonthIncome) * 1000) / 10
      : 0;

    if (currentSavingsRate >= 20) {
      intelligenceAlerts.push({
        id: "alert-savings-rate-healthy",
        type: "positive",
        category: "Savings Health",
        title: "Strong Savings Cushion",
        description: `Your monthly savings rate is ${currentSavingsRate}%, exceeding the benchmark 20% healthy threshold.`,
        metric: `${currentSavingsRate}% Savings Rate`,
        suggestedAction: "Maintain this rate or allocate surplus to your emergency reserve."
      });
    } else if (currentSavingsRate < 10 && currentSavingsRate > 0) {
      intelligenceAlerts.push({
        id: "alert-savings-rate-low",
        type: "warning",
        category: "Savings Health",
        title: "Low Savings Margin",
        description: `Your savings rate for this month is currently ${currentSavingsRate}%. Financial advisers recommend saving at least 20%.`,
        metric: `${currentSavingsRate}% Savings Rate`,
        suggestedAction: "Audit recurring subscriptions and identify non-essential expenditures."
      });
    } else if (currentMonthSavings < 0) {
      intelligenceAlerts.push({
        id: "alert-savings-deficit",
        type: "danger",
        category: "Cash Deficit",
        title: "Deficit Alert",
        description: `Expenses exceeded income by ₹${Math.abs(currentMonthSavings)} this month.`,
        metric: `-₹${Math.abs(currentMonthSavings)}`,
        suggestedAction: "Prioritize necessary bills and hold off on major card purchases."
      });
    }

    // Rule 5: Subscriptions Commitment Ratio
    if (currentMonthIncome > 0 && recurringMonthlyTotal > 0) {
      const subRatio = Math.round((recurringMonthlyTotal / currentMonthIncome) * 1000) / 10;
      if (subRatio >= 15) {
        intelligenceAlerts.push({
          id: "alert-subscription-ratio",
          type: "info",
          category: "Recurring Commitments",
          title: "High Fixed Subscriptions Load",
          description: `Active subscriptions total ₹${Math.round(recurringMonthlyTotal)}/month, representing ${subRatio}% of your monthly income.`,
          metric: `${subRatio}% of Income`,
          suggestedAction: "Review recurring payments under /recurring-payments and cancel unused services."
        });
      }
    }

    const netSavings = totalIncome - totalExpense;
    const overallSavingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 1000) / 10 : 0;

    return res.status(200).json({
      success: true,
      source: "MongoDB Atlas Authoritative Ledger",
      data: {
        summary: {
          totalIncome: Math.round(totalIncome * 100) / 100,
          totalExpense: Math.round(totalExpense * 100) / 100,
          netSavings: Math.round(netSavings * 100) / 100,
          savingsRate: overallSavingsRate,
          totalTransactions: transactions.length
        },
        monthlyTrends,
        categoryBreakdown,
        highestCategories,
        momComparison,
        budgetUtilization,
        savingsGoalsProgress,
        recurringMonthlyTotal: Math.round(recurringMonthlyTotal * 100) / 100,
        intelligenceAlerts
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

export default router;
