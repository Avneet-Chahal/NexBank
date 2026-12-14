import { Router } from "express";
import Transaction from "../models/Transaction.js";
import Budget from "../models/Budget.js";
import SavingsGoal from "../models/SavingsGoal.js";
import RecurringPayment from "../models/RecurringPayment.js";
import { Card } from "../models/Card.js";
import { isDbConnected } from "../config/db.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import {
  calculateFinancialInsights,
  calculateSavingsGoalProgress
} from "../services/financialInsightsCalculations.js";

const router = Router();

/**
 * @route   GET /api/analytics/financial-insights
 * @desc    Compute comprehensive financial analytics & deterministic intelligence from MongoDB
 * @access  Private
 */
router.get("/financial-insights", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id;
    const requestedCardId = String(req.query.cardId || "").trim();
    let selectedCard = null;
    let transactionQuery = { user: userId };
    let isSecondaryCard = false;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: { message: "An authenticated user is required for financial insights." }
      });
    }

    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        error: { message: "Financial insights are unavailable while the ledger database is disconnected." }
      });
    }

    if (requestedCardId) {
      selectedCard = await Card.findOne({ _id: requestedCardId, user: userId });
      if (!selectedCard) {
        return res.status(404).json({
          success: false,
          error: { message: "Selected card not found or access denied." }
        });
      }
      isSecondaryCard = !selectedCard.isPrimary;
      transactionQuery = isSecondaryCard
        ? { user: userId, cardId: selectedCard._id }
        : { user: userId, $or: [{ cardId: selectedCard._id }, { cardId: null }] };
    }

    // 1. Fetch all user transactions sorted by date
    const transactions = await Transaction.find(transactionQuery).sort({ date: 1 }).lean();

    // 2. Fetch user active budgets
    const budgets = isSecondaryCard
      ? []
      : await Budget.find({ user: userId }).lean();

    // 3. Fetch user savings goals
    const goals = isSecondaryCard
      ? []
      : await SavingsGoal.find({ user: userId }).lean();

    // 4. Fetch recurring payments
    const subscriptionQuery = isSecondaryCard
      ? { user: userId, status: "Active", card: selectedCard._id }
      : {
          user: userId,
          status: "Active",
          ...(selectedCard ? { $or: [{ card: selectedCard._id }, { card: null }] } : {})
        };
    const subscriptions = await RecurringPayment.find(subscriptionQuery).lean();

    const now = new Date();
    const insightMetrics = calculateFinancialInsights({ transactions, budgets, now });
    const {
      summary,
      monthlyTrends,
      categoryBreakdown,
      highestCategories,
      momComparison,
      budgetUtilization
    } = insightMetrics;
    const { totalIncome, totalExpense } = summary;
    const currentMonthIncome = momComparison.currentIncome;
    const currentMonthExpense = momComparison.currentExpense;
    const currentMonthSavings = momComparison.currentSavings;

    // Savings goals progress
    const savingsGoalsProgress = goals.map((g) => {
      return {
        id: g._id,
        name: g.name,
        ...calculateSavingsGoalProgress(g, now),
        targetDate: g.targetDate,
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
        description: `Your spending rose by ${momComparison.expenseChange}% this month compared to ${momComparison.previousMonth}. The largest share was in ${topCurrentCat}.`,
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

    // Rule 3: Goal deadlines and progress
    const laggingGoals = savingsGoalsProgress.filter((g) =>
      g.status === "Overdue" || g.status === "Behind Schedule"
    );
    laggingGoals.forEach((g) => {
      const isOverdue = g.status === "Overdue";
      intelligenceAlerts.push({
        id: `alert-goal-${g.id}`,
        type: isOverdue ? "danger" : "info",
        category: "Savings Goal",
        title: `${g.status}: ${g.name}`,
        description: isOverdue
          ? `${g.name} passed its target date and is ${g.percentage}% complete.`
          : `${g.name} is at ${g.percentage}% completion against ${g.timeProgressPct}% expected progress.`,
        metric: isOverdue
          ? `${g.percentage}% Complete`
          : `${g.percentage}% vs ${g.timeProgressPct}% Expected`,
        suggestedAction: isOverdue
          ? "Review the goal deadline and update the plan or target date."
          : "Increase scheduled contributions to catch up with the goal timeline."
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
