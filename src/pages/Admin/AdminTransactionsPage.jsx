import React, { useState, useEffect } from "react";
import { fetchAdminTransactions, fetchAdminTransactionDetails, reverseTransaction } from "../../services/adminService";
import "./Admin.css";

export function AdminTransactionsPage() {
  const [transactions, setTransactions] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sourceTypeFilter, setSourceTypeFilter] = useState("all");

  // Transaction Details Modal
  const [selectedTx, setSelectedTx] = useState(null);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Reversal Modal
  const [reversalTarget, setReversalTarget] = useState(null);
  const [reversalReason, setReversalReason] = useState("");
  const [reversalSubmitting, setReversalSubmitting] = useState(false);
  const [reversalError, setReversalError] = useState(null);

  const loadTransactions = async (targetPage = page) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchAdminTransactions({
        page: targetPage,
        limit: 15,
        search,
        status: statusFilter,
        type: typeFilter,
        sourceType: sourceTypeFilter
      });
      if (res.success) {
        setTransactions(res.data || []);
        setTotal(res.total || 0);
        setPage(res.page || 1);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load transactions.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions(1);
  }, [search, statusFilter, typeFilter, sourceTypeFilter]);

  const handleOpenDetails = async (tx) => {
    setSelectedTx(null);
    setDetailsLoading(true);
    try {
      const res = await fetchAdminTransactionDetails(tx._id || tx.transactionId);
      if (res.success && res.data) {
        setSelectedTx(res.data);
      }
    } catch (err) {
      alert("Failed to load transaction details: " + (err.message || "Network error"));
    } finally {
      setDetailsLoading(false);
    }
  };

  const handleOpenReversal = (tx) => {
    setReversalTarget(tx);
    setReversalReason("");
    setReversalError(null);
  };

  const handleExecuteReversal = async () => {
    if (!reversalTarget) return;

    if (!reversalReason.trim()) {
      setReversalError("Please provide an administrative reason for the reversal.");
      return;
    }

    setReversalSubmitting(true);
    setReversalError(null);
    try {
      await reverseTransaction(reversalTarget._id || reversalTarget.transactionId, reversalReason.trim());
      setReversalTarget(null);
      loadTransactions(page);
    } catch (err) {
      setReversalError(err.response?.data?.error?.message || err.message || "Reversal failed.");
    } finally {
      setReversalSubmitting(false);
    }
  };

  return (
    <div className="admin-page">
      {/* Header */}
      <div className="admin-page-header">
        <div className="admin-page-header__left">
          <h1 className="admin-page-title">
            <span>Core Ledger &amp; Transaction Monitoring</span>
            <span className="admin-badge admin-badge--neutral">{total} Records</span>
          </h1>
          <p className="admin-page-subtitle">
            Immutable double-entry ledger stream, traceable reversals, and automated pattern alerts.
          </p>
        </div>
      </div>

      {error && (
        <div style={{ background: "rgba(239, 68, 68, 0.15)", border: "1px solid rgba(239, 68, 68, 0.3)", padding: "1rem", borderRadius: "8px", marginBottom: "1.25rem", color: "#f87171" }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Controls Bar */}
      <div className="admin-controls-bar">
        <div className="admin-search-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16" color="#64748b">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Search by Tx ID, description, category, or account..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="admin-filters-group">
          <select
            className="admin-select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All Statuses</option>
            <option value="Completed">Completed</option>
            <option value="Reversed">Reversed</option>
            <option value="Failed">Failed / Cancelled</option>
          </select>

          <select
            className="admin-select"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="all">All Types</option>
            <option value="expense">Debit / Expense</option>
            <option value="income">Credit / Income</option>
          </select>

          <select
            className="admin-select"
            value={sourceTypeFilter}
            onChange={(e) => setSourceTypeFilter(e.target.value)}
          >
            <option value="all">All Sources</option>
            <option value="native">Simulated Banking</option>
            <option value="statement_import">Imported CSV</option>
          </select>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="admin-table-card">
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Transaction ID</th>
                <th>Date &amp; Source</th>
                <th>Customer / Account</th>
                <th>Category &amp; Description</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Status &amp; Flags</th>
                <th style={{ textAlign: "right" }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: "center", padding: "3rem" }}>
                    <div className="admin-spinner" style={{ margin: "0 auto 0.75rem auto" }} />
                    <span style={{ color: "#94a3b8" }}>Querying ledger records...</span>
                  </td>
                </tr>
              ) : transactions.length === 0 ? (
                <tr>
                  <td colSpan="8">
                    <div className="admin-empty-state">
                      <div className="admin-empty-state__icon">💳</div>
                      <p>No transactions found matching your criteria.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => {
                  const isCredit = tx.type === "income" || tx.type === "credit";
                  const isRev = tx.isReversed || tx.status === "Reversed";
                  const isImport = tx.sourceType === "statement_import";

                  return (
                    <tr key={tx._id || tx.transactionId}>
                      <td>
                        <div style={{ fontFamily: "monospace", fontWeight: 700, color: isRev ? "#a5b4fc" : "#f8fafc", fontSize: "0.85rem" }}>
                          {tx.transactionId || tx.id}
                        </div>
                        {tx.originalTransactionId && (
                          <div style={{ fontSize: "0.7rem", color: "#818cf8" }}>
                            Reversal of: {tx.originalTransactionId}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ color: "#cbd5e1" }}>
                          {new Date(tx.date).toLocaleDateString()}
                        </div>
                        <span className={`admin-badge ${isImport ? "admin-badge--neutral" : "admin-badge--info"}`} style={{ fontSize: "0.65rem", marginTop: "0.2rem" }}>
                          {isImport ? "Imported File" : "Native Simulation"}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: "#f8fafc" }}>{tx.user?.name || "Customer"}</div>
                        <div style={{ fontSize: "0.75rem", color: "#64748b", fontFamily: "monospace" }}>
                          •••• {tx.sourceAccount ? tx.sourceAccount.slice(-4) : (tx.user?.accountNumber?.slice(-4) || "7145")}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500, color: "#e2e8f0" }}>{tx.title}</div>
                        <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>{tx.category || "General"}</div>
                      </td>
                      <td>
                        <span className={`admin-badge ${isCredit ? "admin-badge--success" : "admin-badge--danger"}`}>
                          {isCredit ? "+ Credit" : "- Debit"}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, fontSize: "0.95rem", color: isCredit ? "#34d399" : "#f87171" }}>
                          {isCredit ? "+" : "-"}₹{Number(tx.amount || 0).toLocaleString("en-IN")}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem", alignItems: "flex-start" }}>
                          <span
                            className={`admin-badge ${
                              tx.status === "Completed"
                                ? "admin-badge--completed"
                                : tx.status === "Reversed"
                                ? "admin-badge--reversed"
                                : "admin-badge--danger"
                            }`}
                          >
                            {tx.status}
                          </span>

                          {/* Suspicious pattern flag pills */}
                          {tx.suspiciousFlags && tx.suspiciousFlags.map((fl) => (
                            <span
                              key={fl.code}
                              style={{
                                fontSize: "0.68rem",
                                fontWeight: 700,
                                padding: "0.1rem 0.35rem",
                                borderRadius: "4px",
                                background: fl.severity === "warning" ? "rgba(245, 158, 11, 0.2)" : "rgba(255, 255, 255, 0.08)",
                                color: fl.severity === "warning" ? "#fbbf24" : "#94a3b8"
                              }}
                            >
                              {fl.label}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: "0.45rem" }}>
                          <button
                            type="button"
                            className="admin-btn admin-btn--secondary"
                            onClick={() => handleOpenDetails(tx)}
                            title="Inspect transaction"
                          >
                            Inspect
                          </button>

                          {/* Traceable Reversal Action (only if completed and not already reversed) */}
                          {!isRev && tx.status === "Completed" && (
                            <button
                              type="button"
                              className="admin-btn admin-btn--danger"
                              onClick={() => handleOpenReversal(tx)}
                              title="Execute compensatory reversal"
                            >
                              Reverse
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="admin-pagination">
          <span>Showing page {page} of {totalPages} ({total} records)</span>
          <div className="admin-pagination__buttons">
            <button
              type="button"
              className="admin-btn admin-btn--secondary"
              disabled={page <= 1}
              onClick={() => loadTransactions(page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="admin-btn admin-btn--secondary"
              disabled={page >= totalPages}
              onClick={() => loadTransactions(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Transaction Details Modal */}
      {(selectedTx || detailsLoading) && (
        <div className="admin-modal-overlay" onClick={() => setSelectedTx(null)}>
          <div className="admin-modal admin-modal--wide" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h2 className="admin-modal__title">Ledger Record Verification</h2>
              <button
                type="button"
                className="admin-modal__close-btn"
                onClick={() => setSelectedTx(null)}
              >
                ✕
              </button>
            </div>

            <div className="admin-modal__body">
              {detailsLoading ? (
                <div style={{ textAlign: "center", padding: "2rem" }}>
                  <div className="admin-spinner" style={{ margin: "0 auto 1rem auto" }} />
                  <p>Loading ledger details...</p>
                </div>
              ) : selectedTx ? (
                <>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "rgba(255, 255, 255, 0.03)", padding: "1rem", borderRadius: "8px" }}>
                    <div>
                      <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>Transaction Reference</div>
                      <div style={{ fontFamily: "monospace", fontSize: "1.1rem", fontWeight: 700, color: "#f8fafc" }}>
                        {selectedTx.transactionId}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: "1.4rem", fontWeight: 700, color: selectedTx.type === "income" ? "#34d399" : "#f87171" }}>
                        ₹{Number(selectedTx.amount).toLocaleString("en-IN")}
                      </div>
                      <span className="admin-badge admin-badge--completed">{selectedTx.status}</span>
                    </div>
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: "1rem" }}>
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#64748b" }}>CUSTOMER / ACC HOLDER</div>
                      <div style={{ fontWeight: 600, color: "#e2e8f0" }}>{selectedTx.user?.name || "Demo Customer"}</div>
                      <div style={{ fontSize: "0.8rem", color: "#94a3b8" }}>{selectedTx.user?.email}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#64748b" }}>ACCOUNT</div>
                      <div style={{ fontFamily: "monospace", color: "#cbd5e1" }}>
                        {selectedTx.sourceAccount || "•••• 7145"}
                      </div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#64748b" }}>PAYMENT METHOD</div>
                      <div style={{ color: "#cbd5e1" }}>{selectedTx.paymentMethod || "Internal Ledger"}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: "0.75rem", color: "#64748b" }}>DATE &amp; TIME</div>
                      <div style={{ color: "#cbd5e1" }}>{new Date(selectedTx.date).toLocaleString()}</div>
                    </div>
                  </div>

                  {selectedTx.description && (
                    <div style={{ background: "rgba(15, 23, 42, 0.5)", padding: "0.75rem", borderRadius: "6px" }}>
                      <div style={{ fontSize: "0.75rem", color: "#64748b" }}>DESCRIPTION / MEMO</div>
                      <div style={{ color: "#e2e8f0", fontSize: "0.85rem" }}>{selectedTx.description}</div>
                    </div>
                  )}

                  {selectedTx.isReversed && (
                    <div style={{ background: "rgba(99, 102, 241, 0.1)", border: "1px solid rgba(99, 102, 241, 0.3)", padding: "0.85rem", borderRadius: "8px" }}>
                      <div style={{ fontWeight: 600, color: "#a5b4fc", fontSize: "0.85rem" }}>
                        Traceable Reversal Information
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "#cbd5e1", marginTop: "0.25rem" }}>
                        Reversed on: {new Date(selectedTx.reversedAt).toLocaleString()}
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "#cbd5e1" }}>
                        Reversal Reference: <code>{selectedTx.reversalTransactionId}</code>
                      </div>
                      <div style={{ fontSize: "0.8rem", color: "#94a3b8", marginTop: "0.25rem" }}>
                        Reason: "{selectedTx.reversalReason}"
                      </div>
                    </div>
                  )}
                </>
              ) : null}
            </div>

            <div className="admin-modal__footer">
              <button
                type="button"
                className="admin-btn admin-btn--secondary"
                onClick={() => setSelectedTx(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reversal Confirmation Modal */}
      {reversalTarget && (
        <div className="admin-modal-overlay" onClick={() => setReversalTarget(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h2 className="admin-modal__title">Execute Traceable Reversal</h2>
              <button
                type="button"
                className="admin-modal__close-btn"
                onClick={() => setReversalTarget(null)}
              >
                ✕
              </button>
            </div>

            <div className="admin-modal__body">
              {reversalError && (
                <div style={{ background: "rgba(239, 68, 68, 0.15)", border: "1px solid rgba(239, 68, 68, 0.3)", padding: "0.75rem", borderRadius: "8px", color: "#f87171", fontSize: "0.85rem" }}>
                  {reversalError}
                </div>
              )}

              <p style={{ margin: 0, fontSize: "0.88rem", color: "#cbd5e1" }}>
                Target Transaction: <strong>{reversalTarget.transactionId}</strong> (₹{reversalTarget.amount})
              </p>

              <div style={{ background: "rgba(99, 102, 241, 0.1)", border: "1px solid rgba(99, 102, 241, 0.3)", padding: "0.85rem", borderRadius: "8px", fontSize: "0.82rem", color: "#a5b4fc" }}>
                ℹ️ <strong>Ledger Immutability Notice:</strong> Core banking audit standards prohibit silent deletion or modification of financial entries. Reversing this transaction will mark the original record as <code>Reversed</code> and generate an immutable compensatory entry (e.g., <code>REV-...</code>) in the ledger.
              </div>

              <div className="admin-form-group">
                <label className="admin-form-label">Administrative Reason (Required)</label>
                <textarea
                  className="admin-textarea"
                  placeholder="Specify reason for reversal (e.g. duplicate charge, dispute settlement, clerical adjustment)..."
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                />
              </div>
            </div>

            <div className="admin-modal__footer">
              <button
                type="button"
                className="admin-btn admin-btn--secondary"
                onClick={() => setReversalTarget(null)}
                disabled={reversalSubmitting}
              >
                Cancel
              </button>

              <button
                type="button"
                className="admin-btn admin-btn--danger"
                onClick={handleExecuteReversal}
                disabled={reversalSubmitting}
              >
                {reversalSubmitting ? "Reversing..." : "Execute Traceable Reversal"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminTransactionsPage;
