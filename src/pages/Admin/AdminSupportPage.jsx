import React, { useState, useEffect } from "react";
import { fetchAdminTickets, updateAdminTicket } from "../../services/adminService";
import { useAuth } from "../../context/AuthContext";
import "./Admin.css";

export function AdminSupportPage() {
  const { currentUser } = useAuth();
  const [tickets, setTickets] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");

  // Managing Ticket Modal
  const [activeTicket, setActiveTicket] = useState(null);
  const [adminResponseText, setAdminResponseText] = useState("");
  const [ticketStatus, setTicketStatus] = useState("In Progress");
  const [assignedAdminName, setAssignedAdminName] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const loadTickets = async (targetPage = page) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchAdminTickets({
        page: targetPage,
        limit: 15,
        search,
        status: statusFilter,
        priority: priorityFilter
      });
      if (res.success) {
        setTickets(res.data || []);
        setTotal(res.total || 0);
        setPage(res.page || 1);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load support tickets.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTickets(1);
  }, [search, statusFilter, priorityFilter]);

  const handleOpenTicketModal = (ticket) => {
    setActiveTicket(ticket);
    setAdminResponseText(ticket.adminResponse || "");
    setTicketStatus(ticket.status || "In Review");
    setAssignedAdminName(ticket.assignedAdminName || currentUser?.name || "Support Officer");
  };

  const handleSaveTicketUpdate = async () => {
    if (!activeTicket) return;
    setIsSubmitting(true);
    try {
      await updateAdminTicket(activeTicket._id || activeTicket.ticketId, {
        status: ticketStatus,
        adminResponse: adminResponseText,
        assignedAdminName: assignedAdminName
      });
      setActiveTicket(null);
      loadTickets(page);
    } catch (err) {
      alert("Failed to update ticket: " + (err.response?.data?.error?.message || err.message));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="admin-page">
      {/* Header */}
      <div className="admin-page-header">
        <div className="admin-page-header__left">
          <h1 className="admin-page-title">
            <span>Customer Support Desk</span>
            <span className="admin-badge admin-badge--neutral">{total} Tickets</span>
          </h1>
          <p className="admin-page-subtitle">
            Manage inquiries, assign support agents, respond to customers, and resolve banking disputes.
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
            placeholder="Search by ticket ID, subject, or description..."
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
            <option value="all">All Ticket Statuses</option>
            <option value="Open">Open</option>
            <option value="In Review">In Review</option>
            <option value="In Progress">In Progress</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>

          <select
            className="admin-select"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
          >
            <option value="all">All Priorities</option>
            <option value="Urgent">Urgent</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
        </div>
      </div>

      {/* Tickets Table */}
      <div className="admin-table-card">
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Ticket Ref</th>
                <th>Customer / Account</th>
                <th>Subject &amp; Category</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Assigned Agent</th>
                <th>Created</th>
                <th style={{ textAlign: "right" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: "center", padding: "3rem" }}>
                    <div className="admin-spinner" style={{ margin: "0 auto 0.75rem auto" }} />
                    <span style={{ color: "#94a3b8" }}>Loading support tickets...</span>
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan="8">
                    <div className="admin-empty-state">
                      <div className="admin-empty-state__icon">🎫</div>
                      <p>No support tickets match the selected criteria.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                tickets.map((t) => {
                  const isUrgent = t.priority === "Urgent" || t.priority === "High";
                  const isResolved = t.status === "Resolved" || t.status === "Closed";

                  return (
                    <tr key={t._id || t.ticketId}>
                      <td>
                        <div style={{ fontFamily: "monospace", fontWeight: 700, color: "#818cf8" }}>
                          {t.ticketId}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: "#f8fafc" }}>{t.user?.name || "Customer"}</div>
                        <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{t.user?.email}</div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500, color: "#e2e8f0" }}>{t.subject}</div>
                        <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>{t.category || "General Inquiry"}</div>
                      </td>
                      <td>
                        <span
                          className={`admin-badge ${
                            isUrgent ? "admin-badge--danger" : "admin-badge--neutral"
                          }`}
                        >
                          {t.priority || "Medium"}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`admin-badge ${
                            isResolved
                              ? "admin-badge--completed"
                              : t.status === "In Progress" || t.status === "In Review"
                              ? "admin-badge--review"
                              : "admin-badge--pending"
                          }`}
                        >
                          {t.status}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: "0.82rem", color: "#cbd5e1" }}>
                          {t.assignedAdminName || "Unassigned"}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                          {new Date(t.createdAt).toLocaleDateString()}
                        </span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <button
                          type="button"
                          className="admin-btn admin-btn--primary"
                          onClick={() => handleOpenTicketModal(t)}
                        >
                          Manage
                        </button>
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
          <span>Showing page {page} of {totalPages} ({total} tickets)</span>
          <div className="admin-pagination__buttons">
            <button
              type="button"
              className="admin-btn admin-btn--secondary"
              disabled={page <= 1}
              onClick={() => loadTickets(page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="admin-btn admin-btn--secondary"
              disabled={page >= totalPages}
              onClick={() => loadTickets(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Ticket Management Modal */}
      {activeTicket && (
        <div className="admin-modal-overlay" onClick={() => setActiveTicket(null)}>
          <div className="admin-modal admin-modal--wide" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h2 className="admin-modal__title">Manage Support Ticket {activeTicket.ticketId}</h2>
              <button
                type="button"
                className="admin-modal__close-btn"
                onClick={() => setActiveTicket(null)}
              >
                ✕
              </button>
            </div>

            <div className="admin-modal__body">
              {/* Customer query presentation */}
              <div style={{ background: "rgba(255, 255, 255, 0.03)", padding: "1rem", borderRadius: "8px", border: "1px solid rgba(255, 255, 255, 0.08)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "0.5rem" }}>
                  <span style={{ fontWeight: 600, color: "#f8fafc" }}>
                    {activeTicket.user?.name} ({activeTicket.user?.email})
                  </span>
                  <span style={{ fontSize: "0.75rem", color: "#94a3b8" }}>
                    Submitted {new Date(activeTicket.createdAt).toLocaleString()}
                  </span>
                </div>
                <div style={{ fontWeight: 700, color: "#cbd5e1", marginBottom: "0.25rem" }}>
                  Subject: {activeTicket.subject}
                </div>
                <p style={{ margin: 0, fontSize: "0.88rem", color: "#94a3b8", whiteSpace: "pre-wrap" }}>
                  {activeTicket.description}
                </p>
              </div>

              {/* Status and Assigned Officer */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div className="admin-form-group">
                  <label className="admin-form-label">Update Ticket Status</label>
                  <select
                    className="admin-select"
                    value={ticketStatus}
                    onChange={(e) => setTicketStatus(e.target.value)}
                  >
                    <option value="Open">Open</option>
                    <option value="In Review">In Review</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </div>

                <div className="admin-form-group">
                  <label className="admin-form-label">Assigned Officer Name</label>
                  <input
                    type="text"
                    className="admin-input"
                    value={assignedAdminName}
                    onChange={(e) => setAssignedAdminName(e.target.value)}
                    placeholder="Administrator or Agent Name"
                  />
                </div>
              </div>

              {/* Admin Response Text */}
              <div className="admin-form-group">
                <label className="admin-form-label">
                  Official Administrative Response (Dispatches In-App Notification to Customer)
                </label>
                <textarea
                  className="admin-textarea"
                  style={{ minHeight: "120px" }}
                  placeholder="Type official response to customer inquiry..."
                  value={adminResponseText}
                  onChange={(e) => setAdminResponseText(e.target.value)}
                />
              </div>
            </div>

            <div className="admin-modal__footer">
              <button
                type="button"
                className="admin-btn admin-btn--secondary"
                onClick={() => setActiveTicket(null)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn admin-btn--primary"
                onClick={handleSaveTicketUpdate}
                disabled={isSubmitting}
              >
                {isSubmitting ? "Saving..." : "Save & Notify Customer"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminSupportPage;
