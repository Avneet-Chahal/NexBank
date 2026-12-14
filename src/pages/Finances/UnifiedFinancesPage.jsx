import React, { useState, useEffect } from "react";
import {
  fetchFinancialAccounts,
  createExternalAccount,
  fetchFinancialTransactions
} from "../../services/importService";
import { formatCurrency } from "../../services/dashboardService";
import { fetchCards, getSelectedCardId, SELECTED_CARD_CHANGED_EVENT } from "../../services/cardService";
import {
  isCreditTransaction,
  isReversedTransaction
} from "../../../shared/financialTransactionRules.js";
import "./UnifiedFinances.css";

const CATEGORIES = [
  "All",
  "Food",
  "Shopping",
  "Transport",
  "Education",
  "Healthcare",
  "Utilities",
  "Entertainment",
  "Travel",
  "Subscriptions",
  "Salary",
  "Transfers",
  "Other"
];

export function UnifiedFinancesPage({ user, onNavigate, onLogout }) {
  const [accounts, setAccounts] = useState([]);
  const [accountSummary, setAccountSummary] = useState({
    totalTrackedBalance: 0,
    totalInternalBalance: 0,
    allocatedSavingsBalance: 0,
    totalExternalBalance: 0
  });

  const [transactions, setTransactions] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [analytics, setAnalytics] = useState({
    totalInflow: 0,
    totalOutflow: 0,
    netPosition: 0,
    categoryBreakdown: [],
    sourceBreakdown: {}
  });

  const [isLoading, setIsLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [accountFilter, setAccountFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Modal State for Adding External Account
  const [isAddAccountModalOpen, setIsAddAccountModalOpen] = useState(false);
  const [newAccountForm, setNewAccountForm] = useState({
    institutionName: "",
    accountNickname: "",
    accountType: "Savings Account",
    maskedAccountNumber: "",
    openingBalance: ""
  });
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [modalFeedback, setModalFeedback] = useState(null);
  const [cardScope, setCardScope] = useState(null);

  // Load Accounts & Unified Transactions
  const loadData = async (targetPage = 1) => {
    setIsLoading(true);
    try {
      const cardsRes = await fetchCards();
      const selectedCard = (cardsRes.cards || []).find((card) =>
        String(card._id || card.id || "") === String(getSelectedCardId() || "")
      ) || (cardsRes.cards || []).find((card) => card.isPrimary) || null;
      const secondary = selectedCard && !selectedCard.isPrimary ? selectedCard : null;
      setCardScope(secondary);
      // 1. Fetch Accounts
      const accRes = await fetchFinancialAccounts();
      if (accRes && accRes.data) {
        const scopedAccounts = secondary
          ? accRes.data.filter((account) =>
              (secondary.account && String(account._id || account.id) === String(secondary.account)) ||
              (secondary.accountNumber && account.accountNumber === secondary.accountNumber)
            )
          : accRes.data;
        setAccounts(scopedAccounts);
        if (accRes.summary) {
          setAccountSummary(secondary ? {
            totalTrackedBalance: Number(scopedAccounts[0]?.availableBalance ?? scopedAccounts[0]?.balance ?? 0),
            totalInternalBalance: Number(scopedAccounts[0]?.availableBalance ?? scopedAccounts[0]?.balance ?? 0),
            allocatedSavingsBalance: 0,
            totalExternalBalance: 0
          } : accRes.summary);
        }
      }

      // 2. Fetch Transactions & Aggregated Analytics
      const params = {
        page: targetPage,
        limit: 20,
        sourceType: sourceFilter,
        accountId: accountFilter !== "all" ? accountFilter : undefined,
        category: categoryFilter !== "All" ? categoryFilter : undefined,
        type: typeFilter !== "all" ? typeFilter : undefined,
        search: searchQuery || undefined,
        cardId: secondary ? String(secondary._id || secondary.id) : undefined
      };

      const txRes = await fetchFinancialTransactions(params);
      if (txRes && txRes.data) {
        setTransactions(txRes.data);
        if (txRes.pagination) setPagination(txRes.pagination);
        if (txRes.analytics) setAnalytics(txRes.analytics);
      }
    } catch (err) {
      console.warn("Failed to load unified finances:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData(1);
  }, [sourceFilter, accountFilter, categoryFilter, typeFilter, searchQuery]);

  useEffect(() => {
    const refreshCardScope = () => loadData(1);
    window.addEventListener(SELECTED_CARD_CHANGED_EVENT, refreshCardScope);
    return () => window.removeEventListener(SELECTED_CARD_CHANGED_EVENT, refreshCardScope);
  }, [sourceFilter, accountFilter, categoryFilter, typeFilter, searchQuery]);

  useEffect(() => {
    const refreshFinances = () => loadData(1);
    window.addEventListener("nexbank_transaction_updated", refreshFinances);
    return () => {
      window.removeEventListener("nexbank_transaction_updated", refreshFinances);
    };
  }, [sourceFilter, accountFilter, categoryFilter, typeFilter, searchQuery]);

  const handleCreateExternalAccount = async (e) => {
    e.preventDefault();
    if (!newAccountForm.institutionName.trim()) {
      setModalFeedback({ type: "error", message: "Institution name is required." });
      return;
    }

    setIsCreatingAccount(true);
    setModalFeedback(null);
    try {
      await createExternalAccount({
        institutionName: newAccountForm.institutionName,
        accountNickname: newAccountForm.accountNickname,
        accountType: newAccountForm.accountType,
        maskedAccountNumber: newAccountForm.maskedAccountNumber,
        openingBalance: Number(newAccountForm.openingBalance) || 0
      });

      setNewAccountForm({
        institutionName: "",
        accountNickname: "",
        accountType: "Savings Account",
        maskedAccountNumber: "",
        openingBalance: ""
      });
      setIsAddAccountModalOpen(false);
      await loadData(1);
    } catch (err) {
      setModalFeedback({
        type: "error",
        message: err.message || "Failed to create external account."
      });
    } finally {
      setIsCreatingAccount(false);
    }
  };

  const getSourceBadge = (source) => {
    switch (source) {
      case "imported":
        return <span className="nex-source-pill nex-source-pill--imported">Statement Import</span>;
      case "manual":
        return <span className="nex-source-pill nex-source-pill--manual">Manual Entry</span>;
      default:
        return <span className="nex-source-pill nex-source-pill--simulated">NexBank Simulated</span>;
    }
  };

  return (
    <div className="nex-page-wrapper nex-finances-page">
      <main className="nex-finances-container">
        {/* Page Hero Header */}
        <section className="nex-finances-hero">
          <div className="nex-finances-hero__content">
            <div className="nex-finances-hero__title-row">
              <div>
                <span className="nex-finances-hero__badge">NEX FINANCE</span>
                <h1 className="nex-finances-title">Unified Financial Dashboard</h1>
                <p className="nex-finances-subtitle">
                  Aggregated wealth tracking across native NexBank accounts and imported external statements with multi-source transparency.
                </p>
              </div>
              <div className="nex-finances-hero__actions">
                <button
                  type="button"
                  className="nex-btn nex-btn--secondary"
                  onClick={() => setIsAddAccountModalOpen(true)}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                  </svg>
                  <span>Add External Account</span>
                </button>
                <button
                  type="button"
                  className="nex-btn nex-btn--primary"
                  onClick={() => onNavigate("imports")}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                  </svg>
                  <span>Import Statement</span>
                </button>
                <button
                  type="button"
                  className="nex-btn nex-btn--ai"
                  onClick={() => onNavigate("nexai")}
                  title="Ask questions about your finances to NexAI"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    <path d="M12 2a10 10 0 0 1 10 10c0 5.523-4.477 10-10 10a9.96 9.96 0 0 1-4.587-1.11L3 22l1.11-4.413A9.96 9.96 0 0 1 2 12C2 6.477 6.477 2 12 2z" />
                    <path d="M8 12h.01M12 12h.01M16 12h.01" />
                  </svg>
                  <span>Ask NexAI</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Top 4 Financial Metric Cards */}
        <section className="nex-finances-metrics-grid">
          {/* 1. Total Tracked Balances */}
          <div className="nex-fin-card">
            <div className="nex-fin-card__header">
              <span className="nex-fin-card__label">Total Tracked Wealth</span>
              <div className="nex-fin-card__icon nex-fin-card__icon--balance">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <line x1="2" y1="10" x2="22" y2="10" />
                </svg>
              </div>
            </div>
            <div className="nex-fin-card__value">
              {formatCurrency(accountSummary.totalTrackedBalance)}
            </div>
            <div className="nex-fin-card__split">
              <span>NexBank: {formatCurrency(accountSummary.totalInternalBalance)}</span>
              <span>•</span>
              <span>Goals: {formatCurrency(accountSummary.allocatedSavingsBalance)}</span>
              <span>•</span>
              <span>External: {formatCurrency(accountSummary.totalExternalBalance)}</span>
            </div>
          </div>

          {/* 2. Total Tracked Income */}
          <div className="nex-fin-card">
            <div className="nex-fin-card__header">
              <span className="nex-fin-card__label">Total Tracked Inflow</span>
              <div className="nex-fin-card__icon nex-fin-card__icon--income">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                  <polyline points="7 11 12 6 17 11" />
                  <line x1="12" y1="6" x2="12" y2="18" />
                </svg>
              </div>
            </div>
            <div className="nex-fin-card__value nex-fin-card__value--income">
              +{formatCurrency(analytics.totalInflow)}
            </div>
            <span className="nex-fin-card__hint">Deposits, payroll & external credits</span>
          </div>

          {/* 3. Total Tracked Expenses */}
          <div className="nex-fin-card">
            <div className="nex-fin-card__header">
              <span className="nex-fin-card__label">Total Tracked Outflow</span>
              <div className="nex-fin-card__icon nex-fin-card__icon--expense">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                  <polyline points="17 13 12 18 7 13" />
                  <line x1="12" y1="18" x2="12" y2="6" />
                </svg>
              </div>
            </div>
            <div className="nex-fin-card__value nex-fin-card__value--expense">
              -{formatCurrency(analytics.totalOutflow)}
            </div>
            <span className="nex-fin-card__hint">Debits, shopping & statement withdrawals</span>
          </div>

          {/* 4. Net Savings Margin */}
          <div className="nex-fin-card">
            <div className="nex-fin-card__header">
              <span className="nex-fin-card__label">Net Position</span>
              <div className="nex-fin-card__icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                  <line x1="18" y1="20" x2="18" y2="10" />
                  <line x1="12" y1="20" x2="12" y2="4" />
                  <line x1="6" y1="20" x2="6" y2="14" />
                </svg>
              </div>
            </div>
            <div className={`nex-fin-card__value ${analytics.netPosition >= 0 ? "nex-fin-card__value--income" : "nex-fin-card__value--expense"}`}>
              {analytics.netPosition >= 0 ? "+" : ""}{formatCurrency(analytics.netPosition)}
            </div>
            <span className="nex-fin-card__hint">
              {analytics.netPosition >= 0 ? "Positive cash surplus" : "Net deficit in tracked period"}
            </span>
          </div>
        </section>

        {/* Account Portfolio Strip */}
        <section className="nex-finances-accounts-section">
          <div className="nex-section-header">
            <div>
              <h3 className="nex-section-title">Tracked Financial Accounts ({accounts.length})</h3>
              <p className="nex-section-subtitle">Internal simulated banking ledgers and manual external accounts</p>
            </div>
          </div>

          <div className="nex-accounts-pills-grid">
            {accounts.map((acc) => (
              <div
                key={acc.id || acc._id}
                className={`nex-acc-pill-card ${acc.isExternal ? "nex-acc-pill-card--external" : "nex-acc-pill-card--internal"}`}
              >
                <div className="nex-acc-pill-card__top">
                  <span className="nex-acc-pill-inst">{acc.institutionName || "NexBank"}</span>
                  {acc.isExternal ? (
                    <span className="nex-acc-tag nex-acc-tag--unverified" title="User-provided manual record">
                      Unverified
                    </span>
                  ) : (
                    <span className="nex-acc-tag nex-acc-tag--verified" title="Official simulated NexBank ledger">
                      NexBank Verified
                    </span>
                  )}
                </div>
                <div className="nex-acc-pill-name">{acc.nickname || acc.accountType}</div>
                <div className="nex-acc-pill-number">{acc.maskedAccountNumber || acc.maskedNumber || acc.accountNumber}</div>
                <div className="nex-acc-pill-balance">{formatCurrency(acc.balance || 0)}</div>
              </div>
            ))}
          </div>
        </section>

        {/* Category Breakdown & Spending Breakdown */}
        {analytics.categoryBreakdown.length > 0 && (
          <section className="nex-finances-category-section">
            <h3 className="nex-section-title">Deterministic Category Breakdown</h3>
            <div className="nex-category-bars-grid">
              {analytics.categoryBreakdown.slice(0, 6).map((cat) => (
                <div key={cat.category} className="nex-cat-bar-item">
                  <div className="nex-cat-bar-header">
                    <span className="nex-cat-name">{cat.category}</span>
                    <span className="nex-cat-amt">{formatCurrency(cat.amount)} ({cat.percentage}%)</span>
                  </div>
                  <div className="nex-cat-bar-track">
                    <div className="nex-cat-bar-fill" style={{ width: `${Math.min(100, cat.percentage)}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Unified Transaction Ledger */}
        <section className="nex-finances-ledger-section">
          <div className="nex-section-header">
            <div>
              <h3 className="nex-section-title">Unified Multi-Source Financial Ledger</h3>
              <p className="nex-section-subtitle">Seamlessly inspect NexBank transactions and imported external bank lines</p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="nex-ledger-filters">
            <div className="nex-filter-item">
              <label htmlFor="sourceFilterSelect">Source</label>
              <select
                id="sourceFilterSelect"
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
              >
                <option value="all">All Sources</option>
                <option value="nexbank_simulated">NexBank Simulated</option>
                <option value="imported">Statement Import</option>
                <option value="manual">Manual Entry</option>
              </select>
            </div>

            <div className="nex-filter-item">
              <label htmlFor="accountFilterSelect">Account</label>
              <select
                id="accountFilterSelect"
                value={accountFilter}
                onChange={(e) => setAccountFilter(e.target.value)}
              >
                <option value="all">All Accounts</option>
                {accounts.map((a) => (
                  <option key={a.id || a._id} value={a.id || a._id}>
                    {a.institutionName} • {a.nickname || a.accountType}
                  </option>
                ))}
              </select>
            </div>

            <div className="nex-filter-item">
              <label htmlFor="categoryFilterSelect">Category</label>
              <select
                id="categoryFilterSelect"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="nex-filter-item">
              <label htmlFor="typeFilterSelect">Type</label>
              <select
                id="typeFilterSelect"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
              >
                <option value="all">All Types</option>
                <option value="income">Credits (Inflow)</option>
                <option value="expense">Debits (Outflow)</option>
              </select>
            </div>

            <div className="nex-filter-item nex-filter-item--search">
              <label htmlFor="searchTransactionsInput">Search Narration</label>
              <input
                id="searchTransactionsInput"
                type="text"
                placeholder="Search merchant, narration..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
          </div>

          {/* Table */}
          {isLoading ? (
            <div className="nex-fin-loading">
              <span className="nex-spinner" />
              <p>Loading multi-source transactions...</p>
            </div>
          ) : transactions.length === 0 ? (
            <div className="nex-fin-empty">
              <p>No transactions match the selected criteria.</p>
              <button
                type="button"
                className="nex-btn nex-btn--sm nex-btn--secondary"
                onClick={() => {
                  setSourceFilter("all");
                  setAccountFilter("all");
                  setCategoryFilter("All");
                  setTypeFilter("all");
                  setSearchQuery("");
                }}
              >
                Clear Filters
              </button>
            </div>
          ) : (
            <div className="nex-ledger-table-wrap">
              <table className="nex-ledger-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description / Narration</th>
                    <th>Category</th>
                    <th>Account</th>
                    <th>Data Source</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((tx) => {
                    const isIncome = isCreditTransaction(tx);
                    const isReversed = isReversedTransaction(tx);
                    const displayAmt = `${isIncome ? "+" : "-"}${formatCurrency(tx.amount)}`;

                    return (
                      <tr key={tx.id || tx._id}>
                        <td className="nex-cell-date">
                          {new Date(tx.date).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                            year: "numeric"
                          })}
                        </td>
                        <td className="nex-cell-title">
                          <span className="tx-title-main">{tx.title || tx.description}</span>
                          {tx.merchant && <span className="tx-merchant-tag">{tx.merchant}</span>}
                          {isReversed && <span className="nex-ledger-reversed">Reversed</span>}
                        </td>
                        <td>
                          <span className="nex-cat-tag">{tx.category || "Other"}</span>
                        </td>
                        <td className="nex-cell-acc">
                          {tx.account?.institutionName || "NexBank"} • {tx.accountNumber?.slice(-4) ? `••${tx.accountNumber.slice(-4)}` : "Core"}
                        </td>
                        <td>{getSourceBadge(tx.sourceType)}</td>
                        <td className={`nex-cell-amt ${isIncome ? "nex-cell-amt--income" : "nex-cell-amt--expense"}`}>
                          {displayAmt}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="nex-pagination-footer">
              <button
                type="button"
                className="nex-btn nex-btn--sm nex-btn--secondary"
                disabled={pagination.page <= 1 || isLoading}
                onClick={() => loadData(pagination.page - 1)}
              >
                ← Previous
              </button>
              <span className="nex-pagination-info">
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
              </span>
              <button
                type="button"
                className="nex-btn nex-btn--sm nex-btn--secondary"
                disabled={pagination.page >= pagination.totalPages || isLoading}
                onClick={() => loadData(pagination.page + 1)}
              >
                Next →
              </button>
            </div>
          )}
        </section>
      </main>

      {/* Add External Account Modal */}
      {isAddAccountModalOpen && (
        <div className="nex-modal-overlay">
          <div className="nex-modal-card">
            <div className="nex-modal-header">
              <h3 className="nex-modal-title">Track External Bank Account</h3>
              <button
                type="button"
                className="nex-modal-close-btn"
                onClick={() => setIsAddAccountModalOpen(false)}
              >
                ✕
              </button>
            </div>

            <div className="nex-modal-disclaimer">
              <strong>Academic Engineering Simulation Notice:</strong> NexBank will never ask for your real banking passwords, PINs, CVVs, or OTPs. This record is purely a user-provided tracking balance.
            </div>

            {modalFeedback && (
              <div className={`nex-modal-banner nex-modal-banner--${modalFeedback.type}`}>
                {modalFeedback.message}
              </div>
            )}

            <form onSubmit={handleCreateExternalAccount} className="nex-modal-form">
              <div className="nex-form-group">
                <label className="nex-form-label" htmlFor="institutionNameInput">Bank / Institution Name</label>
                <input
                  id="institutionNameInput"
                  type="text"
                  className="nex-form-input"
                  placeholder="e.g. HDFC Bank, SBI, ICICI Bank"
                  value={newAccountForm.institutionName}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, institutionName: e.target.value })}
                  required
                />
              </div>

              <div className="nex-form-group">
                <label className="nex-form-label" htmlFor="accountNicknameInput">Account Nickname</label>
                <input
                  id="accountNicknameInput"
                  type="text"
                  className="nex-form-input"
                  placeholder="e.g. Salary Account, Emergency Fund"
                  value={newAccountForm.accountNickname}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, accountNickname: e.target.value })}
                />
              </div>

              <div className="nex-form-group">
                <label className="nex-form-label" htmlFor="accountTypeSelect">Account Type</label>
                <select
                  id="accountTypeSelect"
                  className="nex-form-input"
                  value={newAccountForm.accountType}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, accountType: e.target.value })}
                >
                  <option value="Savings Account">Savings Account</option>
                  <option value="Current Account">Current Account</option>
                  <option value="Salary Account">Salary Account</option>
                  <option value="Credit Card">Credit Card</option>
                  <option value="Loan Account">Loan Account</option>
                  <option value="Investment">Investment Account</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="nex-form-group">
                <label className="nex-form-label" htmlFor="maskedAccountNumberInput">Masked Account Number (Last 4 digits)</label>
                <input
                  id="maskedAccountNumberInput"
                  type="text"
                  className="nex-form-input"
                  placeholder="e.g. •••• 9104"
                  value={newAccountForm.maskedAccountNumber}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, maskedAccountNumber: e.target.value })}
                />
              </div>

              <div className="nex-form-group">
                <label className="nex-form-label" htmlFor="openingBalanceInput">Current / Opening Balance (₹)</label>
                <input
                  id="openingBalanceInput"
                  type="number"
                  step="0.01"
                  min="0"
                  className="nex-form-input"
                  placeholder="0.00"
                  value={newAccountForm.openingBalance}
                  onChange={(e) => setNewAccountForm({ ...newAccountForm, openingBalance: e.target.value })}
                />
              </div>

              <div className="nex-modal-actions">
                <button
                  type="button"
                  className="nex-btn nex-btn--secondary"
                  onClick={() => setIsAddAccountModalOpen(false)}
                  disabled={isCreatingAccount}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="nex-btn nex-btn--primary"
                  disabled={isCreatingAccount}
                >
                  {isCreatingAccount ? "Adding..." : "Add External Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default UnifiedFinancesPage;
