import { calculateFinancialInsights } from "./financialInsightsCalculations.js";

export function calculateFinancialReportMetrics(transactions = []) {
  const { summary, categoryBreakdown } = calculateFinancialInsights({ transactions });

  return {
    summary: {
      totalIncome: summary.totalIncome,
      incomeCount: summary.incomeCount,
      totalExpense: summary.totalExpense,
      expenseCount: summary.expenseCount,
      netSavings: summary.netSavings,
      savingsRate: summary.totalIncome > 0 ? summary.savingsRate : null,
      transactionCount: transactions.length
    },
    categoryBreakdown
  };
}
