import TopNavbar from "../../components/common/TopNavbar";
import React, { useEffect, useMemo, useState } from "react";
import DataSourceBadge from "../Dashboard/components/DataSourceBadge";
import { formatCurrency } from "../../services/dashboardService";
import {
  downloadCsvStatement,
  downloadPdfStatement,
  fetchAccountStatement,
  fetchAccounts
} from "../../services/accountService";
import { useNotification } from "../../context/NotificationContext";
import { fetchCards, getSelectedCardId, SELECTED_CARD_CHANGED_EVENT } from "../../services/cardService";
import { isCreditTransaction, isReversedTransaction } from "../../../shared/financialTransactionRules.js";
import "./Statements.css";

const PAGE_SIZE = 10;

function toDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function statementDateLabel(value) {
  if (!value) return "All available history";
  return new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function getErrorMessage(error, fallback) {
  return error?.response?.data?.error?.message || error?.response?.data?.message || error?.message || fallback;
}

export function StatementsPage({ user, onNavigate, onLogout }) {
  const { showToast: showGlobalToast } = useNotification();
  const urlAccountId = new URLSearchParams(window.location.search).get("accountId") || "all";
  const [accounts, setAccounts] = useState([]);
  const [selectedAccountId, setSelectedAccountId] = useState(urlAccountId);
  const [isSecondaryCardScope, setIsSecondaryCardScope] = useState(false);
  const [cardScopeReady, setCardScopeReady] = useState(false);
  const [selectedCardId, setSelectedCardId] = useState("");
  const [statement, setStatement] = useState(null);
  const [dataSource, setDataSource] = useState("Loading...");
  const [isLoading, setIsLoading] = useState(true);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isDownloadingCsv, setIsDownloadingCsv] = useState(false);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [page, setPage] = useState(1);
  const [datePreset, setDatePreset] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [receiptTx, setReceiptTx] = useState(null);
  const [printStatement, setPrintStatement] = useState(null);

  const dateRangeError = startDate && endDate && startDate > endDate
    ? "From Date must be on or before To Date."
    : "";
  const statementFilters = {
    from: startDate || undefined,
    to: endDate || undefined,
    type: typeFilter,
    status: statusFilter,
    ...(isSecondaryCardScope && selectedCardId ? { cardId: selectedCardId } : {})
  };
  const pageTransactions = statement?.transactions || [];
  const pagination = statement?.pagination || { page: 1, total: 0, totalPages: 1 };
  const totalRecords = pagination.total ?? statement?.transactionCount ?? 0;
  const firstRecord = totalRecords ? (page - 1) * PAGE_SIZE + 1 : 0;
  const lastRecord = Math.min(page * PAGE_SIZE, totalRecords);
  const openingBalance = statement?.openingBalance;
  const totalCredits = statement?.totalCredits;
  const totalDebits = statement?.totalDebits;
  const closingBalance = statement?.closingBalance;
  const periodLabel = `${statementDateLabel(startDate)} – ${endDate ? statementDateLabel(endDate) : "Today"}`;

  const groupedTransactions = useMemo(() => {
    const groups = [];
    for (const transaction of pageTransactions) {
      const key = transaction.date
        ? new Date(transaction.date).toLocaleDateString("en-IN", {
            weekday: "long",
            day: "2-digit",
            month: "long",
            year: "numeric"
          })
        : "Date unavailable";
      let group = groups[groups.length - 1];
      if (!group || group.date !== key) {
        group = { date: key, transactions: [] };
        groups.push(group);
      }
      group.transactions.push(transaction);
    }
    return groups;
  }, [pageTransactions]);

  useEffect(() => {
    let active = true;
    const loadAccounts = async () => {
      try {
        const [response, cardsResponse] = await Promise.all([fetchAccounts(), fetchCards()]);
        if (active) {
          const allAccounts = response.accounts || [];
          const selectedCard = (cardsResponse.cards || []).find((card) =>
            String(card._id || card.id || "") === String(getSelectedCardId() || "")
          ) || (cardsResponse.cards || []).find((card) => card.isPrimary) || null;
          setSelectedCardId(selectedCard && !selectedCard.isPrimary ? String(selectedCard._id || selectedCard.id) : "");
          const linkedAccount = selectedCard && !selectedCard.isPrimary
            ? allAccounts.find((account) =>
                (selectedCard.account && String(account._id || account.id) === String(selectedCard.account)) ||
                (selectedCard.accountNumber && account.accountNumber === selectedCard.accountNumber)
              )
            : null;
          setIsSecondaryCardScope(Boolean(selectedCard && !selectedCard.isPrimary));
          setAccounts(linkedAccount ? [linkedAccount] : allAccounts);
          if (!selectedCard?.isPrimary) {
            const linkedAccountId = linkedAccount?._id || linkedAccount?.id;
            setSelectedAccountId(linkedAccountId ? String(linkedAccountId) : "");
          }
          setCardScopeReady(true);
        }
      } catch (loadError) {
        if (active) {
          setError(getErrorMessage(loadError, "Unable to load your accounts."));
          setCardScopeReady(true);
        }
      }
    };
    loadAccounts();
    const handleTransactionUpdate = () => setRefreshKey((current) => current + 1);
    const handleCardChange = () => {
      loadAccounts();
      setRefreshKey((current) => current + 1);
    };
    window.addEventListener("nexbank_transaction_updated", handleTransactionUpdate);
    window.addEventListener(SELECTED_CARD_CHANGED_EVENT, handleCardChange);
    return () => {
      active = false;
      window.removeEventListener("nexbank_transaction_updated", handleTransactionUpdate);
      window.removeEventListener(SELECTED_CARD_CHANGED_EVENT, handleCardChange);
    };
  }, []);

  useEffect(() => {
    if (urlAccountId !== "all" || !isSecondaryCardScope) {
      setSelectedAccountId(urlAccountId);
    }
    setPage(1);
  }, [urlAccountId, isSecondaryCardScope]);

  useEffect(() => {
    let active = true;
    if (dateRangeError) {
      setStatement(null);
      setError(dateRangeError);
      setIsLoading(false);
      return () => {
        active = false;
      };
    }
    if (!cardScopeReady) return undefined;
    if (isSecondaryCardScope && !selectedAccountId) {
      setStatement(null);
      setError("The selected secondary card has no linked account for statements.");
      setIsLoading(false);
      return undefined;
    }

    setIsLoading(true);
    setError("");
    fetchAccountStatement(selectedAccountId || "all", {
      ...statementFilters,
      page,
      limit: PAGE_SIZE
    })
      .then((response) => {
        if (!active) return;
        setStatement(response);
        if (response.source) setDataSource(response.source);
      })
      .catch((loadError) => {
        if (!active) return;
        setStatement(null);
        setError(getErrorMessage(loadError, "Unable to load the selected statement."));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedAccountId, startDate, endDate, typeFilter, statusFilter, page, dateRangeError, refreshKey, cardScopeReady, isSecondaryCardScope]);

  useEffect(() => {
    if (!printStatement) return undefined;
    const clearPrintStatement = () => setPrintStatement(null);
    window.addEventListener("afterprint", clearPrintStatement, { once: true });
    const timer = window.setTimeout(() => window.print(), 100);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("afterprint", clearPrintStatement);
    };
  }, [printStatement]);

  const showToast = (message, kind = "success") => {
    showGlobalToast({
      type: kind === "error" ? "error" : "success",
      title: kind === "error" ? "Statement Action Failed" : "Account Statement Generated",
      message
    });
  };

  const resetFilters = () => {
    setSelectedAccountId("all");
    setDatePreset("all");
    setStartDate("");
    setEndDate("");
    setTypeFilter("all");
    setStatusFilter("all");
    setPage(1);
  };

  const setPreset = (preset) => {
    setDatePreset(preset);
    setPage(1);
    const today = new Date();
    const todayValue = toDateInputValue(today);
    if (preset === "all") {
      setStartDate("");
      setEndDate("");
      return;
    }
    if (preset === "custom") return;
    if (preset === "month") {
      setStartDate(toDateInputValue(new Date(today.getFullYear(), today.getMonth(), 1)));
      setEndDate(todayValue);
      return;
    }
    const days = preset === "30days" ? 29 : 89;
    const firstDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days);
    setStartDate(toDateInputValue(firstDay));
    setEndDate(todayValue);
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      await downloadPdfStatement(selectedAccountId || "all", statementFilters);
      showToast("PDF statement downloaded.");
    } catch (downloadError) {
      showToast(getErrorMessage(downloadError, "Unable to download the PDF statement."), "error");
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleExportCsv = async () => {
    setIsDownloadingCsv(true);
    try {
      await downloadCsvStatement(selectedAccountId || "all", statementFilters);
      showToast("CSV statement downloaded.");
    } catch (downloadError) {
      showToast(getErrorMessage(downloadError, "Unable to export the CSV statement."), "error");
    } finally {
      setIsDownloadingCsv(false);
    }
  };

  const handlePrintStatement = async () => {
    try {
      const fullStatement = await fetchAccountStatement(selectedAccountId || "all", {
        ...statementFilters,
        all: true
      });
      setPrintStatement(fullStatement);
      showToast("Filtered statement is ready to print.");
    } catch (printError) {
      showToast(getErrorMessage(printError, "Unable to prepare the filtered statement for printing."), "error");
    }
  };

  const renderTransactionRow = (transaction) => {
    const credit = isCreditTransaction(transaction);
    const reversed = isReversedTransaction(transaction);
    const transactionRef = transaction.transactionId || transaction.id || transaction._id;
    const status = reversed ? "Reversed" : transaction.status || "Completed";
    const normalizedStatus = status.toLowerCase();
    const statusClass = reversed
      ? "reversed"
      : normalizedStatus.includes("pend")
      ? "pending"
      : normalizedStatus.includes("fail") || normalizedStatus.includes("cancel")
      ? "failed"
      : "completed";
    return (
      <tr key={transactionRef}>
        <td className="statement-td-date">
          {transaction.date
            ? new Date(transaction.date).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric"
              })
            : "-"}
        </td>
        <td><span className="statement-td-mono">{transactionRef || "-"}</span></td>
        <td className="statement-td-desc">{transaction.title || transaction.description || "Transaction"}</td>
        <td className="statement-td-category">{transaction.category || "Uncategorized"}</td>
        <td>
          <span className={`statement-badge statement-badge--${credit ? "credit" : "debit"}`}>
            {credit ? "CREDIT" : "DEBIT"}
          </span>
        </td>
        <td className={`statement-td-amount ${credit ? "statement-td-amount--income" : "statement-td-amount--expense"}`}>
          {credit ? "+" : "-"}{formatCurrency(transaction.amount)}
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
            onClick={() => setReceiptTx(transaction)}
            title="View digital receipt"
            aria-label={`View receipt for ${transactionRef || transaction.title}`}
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
  };

  const summaryValue = (value) => statement ? formatCurrency(value || 0) : "—";

  return (
    <div className="statements-layout">
      <TopNavbar user={user} activePage="statements" onNavigate={onNavigate} onLogout={onLogout} />
      <main className="statements-main">
        <div className="statements-header">
          <div>
            <h1 className="statements-header__title">Account Statements</h1>
            <p className="statements-header__subtitle">
              Browse, filter and export transactions for your selected accounts and statement period.
            </p>
          </div>
          <div className="statements-header__actions">
            <div className="statements-source"><DataSourceBadge source={dataSource} /></div>
            <button type="button" className="statement-action-btn statement-action-btn--primary" onClick={handleDownloadPdf} disabled={isDownloadingPdf || !statement}>
              <span>{isDownloadingPdf ? "Generating..." : "Download PDF"}</span>
            </button>
            <button type="button" className="statement-action-btn statement-action-btn--secondary" onClick={handleExportCsv} disabled={isDownloadingCsv || !statement}>
              <span>{isDownloadingCsv ? "Exporting..." : "Export CSV"}</span>
            </button>
            <button type="button" className="statement-action-btn statement-action-btn--secondary" onClick={handlePrintStatement} disabled={!statement}>
              <span>Print</span>
            </button>
          </div>
        </div>

        <section className="statement-filter-card" aria-label="Statement filters">
          <div className="statement-filter-row statement-filter-row--controls">
            <label className="account-selector-wrap" htmlFor="acc-filter-select">
              <span className="filter-label">Account</span>
              <select
                id="acc-filter-select"
                className="account-select-dropdown"
                value={selectedAccountId}
                onChange={(event) => {
                  setSelectedAccountId(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Accounts (Consolidated)</option>
                {accounts.map((account) => {
                  const id = String(account._id || account.id || account.accountNumber);
                  return (
                    <option key={id} value={id}>
                      {account.accountNumber} - {account.nickname || account.accountType} {account.isPrimary ? "(Primary)" : ""}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="statement-filter-control">
              <span className="filter-label">Cashflow Type</span>
              <select
                className="transactions-sort-select"
                value={typeFilter}
                onChange={(event) => {
                  setTypeFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Cashflows</option>
                <option value="credits">Credits</option>
                <option value="debits">Debits</option>
              </select>
            </label>

            <label className="statement-filter-control">
              <span className="filter-label">Transaction Status</span>
              <select
                className="transactions-sort-select"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="all">All Statuses</option>
                <option value="completed">Completed</option>
                <option value="reversed">Reversed</option>
              </select>
            </label>

            <div className="statement-filter-control">
              <span className="filter-label">Custom Date Range</span>
              <div className="date-inputs-wrap">
                <label className="statement-filter-control">
                  <span className="filter-label">From Date</span>
                  <input
                    type="date"
                    className="filter-date-input"
                    value={startDate}
                    max={endDate || undefined}
                    onChange={(event) => {
                      setDatePreset("custom");
                      setStartDate(event.target.value);
                      setPage(1);
                    }}
                    aria-label="From Date"
                  />
                </label>
                <label className="statement-filter-control">
                  <span className="filter-label">To Date</span>
                  <input
                    type="date"
                    className="filter-date-input"
                    value={endDate}
                    min={startDate || undefined}
                    onChange={(event) => {
                      setDatePreset("custom");
                      setEndDate(event.target.value);
                      setPage(1);
                    }}
                    aria-label="To Date"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="statement-preset-row" aria-label="Quick date ranges">
            <span className="filter-label">Quick Date Filter</span>
            <div className="preset-pills">
              {[
                ["all", "All Records"],
                ["month", "This Month"],
                ["30days", "Last 30 Days"],
                ["90days", "Last 90 Days"],
                ["custom", "Custom Range"]
              ].map(([preset, label]) => (
                <button
                  type="button"
                  key={preset}
                  className={`type-pill-btn ${datePreset === preset ? "type-pill-btn--active" : ""}`}
                  onClick={() => setPreset(preset)}
                  aria-pressed={datePreset === preset}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {dateRangeError && <p className="statement-filter-error" role="alert">{dateRangeError}</p>}
        </section>

        <section className="statement-summary-grid" aria-label="Filtered statement summary">
          <div className="summary-card">
            <div className="summary-card__topline"><span className="summary-card__label">Opening Balance</span></div>
            <div className="summary-card__value">{summaryValue(openingBalance)}</div>
            <span className="summary-card__sub">Before {statementDateLabel(startDate)}</span>
          </div>
          <div className="summary-card summary-card--credit">
            <div className="summary-card__topline"><span className="summary-card__label">Total Credits</span></div>
            <div className="summary-card__value text-success">{statement ? `+${summaryValue(totalCredits)}` : "—"}</div>
            <span className="summary-card__sub">Eligible credits in this filtered view</span>
          </div>
          <div className="summary-card summary-card--debit">
            <div className="summary-card__topline"><span className="summary-card__label">Total Debits</span></div>
            <div className="summary-card__value text-danger">{statement ? `-${summaryValue(totalDebits)}` : "—"}</div>
            <span className="summary-card__sub">Eligible debits in this filtered view</span>
          </div>
          <div className="summary-card summary-card--closing">
            <div className="summary-card__topline"><span className="summary-card__label">Closing Balance</span></div>
            <div className="summary-card__value">{summaryValue(closingBalance)}</div>
            <span className="summary-card__sub">Filtered period · {periodLabel}</span>
          </div>
        </section>

        <section className="statement-table-card">
          <div className="statement-table-header">
            <div>
              <h2 className="statement-table-title">Transaction Records</h2>
              <span className="statement-table-count">
                {totalRecords} record{totalRecords === 1 ? "" : "s"} match the selected filters
              </span>
            </div>
            <div className="statement-record-count" aria-live="polite">
              Showing {firstRecord}–{lastRecord} of {totalRecords}
            </div>
          </div>

          {isLoading ? (
            <div className="statement-loading"><div className="spinner" /><p>Loading filtered statement...</p></div>
          ) : error ? (
            <div className="statement-empty" role="alert"><h3>Statement unavailable</h3><p>{error}</p></div>
          ) : pageTransactions.length ? (
            <div className="statement-table-wrapper">
              <table className="statement-table">
                <thead>
                  <tr>
                    <th>Date</th><th>Reference ID</th><th>Description</th><th>Category</th>
                    <th>Flow Type</th><th>Amount</th><th>Status</th><th>Action</th>
                  </tr>
                </thead>
                {groupedTransactions.map((group) => (
                  <tbody key={group.date}>
                    <tr className="statement-date-group"><th colSpan="8">{group.date}</th></tr>
                    {group.transactions.map(renderTransactionRow)}
                  </tbody>
                ))}
              </table>
            </div>
          ) : (
            <div className="statement-empty">
              <h3>No Transactions Match Selected Filters</h3>
              <p>Try a wider date range or clear one or more filters.</p>
              <button type="button" className="reset-filters-btn" onClick={resetFilters}>Reset All Filters</button>
            </div>
          )}

          {!isLoading && !error && totalRecords > 0 && (
            <nav className="statement-pagination" aria-label="Statement pages">
              <button
                type="button"
                className="statement-page-btn"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
              >
                Previous
              </button>
              <span>Page {page} of {pagination.totalPages || 1}</span>
              <button
                type="button"
                className="statement-page-btn"
                onClick={() => setPage((current) => Math.min(pagination.totalPages || 1, current + 1))}
                disabled={page >= (pagination.totalPages || 1)}
              >
                Next
              </button>
            </nav>
          )}
        </section>

        {printStatement && (
          <section className="statement-print-view">
            <h1>NexBank Account Statement</h1>
            <p>{printStatement.account?.accountNumber || "All owned accounts"} · {printStatement.period?.from} to {printStatement.period?.to}</p>
            <div className="statement-print-summary">
              <span>Opening: {formatCurrency(printStatement.openingBalance)}</span>
              <span>Credits: {formatCurrency(printStatement.totalCredits)}</span>
              <span>Debits: {formatCurrency(printStatement.totalDebits)}</span>
              <span>Closing: {formatCurrency(printStatement.closingBalance)}</span>
            </div>
            <table className="statement-print-table">
              <thead><tr><th>Date</th><th>Reference</th><th>Description</th><th>Type</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                {(printStatement.transactions || []).map((transaction) => (
                  <tr key={transaction.transactionId || transaction.id || transaction._id}>
                    <td>{transaction.date ? new Date(transaction.date).toLocaleDateString("en-IN") : "-"}</td>
                    <td>{transaction.transactionId || transaction.id || transaction._id}</td>
                    <td>{transaction.title || transaction.description || "Transaction"}</td>
                    <td>{isCreditTransaction(transaction) ? "Credit" : "Debit"}</td>
                    <td>{formatCurrency(transaction.amount)}</td>
                    <td>{isReversedTransaction(transaction) ? "Reversed" : transaction.status || "Completed"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}

        {receiptTx && (
          <div className="modal-backdrop" onClick={() => setReceiptTx(null)}>
            <div className="modal-card receipt-modal-card" onClick={(event) => event.stopPropagation()}>
              <div className="receipt-modal-header">
                <span className="receipt-bank-name">NexBank Digital Receipt</span>
                <button type="button" className="modal-close-btn" onClick={() => setReceiptTx(null)}>&times;</button>
              </div>
              <div className="receipt-modal-amount">
                <span className={isCreditTransaction(receiptTx) ? "text-success" : "text-danger"}>
                  {isCreditTransaction(receiptTx) ? "+" : "-"}{formatCurrency(receiptTx.amount)}
                </span>
                <span className="receipt-settled-tag">
                  {isReversedTransaction(receiptTx) ? "Reversed · Audit Record" : "Settled · Authoritative"}
                </span>
              </div>
              <div className="receipt-modal-body">
                <div className="receipt-row"><span className="r-label">Transaction Reference:</span><span className="r-value font-mono">{receiptTx.transactionId || receiptTx.id}</span></div>
                <div className="receipt-row"><span className="r-label">Description:</span><span className="r-value">{receiptTx.title || receiptTx.description}</span></div>
                <div className="receipt-row"><span className="r-label">Category:</span><span className="r-value">{receiptTx.category || "Uncategorized"}</span></div>
                <div className="receipt-row"><span className="r-label">Date &amp; Time:</span><span className="r-value">{new Date(receiptTx.date).toLocaleString("en-IN")}</span></div>
                <div className="receipt-row"><span className="r-label">Payment Rail:</span><span className="r-value">{receiptTx.paymentMethod || "Internal Ledger Direct"}</span></div>
              </div>
              <div className="receipt-modal-footer">
                <button type="button" className="modal-print-btn" onClick={() => window.print()}>Print Voucher</button>
                <button type="button" className="modal-done-btn" onClick={() => setReceiptTx(null)}>Close</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default StatementsPage;
