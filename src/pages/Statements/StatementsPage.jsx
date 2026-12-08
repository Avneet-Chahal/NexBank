import React, { useState, useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import DataSourceBadge from "../Dashboard/components/DataSourceBadge";
import { fetchDashboardData, formatCurrency } from "../../services/dashboardService";
import { fetchAccounts, downloadPdfStatement } from "../../services/accountService";
import { getAuthToken } from "../../services/authService";
import {
  isCreditTransaction,
  isDebitTransaction,
  isEligibleFinancialTransaction,
  isReversedTransaction
} from "../../../shared/financialTransactionRules.js";
import "./Statements.css";

export function StatementsPage({ user, onNavigate, onLogout }) {
  const [searchParams] = useSearchParams();
  const urlAccountId = searchParams.get("accountId") || "all";

  const [accounts, setAccounts] = useState([]);
  const [selectedAccountId, setSelectedAccountId] = useState(urlAccountId);

  const [transactions, setTransactions] = useState([]);
  const [dataSource, setDataSource] = useState("Loading...");
  const [isLoading, setIsLoading] = useState(true);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [error, setError] = useState(null);
  const [toastMessage, setToastMessage] = useState("");

  // Filters
  const [datePreset, setDatePreset] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  // Receipt Modal
  const [receiptTx, setReceiptTx] = useState(null);

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    window.addEventListener("nexbank_transaction_updated", loadInitialData);
    return () => window.removeEventListener("nexbank_transaction_updated", loadInitialData);
  }, []);

  useEffect(() => {
    if (urlAccountId) {
      setSelectedAccountId(urlAccountId);
    }
  }, [urlAccountId]);

  const loadInitialData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [dashRes, accsRes] = await Promise.all([
        fetchDashboardData(),
        fetchAccounts()
      ]);

      setTransactions(dashRes.transactions || []);
      setDataSource(dashRes.source || "Database");
      setAccounts(accsRes.accounts || []);
    } catch (err) {
      console.error("Failed to load statement data:", err);
      setError("Unable to load transactions for statement generation.");
    } finally {
      setIsLoading(false);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4000);
  };

  // Preset handlers
  const handlePresetChange = (preset) => {
    setDatePreset(preset);
    const now = new Date();

    if (preset === "30days") {
      const past = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      setStartDate(past.toISOString().slice(0, 10));
      setEndDate(now.toISOString().slice(0, 10));
    } else if (preset === "month") {
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(firstDay.toISOString().slice(0, 10));
      setEndDate(now.toISOString().slice(0, 10));
    } else if (preset === "90days") {
      const past = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      setStartDate(past.toISOString().slice(0, 10));
      setEndDate(now.toISOString().slice(0, 10));
    } else if (preset === "all") {
      setStartDate("");
      setEndDate("");
    }
  };

  // Find currently active account object
  const currentAccount = useMemo(() => {
    if (!selectedAccountId || selectedAccountId === "all") return null;
    return accounts.find(
      (a) =>
        a._id === selectedAccountId ||
        a.id === selectedAccountId ||
        a.accountNumber === selectedAccountId
    );
  }, [accounts, selectedAccountId]);

  // Filtered transactions for active account and date/type filters
  const filteredTransactions = useMemo(() => {
    let list = [...transactions];

    // 1. Account Filter
    if (currentAccount && currentAccount.accountNumber) {
      list = list.filter((t) => {
        if (!t.accountNumber) return true; // Legacy transactions match primary
        return t.accountNumber === currentAccount.accountNumber;
      });
    }

    // 2. Type Filter
    if (typeFilter !== "all") {
      list = list.filter((transaction) =>
        typeFilter === "income"
          ? isCreditTransaction(transaction)
          : typeFilter === "expense"
          ? isDebitTransaction(transaction)
          : transaction.type && transaction.type.toLowerCase() === typeFilter.toLowerCase()
      );
    }

    // 3. Date Filter
    if (startDate || endDate) {
      const startTs = startDate ? new Date(startDate).getTime() : null;
      const endTs = endDate ? new Date(endDate).setHours(23, 59, 59, 999) : null;

      list = list.filter((t) => {
        if (!t.date) return true;
        const txTime = new Date(t.date).getTime();
        if (startTs && txTime < startTs) return false;
        if (endTs && txTime > endTs) return false;
        return true;
      });
    }

    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, currentAccount, typeFilter, startDate, endDate]);

  // Authoritative Ledger Calculations
  const totalCredits = useMemo(
    () =>
      filteredTransactions
        .filter((t) => isEligibleFinancialTransaction(t) && isCreditTransaction(t))
        .reduce((sum, t) => sum + Number(t.amount || 0), 0),
    [filteredTransactions]
  );

  const totalDebits = useMemo(
    () =>
      filteredTransactions
        .filter((t) => isEligibleFinancialTransaction(t) && isDebitTransaction(t))
        .reduce((sum, t) => sum + Number(t.amount || 0), 0),
    [filteredTransactions]
  );

  const baseAccountBalance = currentAccount
    ? Number(currentAccount.balance || 0)
    : Number(user?.balance || 84250.75);

  // Compute opening balance before startDate
  const openingBalance = useMemo(() => {
    if (!startDate) return baseAccountBalance;

    const startTs = new Date(startDate).getTime();
    let priorList = transactions.filter((t) => {
      if (!t.date) return false;
      return new Date(t.date).getTime() < startTs;
    });

    if (currentAccount && currentAccount.accountNumber) {
      priorList = priorList.filter((t) => !t.accountNumber || t.accountNumber === currentAccount.accountNumber);
    }

    const priorIncome = priorList
      .filter((t) => isEligibleFinancialTransaction(t) && isCreditTransaction(t))
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const priorExpense = priorList
      .filter((t) => isEligibleFinancialTransaction(t) && isDebitTransaction(t))
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    return Math.max(0, baseAccountBalance + priorIncome - priorExpense);
  }, [startDate, transactions, currentAccount, baseAccountBalance]);

  const closingBalance = Math.max(0, openingBalance + totalCredits - totalDebits);
  const periodStartLabel = startDate
    ? new Date(`${startDate}T00:00:00`).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      })
    : currentAccount?.createdAt
    ? new Date(currentAccount.createdAt).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
      })
    : "All available history";
  const statementPeriodLabel = `${startDate || "All records"} – ${endDate || "Today"}`;

  // PDF Statement Download Handler
  const handleDownloadPDF = async () => {
    setIsDownloadingPdf(true);
    try {
      const targetAccId = currentAccount?._id || currentAccount?.accountNumber || accounts[0]?._id || "NB8577145";
      await downloadPdfStatement(targetAccId, {
        from: startDate,
        to: endDate,
        type: typeFilter !== "all" ? typeFilter : undefined
      });
      showToast("PDF Statement downloaded successfully.");
    } catch (err) {
      console.warn("PDF stream download fallback: printing window:", err);
      window.print();
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // CSV Export with Node.js Stream Backend support + client fallback
  const handleExportCSV = async () => {
    const token = getAuthToken();

    if (token) {
      try {
        const queryParams = new URLSearchParams();
        if (startDate) queryParams.append("from", startDate);
        if (endDate) queryParams.append("to", endDate);
        if (typeFilter !== "all") queryParams.append("type", typeFilter);

        const res = await fetch(`http://localhost:5000/api/accounts/statement/export?${queryParams.toString()}`, {
          headers: { Authorization: `Bearer ${token}` }
        });

        if (res.ok) {
          const blob = await res.blob();
          const downloadUrl = window.URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = downloadUrl;
          link.download = `nexbank_statement_${Date.now()}.csv`;
          document.body.appendChild(link);
          link.click();
          link.remove();
          window.URL.revokeObjectURL(downloadUrl);
          return;
        }
      } catch (backendErr) {
        console.warn("Backend streaming export unavailable, using client-side generator:", backendErr.message);
      }
    }

    // Client-side fallback generator
    const escapeCsv = (str) => `"${String(str || "").replace(/"/g, '""')}"`;
    const rows = [
      ["Transaction ID", "Date", "Description", "Category", "Type", "Amount (INR)", "Status"]
    ];

    filteredTransactions.forEach((tx) => {
      rows.push([
        tx.id || tx.transactionId,
        tx.date,
        tx.title,
        tx.category,
        tx.type ? tx.type.toUpperCase() : "EXPENSE",
        Number(tx.amount || 0).toFixed(2),
        tx.status || "Completed"
      ]);
    });

    const csvContent = rows.map((r) => r.map(escapeCsv).join(",")).join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `nexbank_statement_${Date.now()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrintStatement = () => {
    window.print();
  };

  return (
    <div className="statements-layout">
      <main className="statements-main">
        {toastMessage && (
          <div className="accounts-toast" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Header */}
        <div className="statements-header">
          <div>
            <h1 className="statements-header__title">Account Statements</h1>
            <p className="statements-header__subtitle">
              View, filter and download your account statements.
            </p>
          </div>

          <div className="statements-header__actions">
            <div className="statements-source">
              <DataSourceBadge source={dataSource} />
            </div>

            <button
              type="button"
              className="statement-action-btn statement-action-btn--primary"
              onClick={handleDownloadPDF}
              disabled={isDownloadingPdf}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>{isDownloadingPdf ? "Generating..." : "Download PDF"}</span>
            </button>

            <button
              type="button"
              className="statement-action-btn statement-action-btn--secondary"
              onClick={handleExportCSV}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
              </svg>
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              className="statement-action-btn statement-action-btn--secondary"
              onClick={handlePrintStatement}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                <polyline points="6 9 6 2 18 2 18 9" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="8" />
              </svg>
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Filter Toolbar Card */}
        <section className="statement-filter-card">
          <div className="statement-filter-row statement-filter-row--controls">
            {/* Account Selector */}
            <div className="account-selector-wrap">
              <label className="filter-label" htmlFor="acc-filter-select">Account</label>
              <select
                id="acc-filter-select"
                className="account-select-dropdown"
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
              >
                <option value="all">All Accounts (Consolidated)</option>
                {accounts.map((acc) => (
                  <option key={acc._id || acc.accountNumber} value={acc._id || acc.accountNumber}>
                    {acc.accountNumber} - {acc.nickname || acc.accountType} {acc.isPrimary ? "(Primary)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="date-inputs-wrap">
              <label className="statement-filter-control">
                <span className="filter-label">From date</span>
                <input
                  type="date"
                  className="filter-date-input"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setDatePreset("custom");
                  }}
                  aria-label="Statement start date"
                />
              </label>
              <label className="statement-filter-control">
                <span className="filter-label">To date</span>
                <input
                  type="date"
                  className="filter-date-input"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setDatePreset("custom");
                  }}
                  aria-label="Statement end date"
                />
              </label>
            </div>

            <label className="statement-filter-control statement-cashflow-control">
              <span className="filter-label">Cashflow type</span>
              <select
                className="transactions-sort-select"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                aria-label="Filter transaction flow"
              >
                <option value="all">All Cashflow</option>
                <option value="income">Credits Only (+)</option>
                <option value="expense">Debits Only (-)</option>
              </select>
            </label>
          </div>

          <div className="statement-preset-row" aria-label="Quick date ranges">
            <span className="filter-label">Quick range</span>
            <div className="preset-pills">
              <button
                type="button"
                className={`type-pill-btn ${datePreset === "all" ? "type-pill-btn--active" : ""}`}
                onClick={() => handlePresetChange("all")}
                aria-pressed={datePreset === "all"}
              >
                All Records
              </button>
              <button
                type="button"
                className={`type-pill-btn ${datePreset === "month" ? "type-pill-btn--active" : ""}`}
                onClick={() => handlePresetChange("month")}
                aria-pressed={datePreset === "month"}
              >
                This Month
              </button>
              <button
                type="button"
                className={`type-pill-btn ${datePreset === "30days" ? "type-pill-btn--active" : ""}`}
                onClick={() => handlePresetChange("30days")}
                aria-pressed={datePreset === "30days"}
              >
                30 Days
              </button>
              <button
                type="button"
                className={`type-pill-btn ${datePreset === "90days" ? "type-pill-btn--active" : ""}`}
                onClick={() => handlePresetChange("90days")}
                aria-pressed={datePreset === "90days"}
              >
                90 Days
              </button>
            </div>
          </div>
        </section>

        {/* 4 Statement Metric Cards: Opening, Credits, Debits, Closing Balance */}
        <section className="statement-summary-grid">
          <div className="summary-card">
            <div className="summary-card__topline">
              <span className="summary-card__label">Opening Balance</span>
              <span className="summary-card__icon summary-card__icon--neutral" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3" y="6" width="18" height="14" rx="2" />
                  <path d="M3 10h18M16 15h2" />
                  <path d="M6 6V4h12v2" />
                </svg>
              </span>
            </div>
            <div className="summary-card__value">{formatCurrency(openingBalance)}</div>
            <span className="summary-card__sub">Period starts {periodStartLabel}</span>
          </div>

          <div className="summary-card summary-card--credit">
            <div className="summary-card__topline">
              <span className="summary-card__label">Total Credits</span>
              <span className="summary-card__icon summary-card__icon--credit" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M12 19V5m-6 6 6-6 6 6" />
                  <path d="M4 20h16" />
                </svg>
              </span>
            </div>
            <div className="summary-card__value text-success">+{formatCurrency(totalCredits)}</div>
            <span className="summary-card__sub">
              {filteredTransactions.filter((t) => isEligibleFinancialTransaction(t) && isCreditTransaction(t)).length} inward deposits
            </span>
          </div>

          <div className="summary-card summary-card--debit">
            <div className="summary-card__topline">
              <span className="summary-card__label">Total Debits</span>
              <span className="summary-card__icon summary-card__icon--debit" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M12 5v14m6-6-6 6-6-6" />
                  <path d="M4 4h16" />
                </svg>
              </span>
            </div>
            <div className="summary-card__value text-danger">-{formatCurrency(totalDebits)}</div>
            <span className="summary-card__sub">
              {filteredTransactions.filter((t) => isEligibleFinancialTransaction(t) && isDebitTransaction(t)).length} outward payments
            </span>
          </div>

          <div className="summary-card summary-card--closing">
            <div className="summary-card__topline">
              <span className="summary-card__label">Closing Balance</span>
              <span className="summary-card__icon summary-card__icon--neutral" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M3 9h18v11H3zM2 9l10-6 10 6" />
                  <path d="M7 13v3m5-3v3m5-3v3" />
                </svg>
              </span>
            </div>
            <div className="summary-card__value">{formatCurrency(closingBalance)}</div>
            <span className="summary-card__sub">Selected period · {statementPeriodLabel}</span>
          </div>
        </section>

        {/* Transactions Table */}
        <section className="statement-table-card">
          <div className="statement-table-header">
            <h2 className="statement-table-title">Transaction Records</h2>
            <span className="statement-table-count">
              Showing {filteredTransactions.length - filteredTransactions.filter(isReversedTransaction).length} non-reversed entries ·{" "}
              {filteredTransactions.filter(isReversedTransaction).length} reversed audit records
            </span>
          </div>

          {isLoading ? (
            <div className="statement-loading">
              <div className="spinner" />
              <p>Reconciling account ledgers...</p>
            </div>
          ) : filteredTransactions.length > 0 ? (
            <div className="statement-table-wrapper">
              <table className="statement-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Reference ID</th>
                    <th>Description</th>
                    <th>Category</th>
                    <th>Flow Type</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.map((tx) => {
                    const isCredit = isCreditTransaction(tx);
                    const isReversed = isReversedTransaction(tx);
                    const txRef = tx.transactionId || tx.id || tx._id;
                    const status = isReversed ? "Reversed" : tx.status || "Completed";
                    const normalizedStatus = status.toLowerCase();
                    const statusClass = isReversed
                      ? "reversed"
                      : normalizedStatus.includes("pend")
                      ? "pending"
                      : normalizedStatus.includes("fail") || normalizedStatus.includes("cancel")
                      ? "failed"
                      : "completed";
                    return (
                      <tr key={tx.id || tx.transactionId || tx._id}>
                        <td className="statement-td-date">
                          {tx.date
                            ? new Date(tx.date).toLocaleDateString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric"
                              })
                            : "-"}
                        </td>
                        <td><span className="statement-td-mono">{txRef || "-"}</span></td>
                        <td className="statement-td-desc">{tx.title}</td>
                        <td className="statement-td-category">{tx.category || "Uncategorized"}</td>
                        <td>
                          <span className={`statement-badge statement-badge--${isCredit ? "credit" : "debit"}`}>
                            {isCredit ? "CREDIT" : "DEBIT"}
                          </span>
                        </td>
                        <td className={`statement-td-amount ${isCredit ? "statement-td-amount--income" : "statement-td-amount--expense"}`}>
                          {isCredit ? "+" : "-"}
                          {formatCurrency(tx.amount)}
                        </td>
                        <td>
                          <span className={`statement-status-pill statement-status-pill--${statusClass}`}>
                            <span className="statement-status-dot" />
                            {status}
                          </span>
                        </td>
                        <td>
                          <button
                            type="button"
                            className="receipt-btn"
                            onClick={() => setReceiptTx(tx)}
                            title="View digital receipt"
                            aria-label={`View receipt for ${txRef || tx.title}`}
                          >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                              <path d="M6 3h9l4 4v14H6z" />
                              <path d="M14 3v5h5M9 12h7m-7 4h7" />
                            </svg>
                            Receipt
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="statement-empty">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                <circle cx="12" cy="12" r="10" />
                <line x1="8" y1="12" x2="16" y2="12" />
              </svg>
              <h3>No Transactions Match Selected Filters</h3>
              <p>Try expanding your date range or clearing the cashflow type filter.</p>
              <button
                type="button"
                className="reset-filters-btn"
                onClick={() => {
                  setDatePreset("all");
                  setStartDate("");
                  setEndDate("");
                  setTypeFilter("all");
                  setSelectedAccountId("all");
                }}
              >
                Reset All Filters
              </button>
            </div>
          )}
        </section>

        {/* Digital Receipt Modal */}
        {receiptTx && (
          <div className="modal-backdrop" onClick={() => setReceiptTx(null)}>
            <div className="modal-card receipt-modal-card" onClick={(e) => e.stopPropagation()}>
              <div className="receipt-modal-header">
                <span className="receipt-bank-name">NexBank Digital Receipt</span>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setReceiptTx(null)}
                >
                  &times;
                </button>
              </div>

              <div className="receipt-modal-amount">
                <span className={isCreditTransaction(receiptTx) ? "text-success" : "text-danger"}>
                  {isCreditTransaction(receiptTx) ? "+" : "-"}
                  {formatCurrency(receiptTx.amount)}
                </span>
                <span className="receipt-settled-tag">
                  {isReversedTransaction(receiptTx) ? "Reversed · Audit Record" : "Settled · Authoritative"}
                </span>
              </div>

              <div className="receipt-modal-body">
                <div className="receipt-row">
                  <span className="r-label">Transaction Reference:</span>
                  <span className="r-value font-mono font-bold">{receiptTx.transactionId || receiptTx.id}</span>
                </div>
                <div className="receipt-row">
                  <span className="r-label">Description:</span>
                  <span className="r-value font-bold">{receiptTx.title}</span>
                </div>
                <div className="receipt-row">
                  <span className="r-label">Category:</span>
                  <span className="r-value">{receiptTx.category}</span>
                </div>
                <div className="receipt-row">
                  <span className="r-label">Date &amp; Time:</span>
                  <span className="r-value">{new Date(receiptTx.date).toLocaleString("en-IN")}</span>
                </div>
                <div className="receipt-row">
                  <span className="r-label">Payment Rail:</span>
                  <span className="r-value">{receiptTx.paymentMethod || "Internal Ledger Direct"}</span>
                </div>
              </div>

              <div className="receipt-modal-footer">
                <button
                  type="button"
                  className="modal-print-btn"
                  onClick={() => window.print()}
                >
                  Print Voucher
                </button>
                <button
                  type="button"
                  className="modal-done-btn"
                  onClick={() => setReceiptTx(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default StatementsPage;
