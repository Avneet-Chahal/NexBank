import React, { useEffect, useState, useCallback } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import {
  fetchAdminTransactions,
  reverseTransaction
} from "../../../services/adminService";
import ConfirmModal from "../components/ConfirmModal";
import styles from "../AdminPanel.module.css";

function formatINR(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(amount || 0));
}

function getTxStatusBadge(status) {
  if (status === "Completed") return styles.badgeGreen;
  if (status === "Pending") return styles.badgeAmber;
  if (status === "Reversed") return styles.badgeBlue;
  if (status === "Failed" || status === "Cancelled") return styles.badgeRed;
  return styles.badgeNeutral;
}

export function TransactionsSection() {
  const { refreshTick } = useOutletContext() || {};
  const [searchParams] = useSearchParams();

  const [transactions, setTransactions] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const [selectedTx, setSelectedTx] = useState(null);
  const [reverseTarget, setReverseTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = searchParams.get("search");
    if (q !== null) {
      setSearch(q);
      setPage(1);
    }
  }, [searchParams]);

  const loadTransactions = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchAdminTransactions({
        search: search.trim() || undefined,
        status: statusFilter,
        type: typeFilter,
        page,
        limit: 15
      });
      if (res?.success) {
        setTransactions(res.data || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load transactions.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, typeFilter, page]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions, refreshTick]);

  const handleReverseConfirm = async (reason) => {
    if (!reverseTarget) return;
    setSubmitting(true);
    setError("");
    setFeedback("");
    try {
      const res = await reverseTransaction(reverseTarget._id || reverseTarget.transactionId, reason);
      setFeedback(res?.message || "Ledger reversal executed successfully.");
      setReverseTarget(null);
      await loadTransactions();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to reverse transaction.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      {error && (
        <div className={styles.errorBanner}>
          <span>{error}</span>
          <button type="button" className={`${styles.btnSecondary} ${styles.btnSm}`} onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}
      {feedback && (
        <div className={styles.successBanner}>
          <span>{feedback}</span>
          <button type="button" className={`${styles.btnSecondary} ${styles.btnSm}`} onClick={() => setFeedback("")}>
            Dismiss
          </button>
        </div>
      )}

      <div className={styles.controlsBar}>
        <div className={styles.searchInputWrap}>
          <span className={styles.searchInputIcon}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="15" height="15">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </span>
          <input
            type="search"
            className={`${styles.input} ${styles.inputWithIcon}`}
            placeholder="Search TXN ID, title, category, account..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className={styles.filtersRight}>
          <select
            className={styles.select}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="Completed">Completed</option>
            <option value="Pending">Pending</option>
            <option value="Reversed">Reversed</option>
            <option value="Failed">Failed</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <select
            className={styles.select}
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Types</option>
            <option value="income">Income / Credit</option>
            <option value="expense">Expense / Debit</option>
          </select>

          <span className={styles.resultCount}>
            Showing {transactions.length} of {total}
          </span>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.tableWrap}>
          {loading && transactions.length === 0 ? (
            <div className={styles.loadingBox}>
              <div className={styles.spinner} />
              Loading transaction ledger...
            </div>
          ) : transactions.length === 0 ? (
            <div className={styles.emptyBox}>No transactions match your filters.</div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>TXN ID &amp; Description</th>
                  <th>Customer</th>
                  <th>Amount</th>
                  <th>Status &amp; Flags</th>
                  <th>Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx._id || tx.transactionId}>
                    <td>
                      <div className={styles.cellPrimary}>{tx.title || tx.category}</div>
                      <div className={`${styles.cellSecondary} ${styles.mono}`}>{tx.transactionId}</div>
                    </td>
                    <td>
                      <div>{tx.user?.name || "—"}</div>
                      <div className={styles.cellSecondary}>{tx.sourceAccount || tx.user?.accountNumber || ""}</div>
                    </td>
                    <td className={styles.cellPrimary}>
                      {tx.type === "income" || tx.type === "credit" ? "+" : "-"}
                      {formatINR(tx.amount)}
                    </td>
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem" }}>
                        <span className={`${styles.badge} ${getTxStatusBadge(tx.status)}`}>
                          {tx.status}
                        </span>
                        {tx.suspiciousFlags?.map((flag) => (
                          <span
                            key={flag.code}
                            className={`${styles.badge} ${
                              flag.severity === "warning"
                                ? styles.badgeAmber
                                : flag.severity === "danger"
                                ? styles.badgeRed
                                : styles.badgeNeutral
                            }`}
                          >
                            {flag.code}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className={styles.cellSecondary}>
                      {tx.date ? new Date(tx.date).toLocaleString("en-IN") : "—"}
                    </td>
                    <td>
                      <div className={styles.actionsCell}>
                        <button
                          type="button"
                          className={`${styles.btnSecondary} ${styles.btnSm}`}
                          onClick={() => setSelectedTx(tx)}
                        >
                          Inspect
                        </button>
                        {!tx.isReversed && tx.status === "Completed" && (
                          <button
                            type="button"
                            className={`${styles.btnDanger} ${styles.btnSm}`}
                            onClick={() => setReverseTarget(tx)}
                          >
                            Reverse
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className={styles.pagination}>
          <span>Page {page} of {totalPages}</span>
          <div className={styles.paginationBtns}>
            <button
              type="button"
              className={`${styles.btnSecondary} ${styles.btnSm}`}
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className={`${styles.btnSecondary} ${styles.btnSm}`}
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Transaction Detail Modal */}
      {selectedTx && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={styles.modalDialog}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Transaction Audit Record</h3>
              <button type="button" className={styles.iconBtn} onClick={() => setSelectedTx(null)}>
                ✕
              </button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.detailGrid}>
                <div>
                  <div className={styles.detailLabel}>Transaction ID</div>
                  <div className={`${styles.detailVal} ${styles.mono}`}>{selectedTx.transactionId}</div>
                </div>
                <div>
                  <div className={styles.detailLabel}>Status</div>
                  <div className={styles.detailVal}>{selectedTx.status}</div>
                </div>
                <div>
                  <div className={styles.detailLabel}>Amount</div>
                  <div className={styles.detailVal}>{formatINR(selectedTx.amount)}</div>
                </div>
                <div>
                  <div className={styles.detailLabel}>Type / Category</div>
                  <div className={styles.detailVal}>
                    {selectedTx.type} • {selectedTx.category}
                  </div>
                </div>
                <div>
                  <div className={styles.detailLabel}>Payment Method</div>
                  <div className={styles.detailVal}>{selectedTx.paymentMethod || "—"}</div>
                </div>
                <div>
                  <div className={styles.detailLabel}>Source</div>
                  <div className={styles.detailVal}>{selectedTx.sourceAccount || selectedTx.sourceType || "—"}</div>
                </div>
              </div>
              {selectedTx.description && (
                <div>
                  <div className={styles.detailLabel}>Description</div>
                  <div style={{ marginTop: "0.25rem", color: "#374151" }}>{selectedTx.description}</div>
                </div>
              )}
              {selectedTx.isReversed && (
                <div className={`${styles.alertItem} ${styles.alertItemWarn}`}>
                  <div>
                    <div className={styles.alertTitle}>Reversed via {selectedTx.reversalTransactionId}</div>
                    <div className={styles.alertDesc}>Reason: {selectedTx.reversalReason}</div>
                  </div>
                </div>
              )}
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.btnSecondary} onClick={() => setSelectedTx(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Traceable Reversal Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(reverseTarget)}
        title="Execute Traceable Ledger Reversal"
        message={`This will mark ${reverseTarget?.transactionId} (${formatINR(reverseTarget?.amount)}) as Reversed and create a compensating ledger adjustment entry. Direct deletion is prohibited.`}
        confirmLabel="Execute Reversal"
        variant="danger"
        requireReason
        reasonLabel="Mandatory Reversal Reason"
        reasonPlaceholder="Explain why this transaction is being reversed..."
        isSubmitting={submitting}
        onConfirm={handleReverseConfirm}
        onCancel={() => setReverseTarget(null)}
      />
    </div>
  );
}

export default TransactionsSection;
