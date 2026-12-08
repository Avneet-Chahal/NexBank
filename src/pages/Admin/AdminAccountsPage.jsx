import React, { useState, useEffect } from "react";
import {
  fetchAdminAccounts,
  updateAccountStatus,
  fetchAdminApplications,
  reviewAccountApplication,
  fetchAdminClosureRequests,
  reviewClosureRequest
} from "../../services/adminService";
import "./Admin.css";

export function AdminAccountsPage() {
  const [activeTab, setActiveTab] = useState("accounts"); // 'accounts' | 'applications' | 'closures'

  // Accounts Tab State
  const [accounts, setAccounts] = useState([]);
  const [accountsTotal, setAccountsTotal] = useState(0);
  const [accountsPage, setAccountsPage] = useState(1);
  const [accountsTotalPages, setAccountsTotalPages] = useState(1);
  const [accountsSearch, setAccountsSearch] = useState("");
  const [accountsStatusFilter, setAccountsStatusFilter] = useState("all");
  const [accountsLoading, setAccountsLoading] = useState(true);

  // Applications Tab State
  const [applications, setApplications] = useState([]);
  const [appsLoading, setAppsLoading] = useState(false);
  const [appsStatusFilter, setAppsStatusFilter] = useState("all");

  // Closures Tab State
  const [closures, setClosures] = useState([]);
  const [closuresLoading, setClosuresLoading] = useState(false);
  const [closuresStatusFilter, setClosuresStatusFilter] = useState("all");

  // Action Modals State
  const [statusTargetAccount, setStatusTargetAccount] = useState(null);
  const [statusNewValue, setStatusNewValue] = useState("Suspended");
  const [statusReason, setStatusReason] = useState("");
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  const [reviewTargetApp, setReviewTargetApp] = useState(null);
  const [reviewAppAction, setReviewAppAction] = useState("Approved");
  const [reviewAppRemarks, setReviewAppRemarks] = useState("");
  const [reviewAppSubmitting, setReviewAppSubmitting] = useState(false);

  const [reviewTargetClosure, setReviewTargetClosure] = useState(null);
  const [reviewClosureAction, setReviewClosureAction] = useState("Approved");
  const [reviewClosureRemarks, setReviewClosureRemarks] = useState("");
  const [reviewClosureSubmitting, setReviewClosureSubmitting] = useState(false);

  // Load Accounts
  const loadAccounts = async (page = 1) => {
    setAccountsLoading(true);
    try {
      const res = await fetchAdminAccounts({
        page,
        limit: 15,
        search: accountsSearch,
        status: accountsStatusFilter
      });
      if (res.success) {
        setAccounts(res.data || []);
        setAccountsTotal(res.total || 0);
        setAccountsPage(res.page || 1);
        setAccountsTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      console.error("Error loading accounts:", err);
    } finally {
      setAccountsLoading(false);
    }
  };

  // Load Applications
  const loadApplications = async () => {
    setAppsLoading(true);
    try {
      const res = await fetchAdminApplications({ status: appsStatusFilter });
      if (res.success) {
        setApplications(res.data || []);
      }
    } catch (err) {
      console.error("Error loading applications:", err);
    } finally {
      setAppsLoading(false);
    }
  };

  // Load Closures
  const loadClosures = async () => {
    setClosuresLoading(true);
    try {
      const res = await fetchAdminClosureRequests({ status: closuresStatusFilter });
      if (res.success) {
        setClosures(res.data || []);
      }
    } catch (err) {
      console.error("Error loading closures:", err);
    } finally {
      setClosuresLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === "accounts") {
      loadAccounts(1);
    } else if (activeTab === "applications") {
      loadApplications();
    } else if (activeTab === "closures") {
      loadClosures();
    }
  }, [activeTab, accountsSearch, accountsStatusFilter, appsStatusFilter, closuresStatusFilter]);

  // Account Status Action (Freeze/Unfreeze)
  const handleExecuteAccountStatus = async () => {
    if (!statusTargetAccount) return;
    setStatusSubmitting(true);
    try {
      await updateAccountStatus(statusTargetAccount._id || statusTargetAccount.id, statusNewValue, statusReason);
      setStatusTargetAccount(null);
      setStatusReason("");
      loadAccounts(accountsPage);
    } catch (err) {
      alert("Failed to update account status: " + (err.response?.data?.error?.message || err.message));
    } finally {
      setStatusSubmitting(false);
    }
  };

  // Application Review Action
  const handleExecuteAppReview = async () => {
    if (!reviewTargetApp) return;
    setReviewAppSubmitting(true);
    try {
      await reviewAccountApplication(
        reviewTargetApp.applicationId || reviewTargetApp._id,
        reviewAppAction,
        reviewAppRemarks
      );
      setReviewTargetApp(null);
      setReviewAppRemarks("");
      loadApplications();
    } catch (err) {
      alert("Failed to submit review: " + (err.response?.data?.error?.message || err.message));
    } finally {
      setReviewAppSubmitting(false);
    }
  };

  // Closure Request Review Action
  const handleExecuteClosureReview = async () => {
    if (!reviewTargetClosure) return;
    setReviewClosureSubmitting(true);
    try {
      await reviewClosureRequest(
        reviewTargetClosure.requestId || reviewTargetClosure._id,
        reviewClosureAction,
        reviewClosureRemarks
      );
      setReviewTargetClosure(null);
      setReviewClosureRemarks("");
      loadClosures();
    } catch (err) {
      alert("Failed to review closure request: " + (err.response?.data?.error?.message || err.message));
    } finally {
      setReviewClosureSubmitting(false);
    }
  };

  return (
    <div className="admin-page">
      {/* Page Header */}
      <div className="admin-page-header">
        <div className="admin-page-header__left">
          <h1 className="admin-page-title">
            <span>Account Operations &amp; Lifecycle</span>
            <span className="admin-badge admin-badge--info">Multi-Account Engine</span>
          </h1>
          <p className="admin-page-subtitle">
            Manage simulated customer bank accounts, review new account applications, and process closure requests.
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="admin-tabs">
        <button
          type="button"
          className={`admin-tab-btn ${activeTab === "accounts" ? "admin-tab-btn--active" : ""}`}
          onClick={() => setActiveTab("accounts")}
        >
          <span>Customer Accounts</span>
          <span className="admin-badge admin-badge--neutral">{accountsTotal}</span>
        </button>

        <button
          type="button"
          className={`admin-tab-btn ${activeTab === "applications" ? "admin-tab-btn--active" : ""}`}
          onClick={() => setActiveTab("applications")}
        >
          <span>Opening Applications</span>
          {applications.filter((a) => a.status === "Pending").length > 0 && (
            <span className="admin-badge admin-badge--warning">
              {applications.filter((a) => a.status === "Pending").length} Pending
            </span>
          )}
        </button>

        <button
          type="button"
          className={`admin-tab-btn ${activeTab === "closures" ? "admin-tab-btn--active" : ""}`}
          onClick={() => setActiveTab("closures")}
        >
          <span>Closure Requests</span>
          {closures.filter((c) => c.status === "Pending").length > 0 && (
            <span className="admin-badge admin-badge--danger">
              {closures.filter((c) => c.status === "Pending").length} Pending
            </span>
          )}
        </button>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: CUSTOMER ACCOUNTS */}
      {/* ========================================================================= */}
      {activeTab === "accounts" && (
        <>
          <div className="admin-controls-bar">
            <div className="admin-search-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16" color="#64748b">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                placeholder="Search by masked number, nickname, or institution..."
                value={accountsSearch}
                onChange={(e) => setAccountsSearch(e.target.value)}
              />
            </div>

            <div className="admin-filters-group">
              <select
                className="admin-select"
                value={accountsStatusFilter}
                onChange={(e) => setAccountsStatusFilter(e.target.value)}
              >
                <option value="all">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Suspended">Suspended / Frozen</option>
                <option value="Closed">Closed</option>
                <option value="Dormant">Dormant</option>
              </select>
            </div>
          </div>

          <div className="admin-table-card">
            <div className="admin-table-wrapper">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Account Identifier</th>
                    <th>Account Holder</th>
                    <th>Type &amp; Tier</th>
                    <th>Authoritative Balance</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th style={{ textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {accountsLoading ? (
                    <tr>
                      <td colSpan="7" style={{ textAlign: "center", padding: "3rem" }}>
                        <div className="admin-spinner" style={{ margin: "0 auto 0.75rem auto" }} />
                        <span style={{ color: "#94a3b8" }}>Loading accounts...</span>
                      </td>
                    </tr>
                  ) : accounts.length === 0 ? (
                    <tr>
                      <td colSpan="7">
                        <div className="admin-empty-state">
                          <div className="admin-empty-state__icon">🏦</div>
                          <p>No customer accounts found matching your query.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    accounts.map((acc) => (
                      <tr key={acc._id}>
                        <td>
                          <div style={{ fontFamily: "monospace", fontWeight: 700, color: "#f8fafc", fontSize: "0.95rem" }}>
                            {acc.maskedAccountNumber || `•••• ${acc.accountNumber?.slice(-4)}`}
                          </div>
                          {acc.nickname && (
                            <div style={{ fontSize: "0.75rem", color: "#818cf8" }}>{acc.nickname}</div>
                          )}
                          {acc.isExternal && (
                            <span className="admin-badge admin-badge--neutral" style={{ fontSize: "0.65rem", marginTop: "0.2rem" }}>
                              {acc.institutionName || "External Bank"}
                            </span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: "#e2e8f0" }}>{acc.user?.name || "Customer"}</div>
                          <div style={{ fontSize: "0.75rem", color: "#64748b" }}>{acc.user?.email}</div>
                        </td>
                        <td>
                          <div>{acc.accountType}</div>
                          {acc.isPrimary && (
                            <span style={{ fontSize: "0.68rem", color: "#38bdf8", fontWeight: 600 }}>★ PRIMARY</span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: "#34d399", fontSize: "0.95rem" }}>
                            ₹{(acc.balance || 0).toLocaleString("en-IN")}
                          </div>
                          <div style={{ fontSize: "0.72rem", color: "#64748b" }}>{acc.currency || "INR"}</div>
                        </td>
                        <td>
                          <span
                            className={`admin-badge ${
                              acc.accountStatus === "Active"
                                ? "admin-badge--active"
                                : acc.accountStatus === "Suspended"
                                ? "admin-badge--danger"
                                : "admin-badge--neutral"
                            }`}
                          >
                            {acc.accountStatus}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                            {new Date(acc.createdAt).toLocaleDateString()}
                          </span>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="admin-btn admin-btn--secondary"
                            onClick={() => {
                              setStatusTargetAccount(acc);
                              setStatusNewValue(acc.accountStatus === "Active" ? "Suspended" : "Active");
                              setStatusReason("");
                            }}
                          >
                            {acc.accountStatus === "Active" ? "Freeze / Suspend" : "Reactivate"}
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="admin-pagination">
              <span>Showing page {accountsPage} of {accountsTotalPages} ({accountsTotal} accounts)</span>
              <div className="admin-pagination__buttons">
                <button
                  type="button"
                  className="admin-btn admin-btn--secondary"
                  disabled={accountsPage <= 1}
                  onClick={() => loadAccounts(accountsPage - 1)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn--secondary"
                  disabled={accountsPage >= accountsTotalPages}
                  onClick={() => loadAccounts(accountsPage + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: ACCOUNT OPENING APPLICATIONS */}
      {/* ========================================================================= */}
      {activeTab === "applications" && (
        <>
          <div className="admin-controls-bar">
            <span style={{ fontSize: "0.85rem", color: "#94a3b8" }}>
              Total Applications: <strong>{applications.length}</strong>
            </span>

            <select
              className="admin-select"
              value={appsStatusFilter}
              onChange={(e) => setAppsStatusFilter(e.target.value)}
            >
              <option value="all">All Application Statuses</option>
              <option value="Pending">Pending Review</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          <div className="admin-table-card">
            <div className="admin-table-wrapper">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Application Ref</th>
                    <th>Customer Name</th>
                    <th>Requested Account</th>
                    <th>Initial Deposit</th>
                    <th>Purpose &amp; Source</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Review Action</th>
                  </tr>
                </thead>
                <tbody>
                  {appsLoading ? (
                    <tr>
                      <td colSpan="7" style={{ textAlign: "center", padding: "3rem" }}>
                        <div className="admin-spinner" style={{ margin: "0 auto 0.75rem auto" }} />
                        <span style={{ color: "#94a3b8" }}>Loading applications...</span>
                      </td>
                    </tr>
                  ) : applications.length === 0 ? (
                    <tr>
                      <td colSpan="7">
                        <div className="admin-empty-state">
                          <div className="admin-empty-state__icon">📄</div>
                          <p>No account opening applications match the selected status.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    applications.map((app) => (
                      <tr key={app._id}>
                        <td>
                          <div style={{ fontFamily: "monospace", fontWeight: 700, color: "#818cf8" }}>
                            {app.applicationId}
                          </div>
                          <div style={{ fontSize: "0.72rem", color: "#64748b" }}>
                            {new Date(app.createdAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: "#f8fafc" }}>{app.user?.name || "Customer"}</div>
                          <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>{app.user?.email}</div>
                        </td>
                        <td>
                          <span style={{ fontWeight: 600, color: "#e2e8f0" }}>{app.accountType}</span>
                        </td>
                        <td>
                          <span style={{ fontWeight: 700, color: "#34d399" }}>
                            ₹{(app.initialDeposit || 1000).toLocaleString("en-IN")}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontSize: "0.82rem", color: "#cbd5e1" }}>{app.purpose}</div>
                          <div style={{ fontSize: "0.72rem", color: "#64748b" }}>Source: {app.sourceOfFunds || "Salary"}</div>
                        </td>
                        <td>
                          <span
                            className={`admin-badge ${
                              app.status === "Approved"
                                ? "admin-badge--approved"
                                : app.status === "Pending"
                                ? "admin-badge--pending"
                                : "admin-badge--danger"
                            }`}
                          >
                            {app.status}
                          </span>
                          {app.resultingAccountNumber && (
                            <div style={{ fontSize: "0.7rem", color: "#34d399", fontFamily: "monospace", marginTop: "0.2rem" }}>
                              Acc: •••• {app.resultingAccountNumber.slice(-4)}
                            </div>
                          )}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {app.status === "Pending" ? (
                            <div style={{ display: "inline-flex", gap: "0.4rem" }}>
                              <button
                                type="button"
                                className="admin-btn admin-btn--success"
                                onClick={() => {
                                  setReviewTargetApp(app);
                                  setReviewAppAction("Approved");
                                  setReviewAppRemarks("Application verified and approved by compliance.");
                                }}
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className="admin-btn admin-btn--danger"
                                onClick={() => {
                                  setReviewTargetApp(app);
                                  setReviewAppAction("Rejected");
                                  setReviewAppRemarks("Incomplete documentation or unverified details.");
                                }}
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
                              Reviewed on {new Date(app.reviewedAt || app.updatedAt).toLocaleDateString()}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: ACCOUNT CLOSURE REQUESTS */}
      {/* ========================================================================= */}
      {activeTab === "closures" && (
        <>
          <div className="admin-controls-bar">
            <span style={{ fontSize: "0.85rem", color: "#94a3b8" }}>
              Total Closure Requests: <strong>{closures.length}</strong>
            </span>

            <select
              className="admin-select"
              value={closuresStatusFilter}
              onChange={(e) => setClosuresStatusFilter(e.target.value)}
            >
              <option value="all">All Closure Statuses</option>
              <option value="Pending">Pending Review</option>
              <option value="Approved">Approved / Closed</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>

          <div className="admin-table-card">
            <div className="admin-table-wrapper">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Request Ref</th>
                    <th>Account Number</th>
                    <th>Customer</th>
                    <th>Closure Reason</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {closuresLoading ? (
                    <tr>
                      <td colSpan="7" style={{ textAlign: "center", padding: "3rem" }}>
                        <div className="admin-spinner" style={{ margin: "0 auto 0.75rem auto" }} />
                        <span style={{ color: "#94a3b8" }}>Loading closure requests...</span>
                      </td>
                    </tr>
                  ) : closures.length === 0 ? (
                    <tr>
                      <td colSpan="7">
                        <div className="admin-empty-state">
                          <div className="admin-empty-state__icon">🔒</div>
                          <p>No account closure requests found.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    closures.map((cl) => (
                      <tr key={cl._id}>
                        <td>
                          <div style={{ fontFamily: "monospace", fontWeight: 700, color: "#f87171" }}>
                            {cl.requestId}
                          </div>
                        </td>
                        <td>
                          <span style={{ fontFamily: "monospace", color: "#cbd5e1" }}>
                            •••• {cl.accountNumber?.slice(-4)}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 600, color: "#f8fafc" }}>{cl.user?.name || "Customer"}</div>
                          <div style={{ fontSize: "0.75rem", color: "#94a3b8" }}>{cl.user?.email}</div>
                        </td>
                        <td>
                          <div style={{ fontSize: "0.82rem", color: "#cbd5e1" }}>{cl.reason}</div>
                          {cl.transferRemainingBalanceTo && (
                            <div style={{ fontSize: "0.72rem", color: "#38bdf8" }}>
                              Transfer funds to: {cl.transferRemainingBalanceTo}
                            </div>
                          )}
                        </td>
                        <td>
                          <span
                            className={`admin-badge ${
                              cl.status === "Approved"
                                ? "admin-badge--approved"
                                : cl.status === "Pending"
                                ? "admin-badge--pending"
                                : "admin-badge--danger"
                            }`}
                          >
                            {cl.status}
                          </span>
                        </td>
                        <td>
                          <span style={{ fontSize: "0.78rem", color: "#94a3b8" }}>
                            {new Date(cl.createdAt).toLocaleDateString()}
                          </span>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          {cl.status === "Pending" ? (
                            <div style={{ display: "inline-flex", gap: "0.4rem" }}>
                              <button
                                type="button"
                                className="admin-btn admin-btn--success"
                                onClick={() => {
                                  setReviewTargetClosure(cl);
                                  setReviewClosureAction("Approved");
                                  setReviewClosureRemarks("Account closure approved; ledger archived.");
                                }}
                              >
                                Approve Close
                              </button>
                              <button
                                type="button"
                                className="admin-btn admin-btn--danger"
                                onClick={() => {
                                  setReviewTargetClosure(cl);
                                  setReviewClosureAction("Rejected");
                                  setReviewClosureRemarks("Pending obligations or unresolved balance.");
                                }}
                              >
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: "0.78rem", color: "#64748b" }}>
                              Reviewed on {new Date(cl.reviewedAt || cl.updatedAt).toLocaleDateString()}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Account Status Modal (Freeze/Unfreeze) */}
      {statusTargetAccount && (
        <div className="admin-modal-overlay" onClick={() => setStatusTargetAccount(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h2 className="admin-modal__title">Update Account Status</h2>
              <button
                type="button"
                className="admin-modal__close-btn"
                onClick={() => setStatusTargetAccount(null)}
              >
                ✕
              </button>
            </div>

            <div className="admin-modal__body">
              <p style={{ margin: 0, fontSize: "0.88rem", color: "#cbd5e1" }}>
                Target Account: <strong>•••• {statusTargetAccount.accountNumber?.slice(-4)}</strong> ({statusTargetAccount.accountType})
              </p>

              <div className="admin-form-group">
                <label className="admin-form-label">New Status</label>
                <select
                  className="admin-select"
                  value={statusNewValue}
                  onChange={(e) => setStatusNewValue(e.target.value)}
                  style={{ width: "100%" }}
                >
                  <option value="Active">Active (Normal Banking)</option>
                  <option value="Suspended">Suspended / Frozen (Transactions Blocked)</option>
                  <option value="Closed">Closed (Archived)</option>
                  <option value="Dormant">Dormant (Inactive)</option>
                </select>
              </div>

              <div className="admin-form-group">
                <label className="admin-form-label">Administrative Reason (Required for Audit Trail)</label>
                <textarea
                  className="admin-textarea"
                  placeholder="Specify why this account status is being modified..."
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                />
              </div>
            </div>

            <div className="admin-modal__footer">
              <button
                type="button"
                className="admin-btn admin-btn--secondary"
                onClick={() => setStatusTargetAccount(null)}
                disabled={statusSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn admin-btn--primary"
                onClick={handleExecuteAccountStatus}
                disabled={statusSubmitting}
              >
                {statusSubmitting ? "Updating..." : "Save Status"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Application Review Modal */}
      {reviewTargetApp && (
        <div className="admin-modal-overlay" onClick={() => setReviewTargetApp(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h2 className="admin-modal__title">Review Account Opening Application</h2>
              <button
                type="button"
                className="admin-modal__close-btn"
                onClick={() => setReviewTargetApp(null)}
              >
                ✕
              </button>
            </div>

            <div className="admin-modal__body">
              <p style={{ margin: 0, fontSize: "0.88rem", color: "#cbd5e1" }}>
                Application <strong>{reviewTargetApp.applicationId}</strong> for <strong>{reviewTargetApp.accountType}</strong>
              </p>

              <div className="admin-form-group">
                <label className="admin-form-label">Decision Action</label>
                <select
                  className="admin-select"
                  value={reviewAppAction}
                  onChange={(e) => setReviewAppAction(e.target.value)}
                  style={{ width: "100%" }}
                >
                  <option value="Approved">Approve (Automatically Open Account &amp; Credit Deposit)</option>
                  <option value="Rejected">Reject (Application Denied)</option>
                  <option value="Under Review">Under Review (Hold for KYC verification)</option>
                </select>
              </div>

              <div className="admin-form-group">
                <label className="admin-form-label">Review Remarks / Communication to Customer</label>
                <textarea
                  className="admin-textarea"
                  placeholder="Provide rationale or onboarding instructions..."
                  value={reviewAppRemarks}
                  onChange={(e) => setReviewAppRemarks(e.target.value)}
                />
              </div>
            </div>

            <div className="admin-modal__footer">
              <button
                type="button"
                className="admin-btn admin-btn--secondary"
                onClick={() => setReviewTargetApp(null)}
                disabled={reviewAppSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`admin-btn ${reviewAppAction === "Approved" ? "admin-btn--success" : "admin-btn--danger"}`}
                onClick={handleExecuteAppReview}
                disabled={reviewAppSubmitting}
              >
                {reviewAppSubmitting ? "Submitting..." : `Confirm ${reviewAppAction}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Closure Request Review Modal */}
      {reviewTargetClosure && (
        <div className="admin-modal-overlay" onClick={() => setReviewTargetClosure(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal__header">
              <h2 className="admin-modal__title">Review Account Closure Request</h2>
              <button
                type="button"
                className="admin-modal__close-btn"
                onClick={() => setReviewTargetClosure(null)}
              >
                ✕
              </button>
            </div>

            <div className="admin-modal__body">
              <p style={{ margin: 0, fontSize: "0.88rem", color: "#cbd5e1" }}>
                Request <strong>{reviewTargetClosure.requestId}</strong> for Account <strong>•••• {reviewTargetClosure.accountNumber?.slice(-4)}</strong>
              </p>
              <div style={{ fontSize: "0.82rem", color: "#94a3b8" }}>
                Customer reason: "{reviewTargetClosure.reason}"
              </div>

              <div className="admin-form-group">
                <label className="admin-form-label">Decision Action</label>
                <select
                  className="admin-select"
                  value={reviewClosureAction}
                  onChange={(e) => setReviewClosureAction(e.target.value)}
                  style={{ width: "100%" }}
                >
                  <option value="Approved">Approve Closure (Mark Account Closed &amp; Archive Ledger)</option>
                  <option value="Rejected">Reject Request (Maintain Account Active)</option>
                </select>
              </div>

              <div className="admin-form-group">
                <label className="admin-form-label">Admin Remarks</label>
                <textarea
                  className="admin-textarea"
                  placeholder="Provide closing settlement remarks..."
                  value={reviewClosureRemarks}
                  onChange={(e) => setReviewClosureRemarks(e.target.value)}
                />
              </div>
            </div>

            <div className="admin-modal__footer">
              <button
                type="button"
                className="admin-btn admin-btn--secondary"
                onClick={() => setReviewTargetClosure(null)}
                disabled={reviewClosureSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className={`admin-btn ${reviewClosureAction === "Approved" ? "admin-btn--danger" : "admin-btn--primary"}`}
                onClick={handleExecuteClosureReview}
                disabled={reviewClosureSubmitting}
              >
                {reviewClosureSubmitting ? "Submitting..." : `Confirm ${reviewClosureAction}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminAccountsPage;
