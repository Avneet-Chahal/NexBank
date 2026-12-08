import React, { useState, useEffect } from "react";
import { fetchAdminUsers, fetchAdminUserDetails, updateUserStatus, updateUserRole } from "../../services/adminService";
import { useAuth } from "../../context/AuthContext";
import "./Admin.css";

export function AdminUsersPage() {
  const { currentUser } = useAuth();
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal state for user dossier
  const [selectedUser, setSelectedUser] = useState(null);
  const [dossierLoading, setDossierLoading] = useState(false);

  // Modal state for action confirmation
  const [actionTarget, setActionTarget] = useState(null);
  const [actionType, setActionType] = useState(null); // 'suspend', 'activate', 'role'
  const [actionReason, setActionReason] = useState("");
  const [actionRole, setActionRole] = useState("customer");
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [actionMessage, setActionMessage] = useState(null);

  const loadUsers = async (targetPage = page) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetchAdminUsers({
        page: targetPage,
        limit: 15,
        search,
        status: statusFilter,
        role: roleFilter
      });
      if (res.success) {
        setUsers(res.data || []);
        setTotal(res.total || 0);
        setPage(res.page || 1);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load users.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadUsers(1);
  }, [search, statusFilter, roleFilter]);

  const handleOpenDossier = async (user) => {
    setSelectedUser(null);
    setDossierLoading(true);
    try {
      const res = await fetchAdminUserDetails(user._id || user.id);
      if (res.success && res.data) {
        setSelectedUser(res.data);
      }
    } catch (err) {
      alert("Failed to load user dossier: " + (err.message || "Network error"));
    } finally {
      setDossierLoading(false);
    }
  };

  const handleOpenStatusAction = (user, type) => {
    setActionTarget(user);
    setActionType(type);
    setActionReason("");
    setActionMessage(null);
  };

  const handleOpenRoleAction = (user) => {
    setActionTarget(user);
    setActionType("role");
    setActionRole(user.role === "admin" ? "customer" : "admin");
    setActionReason("");
    setActionMessage(null);
  };

  const handleExecuteAction = async () => {
    if (!actionTarget) return;

    if (!actionReason.trim() && actionType === "suspend") {
      setActionMessage({ type: "error", text: "Please enter an administrative reason for account suspension." });
      return;
    }

    setActionSubmitting(true);
    setActionMessage(null);
    try {
      if (actionType === "suspend") {
        await updateUserStatus(actionTarget._id || actionTarget.id, "Suspended", actionReason);
      } else if (actionType === "activate") {
        await updateUserStatus(actionTarget._id || actionTarget.id, "Active", actionReason || "Administrative reactivation");
      } else if (actionType === "role") {
        await updateUserRole(actionTarget._id || actionTarget.id, actionRole, actionReason || "Role updated via console");
      }

      setActionTarget(null);
      loadUsers(page);
    } catch (err) {
      setActionMessage({
        type: "error",
        text: err.response?.data?.error?.message || err.message || "Operation failed."
      });
    } finally {
      setActionSubmitting(false);
    }
  };

  return (
    <div className="admin-page">
      {/* Header */}
      <div className="admin-page-header">
        <div className="admin-page-header__left">
          <h1 className="admin-page-title">
            <span>Customer &amp; Staff Management</span>
            <span className="admin-badge admin-badge--neutral">{total} Total</span>
          </h1>
          <p className="admin-page-subtitle">
            Search customer records, inspect account dossiers, and manage operational access.
          </p>
        </div>
      </div>

      {error && (
        <div style={{ background: "rgba(239, 68, 68, 0.15)", border: "1px solid rgba(239, 68, 68, 0.3)", padding: "1rem", borderRadius: "8px", marginBottom: "1.25rem", color: "#f87171" }}>
          <strong>Error:</strong> {error}
        </div>
      )}

      {/* Search & Filters */}
      <div className="admin-controls-bar">
        <div className="admin-search-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16" color="#64748b">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            placeholder="Search by name, email, account number, or mobile..."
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
            <option value="Active">Active</option>
            <option value="Suspended">Suspended</option>
            <option value="Deactivated">Deactivated</option>
          </select>

          <select
            className="admin-select"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
          >
            <option value="all">All Roles</option>
            <option value="customer">Customers</option>
            <option value="admin">Administrators</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="admin-table-card">
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Customer / Name</th>
                <th>Email &amp; Mobile</th>
                <th>Primary Account</th>
                <th>Role</th>
                <th>Status</th>
                <th>Registered</th>
                <th style={{ textAlign: "right" }}>Administrative Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: "center", padding: "3rem" }}>
                    <div className="admin-spinner" style={{ margin: "0 auto 0.75rem auto" }} />
                    <span style={{ color: "#94a3b8" }}>Loading customer roster from MongoDB...</span>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan="7">
                    <div className="admin-empty-state">
                      <div className="admin-empty-state__icon">👥</div>
                      <p>No user records matched your search query or filters.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                users.map((u) => {
                  const isSelf = currentUser && (currentUser._id === u._id || currentUser.id === u._id);
                  const isSuspended = u.accountStatus === "Suspended";

                  return (
                    <tr key={u._id || u.id}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.65rem" }}>
                          <div style={{ width: "32px", height: "32px", borderRadius: "50%", background: "var(--primary-gradient)", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 700, fontSize: "0.8rem", color: "#fff" }}>
                            {u.avatar || u.name?.charAt(0) || "U"}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, color: "#f8fafc" }}>
                              {u.name} {isSelf && <span style={{ fontSize: "0.7rem", color: "var(--primary-300)" }}>(You)</span>}
                            </div>
                            <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{u.accountType}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ color: "#cbd5e1" }}>{u.email}</div>
                        <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{u.mobile || "No mobile"}</div>
                      </td>
                      <td>
                        <span style={{ fontFamily: "monospace", letterSpacing: "0.05em", color: "#94a3b8" }}>
                          •••• {u.accountNumber?.slice(-4) || "N/A"}
                        </span>
                      </td>
                      <td>
                        <span className={`admin-badge ${u.role === "admin" ? "admin-badge--info" : "admin-badge--neutral"}`}>
                          {u.role === "admin" ? "🛡️ Admin" : "Customer"}
                        </span>
                      </td>
                      <td>
                        <span className={`admin-badge ${isSuspended ? "admin-badge--suspended" : "admin-badge--active"}`}>
                          <span style={{ width: "5px", height: "5px", borderRadius: "50%", background: isSuspended ? "#ef4444" : "#10b981", display: "inline-block" }} />
                          {u.accountStatus}
                        </span>
                      </td>
                      <td>
                        <span style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                          {new Date(u.createdAt).toLocaleDateString()}
                        </span>
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <div style={{ display: "inline-flex", gap: "0.45rem" }}>
                          <button
                            type="button"
                            className="admin-btn admin-btn--secondary"
                            onClick={() => handleOpenDossier(u)}
                            title="View customer profile dossier"
                          >
                            Dossier
                          </button>

                          {/* Suspend / Reactivate button */}
                          {isSuspended ? (
                            <button
                              type="button"
                              className="admin-btn admin-btn--success"
                              onClick={() => handleOpenStatusAction(u, "activate")}
                              disabled={isSelf}
                              title="Reactivate user access"
                            >
                              Reactivate
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="admin-btn admin-btn--danger"
                              onClick={() => handleOpenStatusAction(u, "suspend")}
                              disabled={isSelf}
                              title={isSelf ? "You cannot suspend your own administrative account" : "Suspend user access"}
                            >
                              Suspend
                            </button>
                          )}

                          {/* Role Toggle */}
                          <button
                            type="button"
                            className="admin-btn admin-btn--secondary"
                            onClick={() => handleOpenRoleAction(u)}
                            disabled={isSelf}
                            title={isSelf ? "You cannot modify your own role" : "Modify user role"}
                          >
                            Role
                          </button>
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
              onClick={() => loadUsers(page - 1)}
            >
              Previous
            </button>
            <button
              type="button"
              className="admin-btn admin-btn--secondary"
              disabled={page >= totalPages}
              onClick={() => loadUsers(page + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Customer Dossier Modal */}
      {(selectedUser || dossierLoading) && (
        <div className="admin-modal-overlay" onClick={() => setSelectedUser(null)}>
          <div className="admin-modal admin-modal--wide" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h2 className="admin-modal__title">Customer Dossier &amp; Accounts</h2>
              <button
                type="button"
                className="admin-modal__close-btn"
                onClick={() => setSelectedUser(null)}
              >
                ✕
              </button>
            </div>

            <div className="admin-modal__body">
              {dossierLoading ? (
                <div style={{ textAlign: "center", padding: "2rem" }}>
                  <div className="admin-spinner" style={{ margin: "0 auto 1rem auto" }} />
                  <p>Loading dossier...</p>
                </div>
              ) : selectedUser ? (
                <>
                  {/* User Profile summary */}
                  <div style={{ display: "flex", alignItems: "center", gap: "1rem", background: "rgba(255, 255, 255, 0.03)", padding: "1rem", borderRadius: "10px" }}>
                    <div style={{ width: "48px", height: "48px", borderRadius: "50%", background: "var(--primary-600)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.2rem", fontWeight: 700 }}>
                      {selectedUser.user?.name?.charAt(0) || "U"}
                    </div>
                    <div style={{ flex: 1 }}>
                      <h3 style={{ margin: 0, fontSize: "1.1rem", color: "#f8fafc" }}>{selectedUser.user?.name}</h3>
                      <div style={{ fontSize: "0.85rem", color: "#94a3b8" }}>
                        {selectedUser.user?.email} • {selectedUser.user?.mobile || "No Mobile"}
                      </div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span className={`admin-badge ${selectedUser.user?.accountStatus === "Suspended" ? "admin-badge--suspended" : "admin-badge--active"}`}>
                        {selectedUser.user?.accountStatus}
                      </span>
                      <div style={{ fontSize: "0.75rem", color: "#64748b", marginTop: "0.25rem" }}>
                        Joined {new Date(selectedUser.user?.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  {/* Summary metric pills */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "0.75rem" }}>
                    <div style={{ background: "rgba(15, 23, 42, 0.6)", padding: "0.75rem", borderRadius: "8px", border: "1px solid rgba(255, 255, 255, 0.06)", textAlign: "center" }}>
                      <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--primary-400)" }}>{selectedUser.summary?.cardCount ?? 0}</div>
                      <div style={{ fontSize: "0.72rem", color: "#94a3b8" }}>Active Cards</div>
                    </div>
                    <div style={{ background: "rgba(15, 23, 42, 0.6)", padding: "0.75rem", borderRadius: "8px", border: "1px solid rgba(255, 255, 255, 0.06)", textAlign: "center" }}>
                      <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#34d399" }}>{selectedUser.summary?.txCount ?? 0}</div>
                      <div style={{ fontSize: "0.72rem", color: "#94a3b8" }}>Transactions</div>
                    </div>
                    <div style={{ background: "rgba(15, 23, 42, 0.6)", padding: "0.75rem", borderRadius: "8px", border: "1px solid rgba(255, 255, 255, 0.06)", textAlign: "center" }}>
                      <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "#fbbf24" }}>{selectedUser.summary?.ticketCount ?? 0}</div>
                      <div style={{ fontSize: "0.72rem", color: "#94a3b8" }}>Support Tickets</div>
                    </div>
                  </div>

                  {/* Associated Accounts List */}
                  <div>
                    <h4 style={{ margin: "0 0 0.5rem 0", fontSize: "0.9rem", color: "#cbd5e1" }}>Linked Bank Accounts</h4>
                    {selectedUser.accounts && selectedUser.accounts.length > 0 ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                        {selectedUser.accounts.map((acc) => (
                          <div key={acc._id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", background: "rgba(255, 255, 255, 0.02)", padding: "0.65rem 0.85rem", borderRadius: "8px", border: "1px solid rgba(255, 255, 255, 0.06)" }}>
                            <div>
                              <div style={{ fontWeight: 600, color: "#f8fafc", fontSize: "0.85rem" }}>
                                {acc.accountType} {acc.isPrimary && <span style={{ color: "#38bdf8", fontSize: "0.7rem" }}>(Primary)</span>}
                              </div>
                              <div style={{ fontSize: "0.75rem", color: "#94a3b8", fontFamily: "monospace" }}>
                                •••• {acc.accountNumber?.slice(-4)}
                              </div>
                            </div>
                            <div style={{ textAlign: "right" }}>
                              <div style={{ fontWeight: 700, color: "#34d399", fontSize: "0.95rem" }}>
                                ₹{(acc.balance || 0).toLocaleString("en-IN")}
                              </div>
                              <span className={`admin-badge ${acc.accountStatus === "Active" ? "admin-badge--active" : "admin-badge--suspended"}`} style={{ fontSize: "0.68rem" }}>
                                {acc.accountStatus}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p style={{ color: "#64748b", fontSize: "0.82rem" }}>No supplementary accounts found.</p>
                    )}
                  </div>
                </>
              ) : null}
            </div>

            <div className="admin-modal__footer">
              <button
                type="button"
                className="admin-btn admin-btn--secondary"
                onClick={() => setSelectedUser(null)}
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action Confirmation Modal (Suspend, Activate, Role) */}
      {actionTarget && (
        <div className="admin-modal-overlay" onClick={() => setActionTarget(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h2 className="admin-modal__title">
                {actionType === "suspend" && "Suspend Customer Access"}
                {actionType === "activate" && "Reactivate Customer Access"}
                {actionType === "role" && "Modify User Role"}
              </h2>
              <button
                type="button"
                className="admin-modal__close-btn"
                onClick={() => setActionTarget(null)}
              >
                ✕
              </button>
            </div>

            <div className="admin-modal__body">
              {actionMessage && (
                <div style={{ background: "rgba(239, 68, 68, 0.15)", border: "1px solid rgba(239, 68, 68, 0.3)", padding: "0.75rem", borderRadius: "8px", color: "#f87171", fontSize: "0.85rem" }}>
                  {actionMessage.text}
                </div>
              )}

              <p style={{ margin: 0, fontSize: "0.88rem", color: "#cbd5e1" }}>
                Target User: <strong>{actionTarget.name}</strong> ({actionTarget.email})
              </p>

              {actionType === "suspend" && (
                <div style={{ background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.25)", padding: "0.85rem", borderRadius: "8px", fontSize: "0.82rem", color: "#fca5a5" }}>
                  ⚠️ <strong>Security Notice:</strong> Suspending this account will immediately revoke all active device sessions and block further financial operations (transfers, bill payments, new transactions). Customer ledger records will remain preserved.
                </div>
              )}

              {actionType === "role" && (
                <div className="admin-form-group">
                  <label className="admin-form-label">New System Role</label>
                  <select
                    className="admin-select"
                    value={actionRole}
                    onChange={(e) => setActionRole(e.target.value)}
                    style={{ width: "100%" }}
                  >
                    <option value="customer">Customer (Standard Banking Access)</option>
                    <option value="admin">Administrator (Privileged Operations Console)</option>
                  </select>
                </div>
              )}

              <div className="admin-form-group">
                <label className="admin-form-label">
                  Administrative Reason / Audit Note {actionType === "suspend" ? "(Required)" : "(Optional)"}
                </label>
                <textarea
                  className="admin-textarea"
                  placeholder="Specify the reason for this administrative intervention..."
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                />
              </div>
            </div>

            <div className="admin-modal__footer">
              <button
                type="button"
                className="admin-btn admin-btn--secondary"
                onClick={() => setActionTarget(null)}
                disabled={actionSubmitting}
              >
                Cancel
              </button>

              <button
                type="button"
                className={`admin-btn ${actionType === "suspend" ? "admin-btn--danger" : "admin-btn--primary"}`}
                onClick={handleExecuteAction}
                disabled={actionSubmitting}
              >
                {actionSubmitting ? "Executing..." : "Confirm & Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminUsersPage;
