import React, { useEffect, useState, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { fetchAdminTickets, updateAdminTicket } from "../../../services/adminService";
import styles from "../AdminPanel.module.css";

function ticketStatusBadge(status) {
  if (status === "Resolved" || status === "Closed") return styles.badgeGreen;
  if (status === "In Review" || status === "In Progress") return styles.badgeAmber;
  if (status === "Open") return styles.badgeRed;
  return styles.badgeNeutral;
}

function priorityBadge(priority) {
  if (priority === "Urgent" || priority === "High") return styles.badgeRed;
  if (priority === "Medium") return styles.badgeAmber;
  return styles.badgeNeutral;
}

export function SupportSection() {
  const { refreshTick } = useOutletContext() || {};
  const [tickets, setTickets] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const [activeTicket, setActiveTicket] = useState(null);
  const [nextStatus, setNextStatus] = useState("In Review");
  const [adminResponse, setAdminResponse] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchAdminTickets({
        search: search.trim() || undefined,
        status: statusFilter,
        priority: priorityFilter,
        page,
        limit: 15
      });
      if (res?.success) {
        setTickets(res.data || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load support tickets.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, priorityFilter, page]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets, refreshTick]);

  const openTicketModal = (ticket) => {
    setActiveTicket(ticket);
    setNextStatus(ticket.status || "In Review");
    setAdminResponse(ticket.adminResponse || "");
  };

  const handleUpdateTicket = async (e) => {
    e.preventDefault();
    if (!activeTicket) return;
    setSubmitting(true);
    setError("");
    setFeedback("");
    try {
      const res = await updateAdminTicket(activeTicket._id || activeTicket.ticketId, {
        status: nextStatus,
        adminResponse: adminResponse.trim()
      });
      setFeedback(res?.message || "Support ticket updated.");
      setActiveTicket(null);
      await loadTickets();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to update support ticket.");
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
            placeholder="Search ticket ID, subject, description..."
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
            <option value="Open">Open</option>
            <option value="In Review">In Review</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>

          <select
            className={styles.select}
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <span className={styles.resultCount}>
            Showing {tickets.length} of {total}
          </span>
        </div>
      </div>

      <div className={styles.card}>
        <div className={styles.tableWrap}>
          {loading && tickets.length === 0 ? (
            <div className={styles.loadingBox}>
              <div className={styles.spinner} />
              Loading support desk queue...
            </div>
          ) : tickets.length === 0 ? (
            <div className={styles.emptyBox}>No support tickets found.</div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Ticket</th>
                  <th>Customer</th>
                  <th>Category</th>
                  <th>Priority</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {tickets.map((t) => (
                  <tr key={t._id || t.ticketId}>
                    <td>
                      <div className={styles.cellPrimary}>{t.subject}</div>
                      <div className={`${styles.cellSecondary} ${styles.mono}`}>{t.ticketId}</div>
                    </td>
                    <td>
                      <div>{t.user?.name || "Customer"}</div>
                      <div className={styles.cellSecondary}>{t.user?.email || ""}</div>
                    </td>
                    <td>{t.category || "General"}</td>
                    <td>
                      <span className={`${styles.badge} ${priorityBadge(t.priority)}`}>
                        {t.priority || "Medium"}
                      </span>
                    </td>
                    <td>
                      <span className={`${styles.badge} ${ticketStatusBadge(t.status)}`}>
                        {t.status}
                      </span>
                    </td>
                    <td className={styles.cellSecondary}>
                      {t.createdAt ? new Date(t.createdAt).toLocaleDateString("en-IN") : "—"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`${styles.btnPrimary} ${styles.btnSm}`}
                        onClick={() => openTicketModal(t)}
                      >
                        Manage
                      </button>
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

      {/* Manage Ticket Modal */}
      {activeTicket && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={styles.modalDialog}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>Ticket {activeTicket.ticketId}</h3>
              <button type="button" className={styles.iconBtn} onClick={() => setActiveTicket(null)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleUpdateTicket}>
              <div className={styles.modalBody}>
                <div className={styles.detailGrid}>
                  <div>
                    <div className={styles.detailLabel}>Customer</div>
                    <div className={styles.detailVal}>{activeTicket.user?.name || "—"}</div>
                  </div>
                  <div>
                    <div className={styles.detailLabel}>Category / Priority</div>
                    <div className={styles.detailVal}>
                      {activeTicket.category} • {activeTicket.priority}
                    </div>
                  </div>
                </div>

                <div>
                  <div className={styles.detailLabel}>Customer Description</div>
                  <p style={{ margin: "0.35rem 0 0", lineHeight: 1.5 }}>{activeTicket.description}</p>
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Update Status</label>
                  <select
                    className={styles.select}
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                  >
                    <option value="Open">Open</option>
                    <option value="In Review">In Review</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>

                <div className={styles.formGroup}>
                  <label className={styles.formLabel}>Admin Response (notifies customer)</label>
                  <textarea
                    className={styles.textarea}
                    value={adminResponse}
                    onChange={(e) => setAdminResponse(e.target.value)}
                    placeholder="Write official support response..."
                  />
                </div>
              </div>
              <div className={styles.modalFooter}>
                <button type="button" className={styles.btnSecondary} onClick={() => setActiveTicket(null)}>
                  Cancel
                </button>
                <button type="submit" className={styles.btnPrimary} disabled={submitting}>
                  {submitting ? "Saving..." : "Save Update"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default SupportSection;
