import React, { useState, useEffect } from "react";
import DataSourceBadge from "../Dashboard/components/DataSourceBadge";
import { fetchFinancialInsights } from "../../services/analyticsService";
import { formatCurrency } from "../../services/dashboardService";
import { getSelectedCardId, SELECTED_CARD_CHANGED_EVENT } from "../../services/cardService";
import "./FinancialInsights.css";

function formatMonth(monthKey) {
  const date = new Date(`${monthKey}-01T00:00:00Z`);
  if (!monthKey || Number.isNaN(date.getTime())) return "Unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(date);
}

function formatChange(change) {
  if (change === null || change === undefined || !Number.isFinite(Number(change))) return "N/A";
  const value = Number(change);
  return `${value > 0 ? "+" : ""}${value}%`;
}

function changeClass(change, positiveIsGood = true) {
  if (change === null || change === undefined || !Number.isFinite(Number(change))) return "";
  const isPositive = Number(change) >= 0;
  return (positiveIsGood === isPositive) ? "val--pos" : "val--neg";
}

export function FinancialInsightsPage({ user, onNavigate, onLogout }) {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeView, setActiveView] = useState("all"); // 'all' | 'alerts' | 'trends' | 'budgets'
  const [goalStatusFilter, setGoalStatusFilter] = useState("all");
  const [showAllGoals, setShowAllGoals] = useState(false);

  useEffect(() => {
    loadInsights();

    const handleUpdate = () => loadInsights();
    window.addEventListener("nexbank_transaction_updated", handleUpdate);
    window.addEventListener(SELECTED_CARD_CHANGED_EVENT, handleUpdate);
    return () => {
      window.removeEventListener("nexbank_transaction_updated", handleUpdate);
      window.removeEventListener(SELECTED_CARD_CHANGED_EVENT, handleUpdate);
    };
  }, [user]);

  const loadInsights = async () => {
    setIsLoading(true);
    setError("");
    try {
      const res = await fetchFinancialInsights(getSelectedCardId());
      setData(res);
    } catch (err) {
      console.error("Failed to load financial insights:", err);
      setError(err.message || "Unable to load financial insights.");
    } finally {
      setIsLoading(false);
    }
  };

  const summary = data?.summary || { totalIncome: 0, totalExpense: 0, netSavings: 0, savingsRate: 0, totalTransactions: 0 };
  const monthlyTrends = data?.monthlyTrends || [];
  const categoryBreakdown = data?.categoryBreakdown || [];
  const intelligenceAlerts = data?.intelligenceAlerts || [];
  const momComparison = data?.momComparison || {
    currentMonth: "",
    previousMonth: "",
    currentIncome: 0,
    currentExpense: 0,
    currentSavings: 0,
    incomeChange: null,
    expenseChange: null,
    savingsChange: null
  };
  const budgetUtilization = data?.budgetUtilization || [];
  const savingsGoalsProgress = data?.savingsGoalsProgress || [];
  const goalFilters = [
    { id: "all", label: "All Goals", count: savingsGoalsProgress.length },
    {
      id: "Overdue",
      label: "Overdue",
      count: savingsGoalsProgress.filter((goal) => goal.status === "Overdue").length
    },
    {
      id: "Behind Schedule",
      label: "Behind Schedule",
      count: savingsGoalsProgress.filter((goal) => goal.status === "Behind Schedule").length
    },
    {
      id: "On Track",
      label: "On Track",
      count: savingsGoalsProgress.filter((goal) => goal.status === "On Track").length
    }
  ];
  const filteredGoals = goalStatusFilter === "all"
    ? savingsGoalsProgress
    : savingsGoalsProgress.filter((goal) => goal.status === goalStatusFilter);
  const visibleGoals = showAllGoals ? filteredGoals : filteredGoals.slice(0, 2);

  return (
    <div className="insights-layout">
      <main className="insights-main">
        {/* Header */}
        <div className="insights-header">
          <div>
            <div className="insights-breadcrumbs">
              <span onClick={() => onNavigate("dashboard")}>Dashboard</span> &rsaquo;{" "}
              <span className="current">Financial Intelligence</span>
            </div>
            <h1 className="insights-header__title">Financial Insights &amp; Intelligence</h1>
            <p className="insights-header__subtitle">
              Deterministic, rule-based portfolio analytics and spending pattern evaluation computed from your live MongoDB ledger.
            </p>
          </div>

          <div className="insights-header__actions">
            <DataSourceBadge source={data?.source || "MongoDB Atlas Authoritative Ledger"} />
            <button
              type="button"
              className="insights-refresh-btn"
              onClick={loadInsights}
              title="Refresh ledger analytics"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                <polyline points="23 4 23 10 17 10" />
                <polyline points="1 20 1 14 7 14" />
                <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
              </svg>
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Academic Transparency Notice */}
        <div className="insights-academic-notice">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
          <span>
            <strong>Deterministic Financial Insights:</strong> Financial insights are calculated using transparent mathematical rules, including month-over-month variance, category spending ratios, and savings goal progress. Results are based on recorded financial data, not AI-generated predictions.
          </span>
        </div>

        {isLoading ? (
          <div className="dashboard-loading">
            <div className="dashboard-loading__spinner" />
            <h2>Crunching ledger metrics and spending velocity...</h2>
          </div>
        ) : error ? (
          <div className="alerts-empty-card">
            <h4>Financial insights unavailable</h4>
            <p>{error}</p>
            <button type="button" className="btn-create-budget" onClick={loadInsights}>Try again</button>
          </div>
        ) : (
          <>
            {/* Top 4 KPI Metrics */}
            <section className="insights-kpi-grid">
              <div className="insight-kpi-card">
                <span className="kpi-label">Total Consumer Income</span>
                <div className="kpi-value kpi-value--income">{formatCurrency(summary.totalIncome)}</div>
                <div className="kpi-sub">
                  <span>From all verified deposits &amp; credits</span>
                </div>
              </div>

              <div className="insight-kpi-card">
                <span className="kpi-label">Total Consumer Spending</span>
                <div className="kpi-value kpi-value--expense">{formatCurrency(summary.totalExpense)}</div>
                <div className="kpi-sub">
                  <span className={
                    momComparison.expenseChange === null
                      ? ""
                      : momComparison.expenseChange > 0 ? "trend-up" : "trend-down"
                  }>
                    {formatChange(momComparison.expenseChange)} MoM
                  </span>
                </div>
              </div>

              <div className="insight-kpi-card">
                <span className="kpi-label">Net Accumulated Savings</span>
                <div className={`kpi-value ${summary.netSavings >= 0 ? "kpi-value--savings" : "kpi-value--expense"}`}>
                  {formatCurrency(summary.netSavings)}
                </div>
                <div className="kpi-sub">
                  <span>Authoritative ledger surplus</span>
                </div>
              </div>

              <div className="insight-kpi-card">
                <span className="kpi-label">Current Savings Rate</span>
                <div className="kpi-value kpi-value--rate">{summary.savingsRate}%</div>
                <div className="kpi-sub">
                  <span>{summary.savingsRate >= 20 ? "Exceeds 20% health target" : "Below 20% savings target"}</span>
                </div>
              </div>
            </section>

            {/* Financial Intelligence Rule-Based Alert Cards */}
            <section className="insights-alerts-section">
              <div className="section-header">
                <div>
                  <h2 className="section-title">Automated Financial Intelligence Alerts</h2>
                  <p className="section-subtitle">Real-time alerts triggered by threshold conditions in your active ledger.</p>
                </div>
                <span className="alert-count-pill">{intelligenceAlerts.length} Active Notice{intelligenceAlerts.length === 1 ? "" : "s"}</span>
              </div>

              {intelligenceAlerts.length === 0 ? (
                <div className="alerts-empty-card">
                  <div className="empty-icon">&#10004;</div>
                  <h4>Optimal Portfolio Balance</h4>
                  <p>No spending surges, budget stresses, or goal delays detected. Your accounts are operating well within established guardrails.</p>
                </div>
              ) : (
                <div className="alerts-cards-grid">
                  {intelligenceAlerts.map((alert) => (
                    <div key={alert.id} className={`intel-alert-card intel-alert-card--${alert.type}`}>
                      <div className="alert-card-top">
                        <span className="alert-category-tag">{alert.category}</span>
                        <span className="alert-metric-badge">{alert.metric}</span>
                      </div>
                      <h3 className="alert-title">{alert.title}</h3>
                      <p className="alert-desc">{alert.description}</p>
                      <div className="alert-action-box">
                        <span className="action-tag">Recommended Action:</span>
                        <span className="action-text">{alert.suggestedAction}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Two-Column Analytics Layout */}
            <div className="insights-analytics-grid">
              
              {/* Left Column: Monthly Trends & MoM Comparison */}
              <div className="analytics-left-col">
                {/* Monthly Income vs Expense Trend Bar Chart */}
                <div className="analytics-card">
                  <div className="card-header-row">
                    <h3 className="card-title">Monthly Income vs. Expenditure Trend</h3>
                    <span className="card-badge">{monthlyTrends.length} Months Tracked</span>
                  </div>

                  <div className="monthly-bars-container">
                    {monthlyTrends.length === 0 ? (
                      <p className="empty-chart-text">No monthly history recorded yet.</p>
                    ) : (
                      monthlyTrends.map((m) => {
                        const maxVal = Math.max(m.income, m.expense, 1000);
                        const incPct = Math.round((m.income / maxVal) * 100);
                        const expPct = Math.round((m.expense / maxVal) * 100);

                        return (
                          <div key={m.month} className="monthly-bar-group">
                            <div className="bars-pair">
                              <div
                                className="bar bar--income"
                                style={{ height: `${m.income > 0 ? Math.max(8, incPct) : 0}%` }}
                                title={`Income: ₹${m.income}`}
                              />
                              <div
                                className="bar bar--expense"
                                style={{ height: `${m.expense > 0 ? Math.max(8, expPct) : 0}%` }}
                                title={`Expense: ₹${m.expense}`}
                              />
                            </div>
                            <span className="month-label">{formatMonth(m.month)}</span>
                            <span className="month-savings-tag">
                              {m.savings > 0 ? "+" : ""}{formatCurrency(m.savings)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="chart-legend-row">
                    <div className="legend-item"><span className="legend-dot dot--income" /> Income</div>
                    <div className="legend-item"><span className="legend-dot dot--expense" /> Expenses</div>
                    <div className="legend-item"><span className="legend-dot dot--savings" /> Net Margin</div>
                  </div>
                </div>

                {/* Month-over-Month Variance Card */}
                <div className="analytics-card">
                  <div className="card-header-row">
                    <h3 className="card-title">Month-over-Month Velocity Comparison</h3>
                    <span className="card-badge">{formatMonth(momComparison.currentMonth)} vs {formatMonth(momComparison.previousMonth)}</span>
                  </div>

                  <div className="mom-stats-row">
                    <div className="mom-stat-box">
                      <span className="mom-stat-label">Income MoM</span>
                      <strong className={`mom-stat-val ${changeClass(momComparison.incomeChange)}`}>
                        {formatChange(momComparison.incomeChange)}
                      </strong>
                      <span className="mom-subtext">{formatCurrency(momComparison.currentIncome)}</span>
                    </div>

                    <div className="mom-stat-box">
                      <span className="mom-stat-label">Expense MoM</span>
                      <strong className={`mom-stat-val ${changeClass(momComparison.expenseChange, false)}`}>
                        {formatChange(momComparison.expenseChange)}
                      </strong>
                      <span className="mom-subtext">{formatCurrency(momComparison.currentExpense)}</span>
                    </div>

                    <div className="mom-stat-box">
                      <span className="mom-stat-label">Savings MoM</span>
                      <strong className={`mom-stat-val ${changeClass(momComparison.savingsChange)}`}>
                        {formatChange(momComparison.savingsChange)}
                      </strong>
                      <span className="mom-subtext">{formatCurrency(momComparison.currentSavings)}</span>
                    </div>
                  </div>
                </div>

                {/* Savings Goals Velocity Progress */}
                <div className="analytics-card">
                  <div className="card-header-row">
                    <h3 className="card-title">Savings Goals Trajectory</h3>
                    <button
                      type="button"
                      className="card-link-btn"
                      onClick={() => onNavigate("savings")}
                    >
                      Manage Goals &rarr;
                    </button>
                  </div>

                  <div className="goal-filter-list" role="group" aria-label="Filter savings goals by status">
                    {goalFilters.map((filter) => (
                      <button
                        key={filter.id}
                        type="button"
                        className={`goal-filter-btn ${goalStatusFilter === filter.id ? "goal-filter-btn--active" : ""}`}
                        aria-pressed={goalStatusFilter === filter.id}
                        onClick={() => {
                          setGoalStatusFilter(filter.id);
                          setShowAllGoals(false);
                        }}
                      >
                        <span>{filter.label}</span>
                        <span className="goal-filter-count">{filter.count}</span>
                      </button>
                    ))}
                  </div>

                  {filteredGoals.length === 0 ? (
                    <p className="goal-filter-empty">No goals in this category.</p>
                  ) : (
                    <div className="goals-progress-list">
                      {visibleGoals.map((g) => (
                        <div key={g.id} className="goal-prog-item">
                          <div className="goal-prog-header">
                            <div>
                              <strong>{g.name}</strong>
                              <span className="goal-target-date">
                                Due: {new Date(g.targetDate).toLocaleDateString()}
                              </span>
                            </div>
                            <span className={`goal-status-badge ${
                              g.status === "Completed"
                                ? "status-done"
                                : g.status === "Overdue"
                                  ? "status-overdue"
                                  : g.status === "Behind Schedule" ? "status-behind" : "status-track"
                            }`}>
                              {g.status}
                            </span>
                          </div>

                          <div className="goal-progress-bar-bg">
                            <div
                              className={`goal-progress-bar-fill ${g.isBehind || g.isOverdue ? "fill--behind" : "fill--normal"}`}
                              style={{ width: `${Math.min(100, g.percentage)}%` }}
                              role="progressbar"
                              aria-label={`${g.name} completion`}
                              aria-valuemin="0"
                              aria-valuemax="100"
                              aria-valuenow={Math.min(100, g.percentage)}
                            />
                          </div>

                          <div className="goal-prog-footer">
                            <span>{formatCurrency(g.savedAmount)} of {formatCurrency(g.targetAmount)}</span>
                            <span>{g.percentage}% achieved</span>
                          </div>
                        </div>
                        ))}
                      </div>
                    )}

                    {filteredGoals.length > 2 && (
                      <div className="goal-list-controls">
                        <button
                          type="button"
                          className="goal-expand-btn"
                          aria-expanded={showAllGoals}
                          onClick={() => setShowAllGoals((expanded) => !expanded)}
                        >
                          {showAllGoals ? "Show Less" : "Show All"}
                        </button>
                      </div>
                    )}
                  </div>
              </div>

              {/* Right Column: Category Breakdown & Budget Utilization */}
              <div className="analytics-right-col">
                {/* Category-Wise Expenditure Breakdown */}
                <div className="analytics-card">
                  <div className="card-header-row">
                    <h3 className="card-title">Category-Wise Spending Allocation</h3>
                    <span className="card-badge">{categoryBreakdown.length} Categories</span>
                  </div>

                  <div className="category-bars-list">
                    {categoryBreakdown.length === 0 ? (
                      <p className="empty-chart-text">No category expenditures found.</p>
                    ) : (
                      categoryBreakdown.map((cat, idx) => (
                        <div key={cat.category} className="cat-bar-item">
                          <div className="cat-bar-header">
                            <span className="cat-name">
                              <span className="cat-rank">#{idx + 1}</span> {cat.category}
                            </span>
                            <span className="cat-amount">{formatCurrency(cat.total)}</span>
                          </div>

                          <div className="cat-progress-bg">
                            <div
                              className="cat-progress-fill"
                              style={{ width: `${Math.min(100, cat.percentage)}%` }}
                            />
                          </div>

                          <div className="cat-bar-meta">
                            <span>{cat.count} transaction{cat.count === 1 ? "" : "s"}</span>
                            <span>{cat.percentage}% of consumer spending</span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Budget Utilization Grid */}
                <div className="analytics-card">
                  <div className="card-header-row">
                    <h3 className="card-title">Active Budget Utilization</h3>
                    <button
                      type="button"
                      className="card-link-btn"
                      onClick={() => onNavigate("budgets")}
                    >
                      Configure Budgets &rarr;
                    </button>
                  </div>

                  {budgetUtilization.length === 0 ? (
                    <div className="empty-budgets-box">
                      <p>No budgets have been configured.</p>
                      <button
                        type="button"
                        className="btn-create-budget"
                        onClick={() => onNavigate("budgets")}
                      >
                        Set Monthly Category Budget
                      </button>
                    </div>
                  ) : (
                    <div className="budget-util-list">
                      {budgetUtilization.map((b) => (
                        <div key={b.id} className="budget-util-item">
                          <div className="budget-util-header">
                            <div>
                              <strong>{b.category}</strong>
                              <span className="budget-cap-label">{formatMonth(b.month)}</span>
                              <span className="budget-cap-label">
                                Cap: {formatCurrency(b.budgetAmount)}
                              </span>
                            </div>
                            <span className={`budget-status-pill budget-status-pill--${b.status.toLowerCase()}`}>
                              {b.status} ({b.utilizationPercentage}%)
                            </span>
                          </div>

                          <div className="budget-meter-bg">
                            <div
                              className={`budget-meter-fill meter-fill--${b.status.toLowerCase()}`}
                              style={{ width: `${Math.min(100, b.utilizationPercentage)}%` }}
                            />
                          </div>

                          <div className="budget-util-footer">
                            <span>Spent: {formatCurrency(b.spentAmount)}</span>
                            <span>
                              {b.spentAmount > b.budgetAmount
                                ? `Exceeded by ${formatCurrency(b.spentAmount - b.budgetAmount)}`
                                : `Remaining: ${formatCurrency(b.remainingAmount)}`}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}

export default FinancialInsightsPage;
