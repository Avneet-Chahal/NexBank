import React, { useState, useEffect, useMemo } from "react";
import DataSourceBadge from "../Dashboard/components/DataSourceBadge";
import {
  fetchBudgets,
  createOrUpdateBudget,
  deleteBudget,
  calculateBudgetStatus
} from "../../services/budgetService";
import {
  fetchDashboardData,
  formatCurrency,
  createTransaction
} from "../../services/dashboardService";
import { fetchCards, getSelectedCardId, SELECTED_CARD_CHANGED_EVENT } from "../../services/cardService";
import "./Budgets.css";

const AVAILABLE_CATEGORIES = [
  "Shopping",
  "Groceries",
  "Utilities",
  "Entertainment",
  "Food",
  "Travel",
  "Healthcare",
  "Education",
  "Investment",
  "Other"
];

export function BudgetsPage({ user, onNavigate, onLogout }) {
  // Active month in "YYYY-MM" format
  const [selectedMonth, setSelectedMonth] = useState("2026-08");
  const [budgets, setBudgets] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [dataSource, setDataSource] = useState("Loading...");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedSecondaryCard, setSelectedSecondaryCard] = useState(null);

  // Modal State - Budget Limit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState(null);
  const [modalForm, setModalForm] = useState({ category: "Shopping", amount: "" });
  const [modalError, setModalError] = useState("");

  // Modal State - Add Spent
  const [isSpentModalOpen, setIsSpentModalOpen] = useState(false);
  const [spentBudget, setSpentBudget] = useState(null);
  const [spentForm, setSpentForm] = useState({ amount: "", date: "", description: "" });
  const [spentError, setSpentError] = useState("");
  const [isSpentSubmitting, setIsSpentSubmitting] = useState(false);

  useEffect(() => {
    loadData();
  }, [selectedMonth]);

  useEffect(() => {
    const refreshCardScope = () => loadData();
    window.addEventListener(SELECTED_CARD_CHANGED_EVENT, refreshCardScope);
    return () => window.removeEventListener(SELECTED_CARD_CHANGED_EVENT, refreshCardScope);
  }, [selectedMonth]);

  const loadData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const cardsRes = await fetchCards();
      const activeCard = (cardsRes.cards || []).find((card) =>
        String(card._id || card.id || "") === String(getSelectedCardId() || "")
      ) || (cardsRes.cards || []).find((card) => card.isPrimary) || null;
      const secondaryCard = activeCard && !activeCard.isPrimary ? activeCard : null;
      setSelectedSecondaryCard(secondaryCard);
      const [budgetRes, dashRes] = await Promise.all([
        fetchBudgets(selectedMonth),
        fetchDashboardData({ cardId: secondaryCard ? String(secondaryCard._id || secondaryCard.id) : undefined })
      ]);
      setBudgets(budgetRes.budgets || []);
      setDataSource(budgetRes.source || "Demo Store");
      const cardId = secondaryCard ? String(secondaryCard._id || secondaryCard.id) : null;
      setTransactions(cardId
        ? (dashRes.transactions || []).filter((transaction) => String(transaction.cardId || "") === cardId)
        : (dashRes.transactions || []));
    } catch (err) {
      console.error("Error loading budgets:", err);
      setError("Unable to retrieve monthly budget plans. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  // Month navigation helpers
  const handlePrevMonth = () => {
    const [year, month] = selectedMonth.split("-").map(Number);
    const date = new Date(year, month - 2, 1);
    const newMonthStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    setSelectedMonth(newMonthStr);
  };

  const handleNextMonth = () => {
    const [year, month] = selectedMonth.split("-").map(Number);
    const date = new Date(year, month, 1);
    const newMonthStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    setSelectedMonth(newMonthStr);
  };

  const monthDisplayLabel = useMemo(() => {
    const [year, month] = selectedMonth.split("-").map(Number);
    return new Date(year, month - 1, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }, [selectedMonth]);

  // Overall calculations across all category budgets
  const overallStats = useMemo(() => {
    let totalBudget = 0;
    let totalSpent = 0;

    budgets.forEach((b) => {
      totalBudget += Number(b.amount || 0);
      const { spent } = calculateBudgetStatus(b, transactions);
      totalSpent += spent;
    });

    const totalRemaining = totalBudget - totalSpent;
    const percentage = totalBudget > 0 ? Math.round((totalSpent / totalBudget) * 100) : 0;
    const isExceeded = percentage >= 100;
    const isWarning = percentage >= 80 && !isExceeded;

    return { totalBudget, totalSpent, totalRemaining, percentage, isExceeded, isWarning };
  }, [budgets, transactions]);

  // Handle open modal for create
  const handleOpenCreate = () => {
    if (selectedSecondaryCard) return;
    setEditingBudget(null);
    setModalForm({ category: "Shopping", amount: "" });
    setModalError("");
    setIsModalOpen(true);
  };

  // Handle open modal for edit
  const handleOpenEdit = (budget) => {
    if (selectedSecondaryCard) return;
    setEditingBudget(budget);
    setModalForm({ category: budget.category, amount: budget.amount });
    setModalError("");
    setIsModalOpen(true);
  };

  // Handle Save
  const handleSaveBudget = async (e) => {
    e.preventDefault();
    if (selectedSecondaryCard) return;
    const amt = Number(modalForm.amount);
    if (!amt || amt <= 0) {
      setModalError("Please enter a valid positive budget amount.");
      return;
    }

    try {
      await createOrUpdateBudget({
        category: modalForm.category,
        amount: amt,
        month: selectedMonth
      });
      setIsModalOpen(false);
      loadData();
    } catch (err) {
      setModalError(err.message || "Failed to save budget plan.");
    }
  };

  // Handle Delete
  const handleDeleteBudget = async (id) => {
    if (selectedSecondaryCard) return;
    if (window.confirm("Are you sure you want to remove this category budget?")) {
      try {
        await deleteBudget(id);
        loadData();
      } catch (err) {
        alert("Failed to delete budget: " + err.message);
      }
    }
  };

  // Handle open modal for Add Spent
  const handleOpenAddSpent = (budget) => {
    setSpentBudget(budget);
    // Determine default date: if current month matches selected month, use today; else use 1st of selected month
    const today = new Date();
    const todayMonth = today.toISOString().slice(0, 7);
    const defaultDate = todayMonth === selectedMonth
      ? today.toISOString().slice(0, 10)
      : `${selectedMonth}-01`;

    setSpentForm({
      amount: "",
      date: defaultDate,
      description: ""
    });
    setSpentError("");
    setIsSpentModalOpen(true);
  };

  // Handle Save Spent
  const handleSaveSpent = async (e) => {
    e.preventDefault();
    const amt = Number(spentForm.amount);
    if (!amt || isNaN(amt) || amt <= 0) {
      setSpentError("Please enter a valid spending amount greater than zero.");
      return;
    }

    if (!spentForm.date) {
      setSpentError("Please select a date for the spending record.");
      return;
    }

    setIsSpentSubmitting(true);
    setSpentError("");

    try {
      const descriptionText = spentForm.description ? spentForm.description.trim() : "";
      const title = descriptionText.length >= 2
        ? descriptionText
        : `${spentBudget.category} Spending`;

      await createTransaction({
        title,
        amount: amt,
        category: spentBudget.category,
        type: "expense",
        date: spentForm.date,
        description: descriptionText,
        paymentMethod: "Debit Card",
        cardId: selectedSecondaryCard ? String(selectedSecondaryCard._id || selectedSecondaryCard.id) : undefined
      });

      setIsSpentModalOpen(false);
      await loadData();
    } catch (err) {
      console.error("Failed to record budget spent:", err);
      setSpentError(err.message || "Failed to save spending entry. Please try again.");
    } finally {
      setIsSpentSubmitting(false);
    }
  };

  return (
    <div className="budgets-layout">
      <main className="budgets-main">
        {/* Header */}
        <div className="budgets-header">
          <div>
            <h1 className="budgets-header__title">Budget Planner</h1>
            <p className="budgets-header__subtitle">
              {selectedSecondaryCard
                ? `Activity is filtered to ${selectedSecondaryCard.nickname || "your secondary card"}. Shared budget plans are read-only here.`
                : "Set spending limits and automatically track expenses against your live records."}
            </p>
          </div>

          <div className="budgets-header__actions">
            <DataSourceBadge source={dataSource} />

            {/* Month Selector */}
            <div className="month-selector">
              <button
                type="button"
                className="month-selector__btn"
                onClick={handlePrevMonth}
                title="Previous month"
              >
                &larr;
              </button>
              <span className="month-selector__label">{monthDisplayLabel}</span>
              <button
                type="button"
                className="month-selector__btn"
                onClick={handleNextMonth}
                title="Next month"
              >
                &rarr;
              </button>
            </div>

            <button
              type="button"
              className="create-budget-btn"
              onClick={handleOpenCreate}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="16" height="16">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Add Budget</span>
            </button>
          </div>
        </div>

        {/* Loading / Error States */}
        {isLoading && (
          <div className="dashboard-loading">
            <div className="dashboard-loading__spinner" />
            <h2>Loading your monthly budget plan...</h2>
          </div>
        )}

        {!isLoading && error && (
          <div className="dashboard-error-card">
            <h2>Error Loading Budgets</h2>
            <p>{error}</p>
            <button type="button" className="dashboard-retry-btn" onClick={loadData}>
              Retry
            </button>
          </div>
        )}

        {!isLoading && !error && (
          <>
            {/* Overall Monthly Overview Banner */}
            <section className="budget-overview-card">
              <div className="budget-overview-grid">
                <div className="budget-overview-stat">
                  <span className="budget-overview-label">Total Monthly Budget</span>
                  <span className="budget-overview-val">{formatCurrency(overallStats.totalBudget)}</span>
                </div>
                <div className="budget-overview-stat">
                  <span className="budget-overview-label">Actual Spent</span>
                  <span className="budget-overview-val text-error">
                    {formatCurrency(overallStats.totalSpent)}
                  </span>
                </div>
                <div className="budget-overview-stat">
                  <span className="budget-overview-label">Remaining Margin</span>
                  <span className="budget-overview-val text-success">
                    {formatCurrency(overallStats.totalRemaining)}
                  </span>
                </div>
              </div>

              {/* Overall Progress Bar */}
              <div className="budget-overview-progress-section">
                <div className="budget-overview-progress-header">
                  <span>Overall Monthly Spend: {overallStats.percentage}%</span>
                  <span className={`budget-overview-status-pill ${
                    overallStats.isExceeded
                      ? "budget-overview-status-pill--danger"
                      : overallStats.isWarning
                      ? "budget-overview-status-pill--warning"
                      : "budget-overview-status-pill--normal"
                  }`}>
                    {overallStats.isExceeded ? "Exceeded Budget!" : overallStats.isWarning ? "Approaching Limit (80%+)" : "On Track"}
                  </span>
                </div>
                <div className="budget-progress-track">
                  <div
                    className={`budget-progress-bar ${
                      overallStats.isExceeded
                        ? "budget-progress-bar--danger"
                        : overallStats.isWarning
                        ? "budget-progress-bar--warning"
                        : "budget-progress-bar--normal"
                    }`}
                    style={{ width: `${Math.min(100, overallStats.percentage)}%` }}
                  />
                </div>
              </div>
            </section>

            {/* Category Budgets Grid */}
            {budgets.length > 0 ? (
              <div className="budgets-grid">
                {budgets.map((b) => {
                  const status = calculateBudgetStatus(b, transactions);
                  const isWarning = status.isWarning;
                  const isExceeded = status.isExceeded;

                  return (
                    <div
                      key={b.id || b._id}
                      className={`budget-card ${isExceeded ? "budget-card--danger" : isWarning ? "budget-card--warning" : ""}`}
                    >
                      <div className="budget-card__header">
                        <div className="budget-card__category-wrap">
                          <div className="budget-card__icon">
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                              <rect x="2" y="5" width="20" height="14" rx="2" />
                              <line x1="2" y1="10" x2="22" y2="10" />
                            </svg>
                          </div>
                          <span className="budget-card__cat-title">{b.category}</span>
                        </div>

                        <span
                          className={`budget-card__status-badge ${
                            isExceeded
                              ? "budget-card__status-badge--danger"
                              : isWarning
                              ? "budget-card__status-badge--warning"
                              : "budget-card__status-badge--normal"
                          }`}
                        >
                          {isExceeded ? "Over Budget" : isWarning ? "80% Alert" : "On Track"}
                        </span>
                      </div>

                      {/* Spent vs Budget */}
                      <div className="budget-card__numbers">
                        <div>
                          <span className="budget-card__numbers-spent">{formatCurrency(status.spent)}</span>
                          <span className="budget-spent-sub"> spent</span>
                        </div>
                        <div className="budget-card__numbers-total">
                          Limit: {formatCurrency(b.amount)}
                        </div>
                      </div>

                      {/* Progress Track */}
                      <div className="budget-progress-track budget-progress-track--card">
                        <div
                          className={`budget-progress-bar ${
                            isExceeded
                              ? "budget-progress-bar--danger"
                              : isWarning
                              ? "budget-progress-bar--warning"
                              : "budget-progress-bar--normal"
                          }`}
                          style={{ width: `${Math.min(100, status.percentage)}%` }}
                        />
                      </div>

                      {/* Remaining amount */}
                      <div className="budget-card__remaining">
                        <span>{status.percentage}% used</span>
                        <span className={status.remaining < 0 ? "text-error" : ""}>
                          {status.remaining >= 0
                            ? `${formatCurrency(status.remaining)} remaining`
                            : `${formatCurrency(Math.abs(status.remaining))} exceeded`}
                        </span>
                      </div>

                      {/* Actions */}
                      <div className="budget-card__actions">
                        <button
                          type="button"
                          className="budget-card-btn budget-card-btn--spent"
                          onClick={() => handleOpenAddSpent(b)}
                          title="Record spending against this budget"
                        >
                          Add Spent
                        </button>
                        <button
                          type="button"
                          className="budget-card-btn"
                          onClick={() => handleOpenEdit(b)}
                          disabled={Boolean(selectedSecondaryCard)}
                        >
                          Edit Limit
                        </button>
                        <button
                          type="button"
                          className="budget-card-btn budget-card-btn--delete"
                          onClick={() => handleDeleteBudget(b.id || b._id)}
                          disabled={Boolean(selectedSecondaryCard)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="budgets-empty-card">
                <div className="budgets-empty-icon-wrap">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="36" height="36">
                    <rect x="2" y="5" width="20" height="14" rx="2" />
                    <line x1="2" y1="10" x2="22" y2="10" />
                  </svg>
                </div>
                <h3>No budgets set for {monthDisplayLabel}</h3>
                <p>Establish category limits to monitor spending and receive real-time threshold warnings.</p>
                <button
                  type="button"
                  className="create-budget-btn"
                  onClick={handleOpenCreate}
                >
                  Create Your First Budget
                </button>
              </div>
            )}
          </>
        )}

        {/* Create / Edit Budget Modal */}
        {isModalOpen && (
          <div className="budget-modal-overlay" onClick={() => setIsModalOpen(false)}>
            <div
              className="budget-modal-card"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="budget-modal-title"
            >
              <div className="budget-modal-header">
                <div>
                  <span className="budget-modal-badge">{editingBudget ? "MODIFY LIMIT" : "NEW ALLOCATION"}</span>
                  <h3 id="budget-modal-title" className="budget-modal-title">
                    {editingBudget ? "Edit Category Budget" : "Create Category Budget"}
                  </h3>
                </div>
                <button
                  type="button"
                  className="budget-modal-close-btn"
                  onClick={() => setIsModalOpen(false)}
                  aria-label="Close modal"
                >
                  &times;
                </button>
              </div>

              {modalError && (
                <div className="budget-form-error-alert">
                  {modalError}
                </div>
              )}

              <form onSubmit={handleSaveBudget}>
                <div className="budget-form-group">
                  <label className="budget-form-label">Category</label>
                  <select
                    className="budget-form-select"
                    value={modalForm.category}
                    onChange={(e) => setModalForm({ ...modalForm, category: e.target.value })}
                    disabled={!!editingBudget}
                  >
                    {AVAILABLE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="budget-form-group">
                  <label className="budget-form-label">Monthly Limit (INR)</label>
                  <input
                    type="number"
                    className="budget-form-input"
                    placeholder="e.g. 5000"
                    min="100"
                    step="100"
                    value={modalForm.amount}
                    onChange={(e) => setModalForm({ ...modalForm, amount: e.target.value })}
                    required
                  />
                </div>

                <div className="budget-form-group">
                  <label className="budget-form-label">Applied Period</label>
                  <input
                    type="text"
                    className="budget-form-input"
                    value={monthDisplayLabel}
                    disabled
                  />
                </div>

                <div className="budget-modal-footer">
                  <button
                    type="button"
                    className="budget-btn-secondary"
                    onClick={() => setIsModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="budget-btn-primary">
                    Save Budget
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Add Spent Modal */}
        {isSpentModalOpen && spentBudget && (
          <div className="budget-modal-overlay" onClick={() => !isSpentSubmitting && setIsSpentModalOpen(false)}>
            <div
              className="budget-modal-card"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-labelledby="spent-modal-title"
            >
              <div className="budget-modal-header">
                <div>
                  <span className="budget-modal-badge">RECORD SPENDING</span>
                  <h3 id="spent-modal-title" className="budget-modal-title">
                    Add Spent — {spentBudget.category}
                  </h3>
                </div>
                <button
                  type="button"
                  className="budget-modal-close-btn"
                  onClick={() => !isSpentSubmitting && setIsSpentModalOpen(false)}
                  aria-label="Close modal"
                  disabled={isSpentSubmitting}
                >
                  &times;
                </button>
              </div>

              {spentError && (
                <div className="budget-form-error-alert">
                  {spentError}
                </div>
              )}

              <form onSubmit={handleSaveSpent}>
                <div className="budget-form-group">
                  <label className="budget-form-label">Budget Category</label>
                  <input
                    type="text"
                    className="budget-form-input"
                    value={spentBudget.category}
                    disabled
                  />
                </div>

                <div className="budget-form-group">
                  <label className="budget-form-label">Amount Spent (INR) *</label>
                  <input
                    type="number"
                    className="budget-form-input"
                    placeholder="e.g. 1500"
                    min="0.01"
                    step="0.01"
                    value={spentForm.amount}
                    onChange={(e) => setSpentForm({ ...spentForm, amount: e.target.value })}
                    required
                    autoFocus
                  />
                </div>

                <div className="budget-form-group">
                  <label className="budget-form-label">Date of Spending *</label>
                  <input
                    type="date"
                    className="budget-form-input"
                    value={spentForm.date}
                    onChange={(e) => setSpentForm({ ...spentForm, date: e.target.value })}
                    required
                  />
                </div>

                <div className="budget-form-group">
                  <label className="budget-form-label">Description (Optional)</label>
                  <input
                    type="text"
                    className="budget-form-input"
                    placeholder="e.g. Grocery purchase at supermarket"
                    maxLength={100}
                    value={spentForm.description}
                    onChange={(e) => setSpentForm({ ...spentForm, description: e.target.value })}
                  />
                </div>

                <div className="budget-modal-footer">
                  <button
                    type="button"
                    className="budget-btn-secondary"
                    onClick={() => setIsSpentModalOpen(false)}
                    disabled={isSpentSubmitting}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="budget-btn-primary" disabled={isSpentSubmitting}>
                    {isSpentSubmitting ? "Saving..." : "Save Spending"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default BudgetsPage;
