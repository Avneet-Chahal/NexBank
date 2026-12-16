import TopNavbar from "../../components/common/TopNavbar";
import React, { useState, useEffect } from "react";
import {
  fetchAccountApplications,
  reviewAccountApplication,
  fetchAccountClosureRequests,
  reviewAccountClosure
} from "../../services/accountService";
import { formatCurrency } from "../../services/dashboardService";
import "./AccountRequests.css";

export function AccountRequestsPage({ user, onNavigate, onLogout }) {
  const [activeTab, setActiveTab] = useState("applications"); // 'applications' | 'closures'
  const [statusFilter, setStatusFilter] = useState("all");
  const [applications, setApplications] = useState([]);
  const [closures, setClosures] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState("");

  // Review modal state
  const [reviewItem, setReviewItem] = useState(null);
  const [reviewType, setReviewType] = useState("application"); // 'application' | 'closure'
  const [reviewDecision, setReviewDecision] = useState("Approved");
  const [adminRemarks, setAdminRemarks] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [apps, cls] = await Promise.all([
        fetchAccountApplications(),
        fetchAccountClosureRequests()
      ]);
      setApplications(apps || []);
      setClosures(cls || []);
    } catch (err) {
      console.error("Failed to load requests:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4000);
  };

  const handleOpenReview = (item, type) => {
    setReviewItem(item);
    setReviewType(type);
    setReviewDecision("Approved");
    setAdminRemarks(`Approved under educational compliance review.`);
  };

  const handleExecuteReview = async (e) => {
    e.preventDefault();
    if (!reviewItem) return;

    setIsSubmittingReview(true);
    try {
      if (reviewType === "application") {
        await reviewAccountApplication(reviewItem.applicationId || reviewItem._id, {
          status: reviewDecision,
          adminRemarks: adminRemarks.trim()
        });
        showToast(`Account application marked as ${reviewDecision}!`);
      } else {
        await reviewAccountClosure(reviewItem.requestId || reviewItem._id, {
          status: reviewDecision,
          adminRemarks: adminRemarks.trim()
        });
        showToast(`Account closure request marked as ${reviewDecision}!`);
      }

      setReviewItem(null);
      loadData();
    } catch (err) {
      showToast(err.message || "Review submission failed.");
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const filteredApps = applications.filter((a) => {
    if (statusFilter === "all") return true;
    return a.status?.toLowerCase() === statusFilter.toLowerCase();
  });

  const filteredClosures = closures.filter((c) => {
    if (statusFilter === "all") return true;
    return c.status?.toLowerCase() === statusFilter.toLowerCase();
  });

  return (
    <div className="account-requests-layout">
      <TopNavbar user={user} activePage="accounts" onNavigate={onNavigate} onLogout={onLogout} />
      <main className="account-requests-main">
        {toastMessage && (
          <div className="accounts-toast" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{toastMessage}</span>
          </div>
        )}

        <div className="back-link-bar">
          <button
            type="button"
            className="back-btn"
            onClick={() => onNavigate && onNavigate("accounts")}
          >
            &larr; Back to My Accounts
          </button>
        </div>

        {/* Header */}
        <section className="account-requests-header">
          <div>
            <h1 className="requests-title">Account Request Tracking</h1>
            <p className="requests-subtitle">
              Audit status, compliance timelines, and administrative review records.
            </p>
          </div>

          <div className="filter-select-wrap">
            <span className="filter-label">Filter by Status:</span>
            <select
              className="status-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="Pending">Pending Review</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
            </select>
          </div>
        </section>

        {/* Tabs */}
        <nav className="requests-tabs" aria-label="Request categories">
          <button
            type="button"
            className={`req-tab-btn ${activeTab === "applications" ? "req-tab-btn--active" : ""}`}
            onClick={() => setActiveTab("applications")}
          >
            New Account Applications ({applications.length})
          </button>

          <button
            type="button"
            className={`req-tab-btn ${activeTab === "closures" ? "req-tab-btn--active" : ""}`}
            onClick={() => setActiveTab("closures")}
          >
            Account Closure Requests ({closures.length})
          </button>
        </nav>

        {/* =========================================================================
            TAB 1: ACCOUNT OPENING APPLICATIONS
            ========================================================================= */}
        {activeTab === "applications" && (
          <div className="requests-container">
            {isLoading ? (
              <div className="req-loading">
                <div className="spinner" />
                <p>Loading application audit trail...</p>
              </div>
            ) : filteredApps.length > 0 ? (
              <div className="requests-grid">
                {filteredApps.map((app) => (
                  <div key={app._id || app.applicationId} className="request-card">
                    <div className="card-top-row">
                      <span className="req-type-pill">{app.accountType}</span>
                      <span className={`status-badge status-badge--${app.status?.toLowerCase().replace(/\s+/g, "-")}`}>
                        {app.status}
                      </span>
                    </div>

                    <div className="card-id-row font-mono font-bold">
                      {app.applicationId}
                    </div>

                    <div className="card-details-box">
                      <div className="detail-line">
                        <span className="lbl">Initial Deposit:</span>
                        <span className="val font-bold text-success">{formatCurrency(app.initialDeposit || 1000)}</span>
                      </div>
                      <div className="detail-line">
                        <span className="lbl">Occupation:</span>
                        <span className="val">{app.occupation}</span>
                      </div>
                      <div className="detail-line">
                        <span className="lbl">Source of Funds:</span>
                        <span className="val">{app.sourceOfFunds || "Salary"}</span>
                      </div>
                      <div className="detail-line">
                        <span className="lbl">Submitted On:</span>
                        <span className="val">
                          {app.createdAt ? new Date(app.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Today"}
                        </span>
                      </div>
                    </div>

                    {app.resultingAccountNumber && (
                      <div className="account-created-banner">
                        <span>New Account Number: </span>
                        <strong className="font-mono">{app.resultingAccountNumber}</strong>
                      </div>
                    )}

                    {app.adminRemarks && (
                      <div className="remarks-box">
                        <span className="remarks-label">Reviewer Note:</span>
                        <p className="remarks-text">{app.adminRemarks}</p>
                      </div>
                    )}

                    {/* Admin Simulation Trigger */}
                    {app.status === "Pending" && (
                      <button
                        type="button"
                        className="simulate-review-btn"
                        onClick={() => handleOpenReview(app, "application")}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        <span>Simulate Compliance Review</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-requests-box">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                <h3>No Applications Found</h3>
                <p>No account opening applications match the selected status.</p>
                <button
                  type="button"
                  className="card-btn card-btn--primary"
                  onClick={() => onNavigate && onNavigate("account-opening")}
                >
                  Apply for Account
                </button>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 2: ACCOUNT CLOSURE REQUESTS
            ========================================================================= */}
        {activeTab === "closures" && (
          <div className="requests-container">
            {isLoading ? (
              <div className="req-loading">
                <div className="spinner" />
                <p>Loading closure request history...</p>
              </div>
            ) : filteredClosures.length > 0 ? (
              <div className="requests-grid">
                {filteredClosures.map((cls) => (
                  <div key={cls._id || cls.requestId} className="request-card request-card--closure">
                    <div className="card-top-row">
                      <span className="req-type-pill req-type-pill--danger">Account Closure</span>
                      <span className={`status-badge status-badge--${cls.status?.toLowerCase().replace(/\s+/g, "-")}`}>
                        {cls.status}
                      </span>
                    </div>

                    <div className="card-id-row font-mono font-bold">
                      {cls.requestId}
                    </div>

                    <div className="card-details-box">
                      <div className="detail-line">
                        <span className="lbl">Target Account:</span>
                        <span className="val font-mono font-bold">{cls.accountNumber}</span>
                      </div>
                      <div className="detail-line">
                        <span className="lbl">Reason:</span>
                        <span className="val">{cls.reason}</span>
                      </div>
                      {cls.transferRemainingBalanceTo && (
                        <div className="detail-line">
                          <span className="lbl">Destination:</span>
                          <span className="val font-mono">{cls.transferRemainingBalanceTo}</span>
                        </div>
                      )}
                      <div className="detail-line">
                        <span className="lbl">Requested Date:</span>
                        <span className="val">
                          {cls.createdAt ? new Date(cls.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Today"}
                        </span>
                      </div>
                    </div>

                    {cls.adminRemarks && (
                      <div className="remarks-box">
                        <span className="remarks-label">Reviewer Note:</span>
                        <p className="remarks-text">{cls.adminRemarks}</p>
                      </div>
                    )}

                    {cls.status === "Pending" && (
                      <button
                        type="button"
                        className="simulate-review-btn simulate-review-btn--danger"
                        onClick={() => handleOpenReview(cls, "closure")}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        <span>Simulate Compliance Action</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-requests-box">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="15" y1="9" x2="9" y2="15" />
                  <line x1="9" y1="9" x2="15" y2="15" />
                </svg>
                <h3>No Closure Requests</h3>
                <p>You have not submitted any account closure requests.</p>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            ADMIN REVIEW SIMULATION MODAL
            ========================================================================= */}
        {reviewItem && (
          <div className="modal-backdrop">
            <div className="modal-card">
              <div className="modal-header">
                <div className="modal-icon-badge modal-icon-badge--blue">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                </div>
                <div>
                  <h3 className="modal-title">Simulate Administrative Review</h3>
                  <p className="modal-subtitle">
                    ID: {reviewItem.applicationId || reviewItem.requestId} ({reviewType === "application" ? "Account Application" : "Account Closure"})
                  </p>
                </div>
              </div>

              <form onSubmit={handleExecuteReview} className="review-modal-form">
                <div className="form-group">
                  <label className="form-label">Review Decision</label>
                  <div className="decision-radio-row">
                    <label className={`decision-card ${reviewDecision === "Approved" ? "decision-card--active-approve" : ""}`}>
                      <input
                        type="radio"
                        name="decision"
                        value="Approved"
                        checked={reviewDecision === "Approved"}
                        onChange={() => setReviewDecision("Approved")}
                      />
                      <span>Approve Request</span>
                    </label>

                    <label className={`decision-card ${reviewDecision === "Rejected" ? "decision-card--active-reject" : ""}`}>
                      <input
                        type="radio"
                        name="decision"
                        value="Rejected"
                        checked={reviewDecision === "Rejected"}
                        onChange={() => setReviewDecision("Rejected")}
                      />
                      <span>Reject Request</span>
                    </label>
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="rev-remarks">
                    Compliance Review Remarks *
                  </label>
                  <textarea
                    id="rev-remarks"
                    className="form-textarea"
                    rows="3"
                    value={adminRemarks}
                    onChange={(e) => setAdminRemarks(e.target.value)}
                    required
                  />
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="modal-cancel-btn"
                    onClick={() => setReviewItem(null)}
                    disabled={isSubmittingReview}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className={`modal-confirm-btn ${reviewDecision === "Rejected" ? "modal-confirm-btn--danger" : ""}`}
                    disabled={isSubmittingReview}
                  >
                    {isSubmittingReview ? "Processing..." : `Confirm ${reviewDecision}`}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default AccountRequestsPage;
