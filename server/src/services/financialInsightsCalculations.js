import {
  getTransactionMonthKey,
  isConsumerExpense,
  isConsumerIncome,
  isEligibleFinancialTransaction
} from "../../../shared/financialTransactionRules.js";

function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

function sumAmounts(transactions) {
  return transactions.reduce((sum, transaction) => {
    const amount = Number(transaction.amount);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0);
}

function getPreviousMonthKey(monthKey) {
  if (!monthKey) return "";
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function calculateChange(current, previous) {
  if (previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

function getUtcDay(dateValue) {
  if (dateValue === null || dateValue === undefined || dateValue === "") return null;
  const date = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function calculateSavingsGoalProgress(goal = {}, now = new Date()) {
  const rawTarget = Number(goal.targetAmount);
  const targetAmount = Number.isFinite(rawTarget) && rawTarget > 0 ? rawTarget : 0;
  const rawSaved = Number(goal.savedAmount);
  const savedAmount = Number.isFinite(rawSaved) ? Math.max(0, rawSaved) : 0;
  const percentage = targetAmount > 0
    ? Math.min(100, Math.round((savedAmount / targetAmount) * 1000) / 10)
    : 0;
  const isCompleted = Boolean(goal.isCompleted) || (targetAmount > 0 && savedAmount >= targetAmount);
  const today = getUtcDay(now);
  const targetDay = getUtcDay(goal.targetDate);
  const createdDay = getUtcDay(goal.createdAt);
  const isOverdue = !isCompleted &&
    today !== null &&
    targetDay !== null &&
    targetDay < today;

  let expectedProgress = 0;
  if (today !== null && targetDay !== null && createdDay !== null) {
    const duration = targetDay - createdDay;
    if (duration > 0) {
      expectedProgress = Math.max(0, Math.min(1, (today - createdDay) / duration));
    } else if (today >= targetDay) {
      expectedProgress = 1;
    }
  }
  const timeProgressPct = Math.round(expectedProgress * 1000) / 10;
  const isBehind = !isCompleted &&
    !isOverdue &&
    targetAmount > 0 &&
    savedAmount / targetAmount < expectedProgress;
  const status = isCompleted
    ? "Completed"
    : isOverdue
      ? "Overdue"
      : isBehind
        ? "Behind Schedule"
        : "On Track";

  return {
    targetAmount,
    savedAmount,
    percentage,
    timeProgressPct,
    isCompleted,
    isOverdue,
    isBehind,
    status
  };
}

export function calculateFinancialInsights({ transactions = [], budgets = [], now = new Date() } = {}) {
  const activeTransactions = transactions.filter(isEligibleFinancialTransaction);
  const incomeTransactions = activeTransactions.filter(isConsumerIncome);
  const expenseTransactions = activeTransactions.filter(isConsumerExpense);
  const totalIncome = sumAmounts(incomeTransactions);
  const totalExpense = sumAmounts(expenseTransactions);
  const monthlyMap = new Map();
  const categoryMap = new Map();

  for (const transaction of activeTransactions) {
    const month = getTransactionMonthKey(transaction.date);
    if (!month) continue;

    const isIncome = isConsumerIncome(transaction);
    const isExpense = isConsumerExpense(transaction);
    if (!isIncome && !isExpense) continue;

    if (!monthlyMap.has(month)) {
      monthlyMap.set(month, { month, income: 0, expense: 0, count: 0 });
    }
    const monthly = monthlyMap.get(month);
    const amount = Number(transaction.amount);
    if (!Number.isFinite(amount)) continue;

    if (isIncome) {
      monthly.income += amount;
    } else {
      monthly.expense += amount;
      const category = transaction.category || "Uncategorized";
      if (!categoryMap.has(category)) {
        categoryMap.set(category, { category, total: 0, count: 0 });
      }
      const categoryTotal = categoryMap.get(category);
      categoryTotal.total += amount;
      categoryTotal.count += 1;
    }
    monthly.count += 1;
  }

  const monthlyTrends = [...monthlyMap.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((month) => {
      const savings = month.income - month.expense;
      return {
        ...month,
        income: roundMoney(month.income),
        expense: roundMoney(month.expense),
        savings: roundMoney(savings),
        savingsRate: month.income > 0
          ? Math.round((savings / month.income) * 1000) / 10
          : 0
      };
    });

  const categoryBreakdown = [...categoryMap.values()]
    .map((category) => ({
      category: category.category,
      total: roundMoney(category.total),
      count: category.count,
      percentage: totalExpense > 0
        ? Math.round((category.total / totalExpense) * 1000) / 10
        : 0
    }))
    .sort((a, b) => b.total - a.total);

  const currentMonth = getTransactionMonthKey(now);
  const previousMonth = getPreviousMonthKey(currentMonth);
  const current = monthlyMap.get(currentMonth) || { income: 0, expense: 0 };
  const previous = monthlyMap.get(previousMonth) || { income: 0, expense: 0 };
  const currentSavings = current.income - current.expense;
  const previousSavings = previous.income - previous.expense;

  const momComparison = {
    currentMonth,
    previousMonth,
    currentIncome: roundMoney(current.income),
    prevIncome: roundMoney(previous.income),
    incomeChange: calculateChange(current.income, previous.income),
    currentExpense: roundMoney(current.expense),
    prevExpense: roundMoney(previous.expense),
    expenseChange: calculateChange(current.expense, previous.expense),
    currentSavings: roundMoney(currentSavings),
    prevSavings: roundMoney(previousSavings),
    savingsChange: calculateChange(currentSavings, previousSavings)
  };

  const budgetUtilization = budgets.map((budget) => {
    const budgetAmount = Number(budget.amount);
    const month = String(budget.month || "");
    const category = String(budget.category || "").trim().toLowerCase();
    const spent = sumAmounts(activeTransactions.filter((transaction) =>
      isConsumerExpense(transaction) &&
      String(transaction.category || "").trim().toLowerCase() === category &&
      getTransactionMonthKey(transaction.date) === month
    ));
    const utilizationPercentage = budgetAmount > 0
      ? Math.round((spent / budgetAmount) * 1000) / 10
      : 0;
    let status = "Normal";
    if (utilizationPercentage >= 100) status = "Exceeded";
    else if (utilizationPercentage >= 80) status = "Warning";

    return {
      id: String(budget._id || budget.id || `${budget.category}-${month}`),
      category: budget.category,
      month,
      budgetAmount: Number.isFinite(budgetAmount) ? budgetAmount : 0,
      spentAmount: roundMoney(spent),
      remainingAmount: Math.max(0, roundMoney(budgetAmount - spent)),
      utilizationPercentage,
      status
    };
  });

  const netSavings = totalIncome - totalExpense;
  return {
    summary: {
      totalIncome: roundMoney(totalIncome),
      incomeCount: incomeTransactions.length,
      totalExpense: roundMoney(totalExpense),
      expenseCount: expenseTransactions.length,
      netSavings: roundMoney(netSavings),
      savingsRate: totalIncome > 0
        ? Math.round((netSavings / totalIncome) * 1000) / 10
        : 0,
      totalTransactions: transactions.length
    },
    monthlyTrends,
    categoryBreakdown,
    highestCategories: categoryBreakdown.slice(0, 5),
    momComparison,
    budgetUtilization
  };
}
