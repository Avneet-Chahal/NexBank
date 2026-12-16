import TopNavbar from "../../components/common/TopNavbar";
import React, { useState, useEffect } from "react";
import DataSourceBadge from "../Dashboard/components/DataSourceBadge";
import {
  fetchFinancialReport,
  downloadCsvReport,
  downloadPdfReport
} from "../../services/reportService";
import { formatCurrency } from "../../services/dashboardService";
import { getSelectedCardId, SELECTED_CARD_CHANGED_EVENT } from "../../services/cardService";
import { getFinancialTransactionTypeLabel } from "../../../shared/financialTransactionRules.js";
import {
  filterReportLedgerTransactions,
  getReportLedgerCategory,
  getReportLedgerPaymentMethod,
  getReportLedgerType,
  paginateReportLedgerTransactions,
  REPORT_LEDGER_PAGE_SIZE
} from "./reportLedgerFilters.js";
import "./FinancialReports.css";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export function FinancialReportsPage({ user, onNavigate, onLogout }) {
  const [period, setPeriod] = useState("monthly"); // 'monthly' | 'annual'
  const [year, setYear] = useState(2026);
  const [month, setMonth] = useState(new Date().getMonth() + 1);

  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [toastMessage, setToastMessage] = useState("");
  const [ledgerDateFilter, setLedgerDateFilter] = useState("all");
  const [ledgerFromDate, setLedgerFromDate] = useState("");
  const [ledgerToDate, setLedgerToDate] = useState("");
  const [ledgerCategory, setLedgerCategory] = useState("all");
  const [ledgerType, setLedgerType] = useState("all");
  const [ledgerPaymentMethod, setLedgerPaymentMethod] = useState("all");
  const [ledgerPage, setLedgerPage] = useState(1);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 5000);
  };

  useEffect(() => {
    setLedgerPage(1);
    loadReport();
  }, [period, year, month, user]);

  useEffect(() => {
    const handleCardChange = () => loadReport();
    window.addEventListener(SELECTED_CARD_CHANGED_EVENT, handleCardChange);
    return () => window.removeEventListener(SELECTED_CARD_CHANGED_EVENT, handleCardChange);
  }, [period, year, month]);

  const loadReport = async () => {
    setIsLoading(true);
    try {
      const res = await fetchFinancialReport(period, year, month, getSelectedCardId());
      setReport(res);
    } catch (err) {
      console.error("Failed to load financial report:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadCsv = async () => {
    setIsExporting(true);
    try {
      await downloadCsvReport(period, year, month, getSelectedCardId());
      showToast("CSV report generated and downloaded successfully.");
    } catch (err) {
      alert("CSV export error: " + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  const handleDownloadPdf = async () => {
    setIsExporting(true);
    try {
      await downloadPdfReport(period, year, month, getSelectedCardId());
      showToast("Official PDF report compiled and downloaded.");
    } catch (err) {
      alert("PDF export error: " + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  const summary = report?.summary || { totalIncome: 0, totalExpense: 0, netSavings: 0, savingsRate: null, transactionCount: 0 };
  const categories = report?.categoryBreakdown || [];
  const budgets = report?.budgetPerformance || [];
  const transactions = report?.transactions || [];
  const ledgerCategories = [...new Set(transactions.map(getReportLedgerCategory))]
    .sort((left, right) => left.localeCompare(right));
  const ledgerPaymentMethods = [...new Set(transactions.map(getReportLedgerPaymentMethod))]
    .sort((left, right) => left.localeCompare(right));
  const filteredTransactions = filterReportLedgerTransactions(transactions, {
    dateFilter: ledgerDateFilter,
    fromDate: ledgerFromDate,
    toDate: ledgerToDate,
    category: ledgerCategory,
    transactionType: ledgerType,
    paymentMethod: ledgerPaymentMethod
  });
  const {
    pageCount: ledgerPageCount,
    currentPage: currentLedgerPage,
    records: pageTransactions
  } = paginateReportLedgerTransactions(filteredTransactions, ledgerPage);
  const firstLedgerRecord = filteredTransactions.length
    ? (currentLedgerPage - 1) * REPORT_LEDGER_PAGE_SIZE + 1
    : 0;
  const lastLedgerRecord = Math.min(currentLedgerPage * REPORT_LEDGER_PAGE_SIZE, filteredTransactions.length);
  const customDateError = ledgerDateFilter === "custom"
    ? !ledgerFromDate || !ledgerToDate
      ? "Select both dates to apply the custom range."
      : ledgerFromDate > ledgerToDate
        ? "From date must be on or before the To date."
        : ""
    : "";
  const hasLedgerFilters = ledgerDateFilter !== "all" ||
    ledgerCategory !== "all" ||
    ledgerType !== "all" ||
    ledgerPaymentMethod !== "all" ||
    Boolean(ledgerFromDate || ledgerToDate);

  const clearLedgerFilters = () => {
    setLedgerDateFilter("all");
    setLedgerFromDate("");
    setLedgerToDate("");
    setLedgerCategory("all");
    setLedgerType("all");
    setLedgerPaymentMethod("all");
    setLedgerPage(1);
  };

  return (
    <div className="reports-layout">
      <TopNavbar user={user} activePage="reports" onNavigate={onNavigate} onLogout={onLogout} />
      <main className="reports-main">
        {toastMessage && <div className="reports-toast-banner">{toastMessage}</div>}

        {/* Header */}
        <div className="reports-header">
          <div>
            <div className="reports-breadcrumbs">
              <span onClick={() => onNavigate("dashboard")}>Dashboard</span> &rsaquo;{" "}
              <span className="current">Official Financial Reports</span>
            </div>
            <h1 className="reports-header__title">Financial Statements &amp; Audit Reports</h1>
            <p className="reports-header__subtitle">
              Comprehensive, double-entry statement summaries with automated PDF exports and downloadable CSV audit archives.
            </p>
          </div>

          <div className="reports-header__actions">
            <DataSourceBadge source="MongoDB Atlas Ledger" />
            <button
              type="button"
              className="reports-export-csv-btn"
              onClick={handleDownloadCsv}
              disabled={isExporting}
              id="export-csv-btn"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              <span>Export CSV</span>
            </button>

            <button
              type="button"
              className="reports-export-pdf-btn"
              onClick={handleDownloadPdf}
              disabled={isExporting}
              id="export-pdf-btn"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
              <span>{isExporting ? "Compiling..." : "Download PDF"}</span>
            </button>
          </div>
        </div>

        {/* Period Selector Card */}
        <div className="reports-filter-bar">
          <div className="filter-group">
            <label>Report Frequency</label>
            <div className="period-toggle-buttons">
              <button
                type="button"
                className={`period-btn ${period === "monthly" ? "period-btn--active" : ""}`}
                onClick={() => setPeriod("monthly")}
              >
                Monthly Report
              </button>
              <button
                type="button"
                className={`period-btn ${period === "annual" ? "period-btn--active" : ""}`}
                onClick={() => setPeriod("annual")}
              >
                Annual Statement
              </button>
            </div>
          </div>

          {period === "monthly" && (
            <div className="filter-group">
              <label>Select Month</label>
              <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                {MONTH_NAMES.map((mName, idx) => (
                  <option key={idx + 1} value={idx + 1}>
                    {mName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="filter-group">
            <label>Calendar Year</label>
            <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
              <option value="2026">2026 (Current Academic Period)</option>
              <option value="2025">2025</option>
              <option value="2024">2024</option>
            </select>
          </div>
        </div>

        {/* Academic Ledger Certification Notice */}
        <div className="reports-academic-notice">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
            <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>
            <strong>Authoritative Ledger Statement:</strong> Reconciled directly against authenticated MongoDB transaction collections. Zero mathematical drift or phantom balances.
          </span>
        </div>

        {isLoading ? (
          <div className="dashboard-loading">
            <div className="dashboard-loading__spinner" />
            <h2>Compiling report statements and reconciliation balance...</h2>
          </div>
        ) : (
          <div className="reports-content-container">
            {/* Report Header Title Strip */}
            <div className="statement-header-strip">
              <div>
                <span className="statement-supertitle">Certified NexBank Statement</span>
                <h2 className="statement-title">{report?.label || "Financial Statement"}</h2>
              </div>
              <div className="statement-meta-right">
                <span>Account Holder: <strong>{user?.name || "Demo Customer"}</strong></span>
                <span>Account Number: <strong>NB8577145</strong></span>
              </div>
            </div>

            {/* Executive Summary Metrics Box */}
            <section className="reports-executive-summary">
              <div className="exec-stat-box">
                <span className="exec-stat-label">Total Period Inflow</span>
                <div className="exec-stat-val exec-stat-val--income">{formatCurrency(summary.totalIncome)}</div>
                <span className="exec-stat-sub">{summary.incomeCount || 0} credited transactions</span>
              </div>

              <div className="exec-stat-box">
                <span className="exec-stat-label">Consumer Expenses</span>
                <div className="exec-stat-val exec-stat-val--expense">{formatCurrency(summary.totalExpense)}</div>
                <span className="exec-stat-sub">{summary.expenseCount || 0} consumer expense transactions</span>
              </div>

              <div className="exec-stat-box">
                <span className="exec-stat-label">Net Operating Surplus</span>
                <div className={`exec-stat-val ${summary.netSavings >= 0 ? "exec-stat-val--savings" : "exec-stat-val--expense"}`}>
                  {formatCurrency(summary.netSavings)}
                </div>
                <span className="exec-stat-sub">Retained ledger margin</span>
              </div>

              <div className="exec-stat-box">
                <span className="exec-stat-label">Period Savings Rate</span>
                <div className="exec-stat-val exec-stat-val--rate">
                  {summary.savingsRate === null ? "N/A" : `${summary.savingsRate}%`}
                </div>
                <span className="exec-stat-sub">Share of gross income preserved</span>
              </div>
            </section>

            {/* Category Performance Breakdown */}
            <div className="reports-section-card">
              <div className="card-header-bar">
                <h3 className="section-card-title">Category-Wise Performance Allocation</h3>
                <span className="section-card-count">{categories.length} Categories</span>
              </div>

              {categories.length === 0 ? (
                <p className="reports-empty-text">No category expenditures found for this period.</p>
              ) : (
                <div className="reports-table-wrapper">
                  <table className="reports-data-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Total Expenditure</th>
                        <th>Percentage Share</th>
                        <th>Transaction Count</th>
                        <th>Average per Transaction</th>
                      </tr>
                    </thead>
                    <tbody>
                      {categories.map((cat) => (
                        <tr key={cat.category}>
                          <td><strong>{cat.category}</strong></td>
                          <td className="amount-col">{formatCurrency(cat.total)}</td>
                          <td>
                            <div className="table-share-meter">
                              <div className="share-fill" style={{ width: `${Math.min(100, cat.percentage)}%` }} />
                              <span>{cat.percentage}%</span>
                            </div>
                          </td>
                          <td>{cat.count}</td>
                          <td>{formatCurrency(cat.count > 0 ? cat.total / cat.count : 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Budget vs Actual Performance Table */}
            {budgets.length > 0 && (
              <div className="reports-section-card">
                <div className="card-header-bar">
                  <h3 className="section-card-title">Budget vs. Actual Variance</h3>
                  <span className="section-card-count">{budgets.length} Monitored</span>
                </div>

                <div className="reports-table-wrapper">
                  <table className="reports-data-table">
                    <thead>
                      <tr>
                        <th>Category</th>
                        <th>Budget Cap</th>
                        <th>Actual Spend</th>
                        <th>Utilization (%)</th>
                        <th>Performance Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {budgets.map((b) => (
                        <tr key={b.category}>
                          <td><strong>{b.category}</strong></td>
                          <td>{formatCurrency(b.budgeted)}</td>
                          <td className="amount-col">{formatCurrency(b.actualSpent)}</td>
                          <td>{b.utilizationPercentage}%</td>
                          <td>
                            <span className={`budget-perf-pill ${b.actualSpent > b.budgeted ? "perf--over" : "perf--within"}`}>
                              {b.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Detailed Transaction Ledger Table */}
            <div className="reports-section-card">
              <div className="card-header-bar">
                <h3 className="section-card-title">Authoritative Period Transaction Ledger</h3>
                <span className="section-card-count">
                  Showing {filteredTransactions.length} of {transactions.length} Records
                </span>
              </div>

              <div className="ledger-filter-panel">
                <div className="ledger-date-presets" role="group" aria-label="Filter ledger by date">
                  {[
                    { id: "all", label: "All Records" },
                    { id: "thisMonth", label: "This Month" },
                    { id: "last30Days", label: "Last 30 Days" },
                    { id: "last90Days", label: "Last 90 Days" },
                    { id: "custom", label: "Custom Date Range" }
                  ].map((filter) => (
                    <button
                      key={filter.id}
                      type="button"
                      className={`ledger-date-btn ${ledgerDateFilter === filter.id ? "ledger-date-btn--active" : ""}`}
                      aria-pressed={ledgerDateFilter === filter.id}
                      onClick={() => {
                        setLedgerDateFilter(filter.id);
                        if (filter.id !== "custom") {
                          setLedgerFromDate("");
                          setLedgerToDate("");
                        }
                        setLedgerPage(1);
                      }}
                    >
                      {filter.label}
                    </button>
                  ))}
                </div>

                {ledgerDateFilter === "custom" && (
                  <div className="ledger-custom-date-fields">
                    <label className="ledger-filter-field">
                      <span>From Date</span>
                      <input
                        type="date"
                        value={ledgerFromDate}
                        max={ledgerToDate || undefined}
                        onChange={(event) => {
                          setLedgerFromDate(event.target.value);
                          setLedgerPage(1);
                        }}
                      />
                    </label>
                    <label className="ledger-filter-field">
                      <span>To Date</span>
                      <input
                        type="date"
                        value={ledgerToDate}
                        min={ledgerFromDate || undefined}
                        onChange={(event) => {
                          setLedgerToDate(event.target.value);
                          setLedgerPage(1);
                        }}
                      />
                    </label>
                  </div>
                )}

                <div className="ledger-select-filters">
                  <label className="ledger-filter-field">
                    <span>Category</span>
                    <select
                      value={ledgerCategory}
                      onChange={(event) => {
                        setLedgerCategory(event.target.value);
                        setLedgerPage(1);
                      }}
                    >
                      <option value="all">All Categories</option>
                      {ledgerCategories.map((category) => (
                        <option key={category} value={category}>{category}</option>
                      ))}
                    </select>
                  </label>

                  <label className="ledger-filter-field">
                    <span>Transaction Type</span>
                    <select
                      value={ledgerType}
                      onChange={(event) => {
                        setLedgerType(event.target.value);
                        setLedgerPage(1);
                      }}
                    >
                      <option value="all">All Types</option>
                      <option value="income">Income/Credit</option>
                      <option value="expense">Expense/Debit</option>
                      <option value="transfer">Transfers</option>
                      <option value="savings">Savings Goal Allocations</option>
                    </select>
                  </label>

                  <label className="ledger-filter-field">
                    <span>Payment Method</span>
                    <select
                      value={ledgerPaymentMethod}
                      onChange={(event) => {
                        setLedgerPaymentMethod(event.target.value);
                        setLedgerPage(1);
                      }}
                    >
                      <option value="all">All Payment Methods</option>
                      {ledgerPaymentMethods.map((method) => (
                        <option key={method} value={method}>{method}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="ledger-filter-footer">
                  <p className="ledger-filter-note">
                    Filters apply to ledger rows. Report totals and exports remain based on the selected report period.
                  </p>
                  <button
                    type="button"
                    className="ledger-clear-filters-btn"
                    disabled={!hasLedgerFilters}
                    onClick={clearLedgerFilters}
                  >
                    Clear Filters
                  </button>
                </div>
                {customDateError && (
                  <p className="ledger-filter-error" role="status">{customDateError}</p>
                )}
              </div>

              {filteredTransactions.length === 0 ? (
                <p className="reports-empty-text">
                  {customDateError
                    ? "Complete a valid custom date range to view ledger records."
                    : transactions.length === 0
                      ? "No transactions found matching the selected report period."
                      : "No ledger records match the selected filters."}
                </p>
              ) : (
                <>
                  <div className="reports-table-wrapper">
                    <table className="reports-data-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Transaction ID</th>
                          <th>Description</th>
                          <th>Category</th>
                          <th>Type</th>
                          <th>Payment Method</th>
                          <th style={{ textAlign: "right" }}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageTransactions.map((tx) => {
                          const ledgerType = getReportLedgerType(tx);
                          const isIncome = ["income", "credit"].includes((tx.type || "").toLowerCase());
                          return (
                            <tr key={tx._id || tx.id}>
                              <td>{new Date(tx.date || tx.createdAt).toLocaleDateString()}</td>
                              <td className="font-mono text-muted">{tx.transactionId || tx._id}</td>
                              <td><strong>{tx.title}</strong></td>
                              <td>{getReportLedgerCategory(tx)}</td>
                              <td>
                                <span className={`type-tag type-tag--${ledgerType}`}>
                                  {getFinancialTransactionTypeLabel(tx)}
                                </span>
                              </td>
                              <td>{getReportLedgerPaymentMethod(tx)}</td>
                              <td style={{ textAlign: "right" }} className={isIncome ? "amount-col-pos" : "amount-col-neg"}>
                                {isIncome ? "+" : "-"}{formatCurrency(tx.amount)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="ledger-pagination">
                    <span>
                      Showing {firstLedgerRecord}–{lastLedgerRecord} of {filteredTransactions.length} records
                    </span>
                    <div className="ledger-pagination-controls">
                      <button
                        type="button"
                        className="ledger-page-btn"
                        disabled={currentLedgerPage <= 1}
                        onClick={() => setLedgerPage((page) => Math.max(1, page - 1))}
                      >
                        Previous
                      </button>
                      <span className="ledger-page-indicator">
                        Page {currentLedgerPage} of {ledgerPageCount}
                      </span>
                      <button
                        type="button"
                        className="ledger-page-btn"
                        disabled={currentLedgerPage >= ledgerPageCount}
                        onClick={() => setLedgerPage((page) => Math.min(ledgerPageCount, page + 1))}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default FinancialReportsPage;
