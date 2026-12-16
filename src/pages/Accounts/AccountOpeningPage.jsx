import TopNavbar from "../../components/common/TopNavbar";
import React, { useState, useEffect } from "react";
import {
  submitAccountApplication,
  fetchAccountApplications,
  reviewAccountApplication
} from "../../services/accountService";
import { formatCurrency } from "../../services/dashboardService";
import "./AccountOpening.css";

const ACCOUNT_TYPES_INFO = [
  {
    type: "Savings Account",
    title: "High-Yield Savings",
    subtitle: "Everyday transactions, zero hidden maintenance fees, and daily interest accrual.",
    minDeposit: 500,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </svg>
    )
  },
  {
    type: "Current Account",
    title: "Commercial Current",
    subtitle: "High transaction volume, customized transfer limits, and dedicated corporate support.",
    minDeposit: 5000,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
        <rect x="2" y="7" width="20" height="14" rx="2" ry="2" />
        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
      </svg>
    )
  },
  {
    type: "Salary Account",
    title: "Corporate Salary",
    subtitle: "Zero minimum balance requirement, complimentary virtual debit, and automated payroll credit.",
    minDeposit: 1000,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    )
  }
];

export function AccountOpeningPage({ user, onNavigate, onLogout }) {
  const [selectedType, setSelectedType] = useState("Savings Account");
  const [initialDeposit, setInitialDeposit] = useState("1000");
  const [sourceOfFunds, setSourceOfFunds] = useState("Salary");
  const [occupation, setOccupation] = useState("Software Engineer");
  const [annualIncome, setAnnualIncome] = useState("₹10L - ₹25L");
  const [purpose, setPurpose] = useState("Everyday Savings & Digital Banking");
  const [branch, setBranch] = useState("Connaught Place Flagship Branch, New Delhi [SIMULATED]");

  const [applications, setApplications] = useState([]);
  const [isLoadingApps, setIsLoadingApps] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [submittedApp, setSubmittedApp] = useState(null);

  // Administrative Review Simulation mode toggle
  const [adminMode, setAdminMode] = useState(false);

  useEffect(() => {
    loadApplications();
  }, []);

  const loadApplications = async () => {
    setIsLoadingApps(true);
    try {
      const apps = await fetchAccountApplications();
      setApplications(apps || []);
    } catch (err) {
      console.error("Failed to load applications:", err);
    } finally {
      setIsLoadingApps(false);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4000);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const numDeposit = Number(initialDeposit);
    if (!numDeposit || numDeposit < 500) {
      setFormError("Minimum initial deposit is ₹500.");
      return;
    }

    if (!occupation.trim()) {
      setFormError("Occupation is required for application review.");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await submitAccountApplication({
        accountType: selectedType,
        initialDeposit: numDeposit,
        sourceOfFunds,
        occupation: occupation.trim(),
        annualIncomeRange: annualIncome,
        purpose: purpose.trim(),
        branch
      });

      setSubmittedApp(res.data);
      showToast("Account application submitted successfully!");
      loadApplications();
    } catch (err) {
      setFormError(err.message || "Failed to submit application.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSimulateAdminReview = async (appId, status) => {
    try {
      await reviewAccountApplication(appId, {
        status,
        adminRemarks: `Simulation Action: Application marked as ${status} for educational workflow demonstration.`
      });
      showToast(`Application ${status}! Updated in database.`);
      loadApplications();
    } catch (err) {
      showToast(err.message || "Review action failed.");
    }
  };

  return (
    <div className="account-opening-layout">
      <TopNavbar user={user} activePage="accounts" onNavigate={onNavigate} onLogout={onLogout} />
      <main className="account-opening-main">
        {toastMessage && (
          <div className="accounts-toast" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Back navigation */}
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
        <section className="account-opening-header">
          <div>
            <h1 className="opening-title">Apply for an Additional Bank Account</h1>
            <p className="opening-subtitle">
              Expand your financial portfolio with specialized Savings, Current, or Salary accounts.
            </p>
          </div>

          <div className="admin-toggle-wrapper">
            <span className="admin-label">Admin Review Mode:</span>
            <label className="switch-label">
              <input
                type="checkbox"
                checked={adminMode}
                onChange={(e) => setAdminMode(e.target.checked)}
              />
              <span className="slider" />
            </label>
          </div>
        </section>

        {/* Academic Simulation Banner */}
        <div className="academic-disclaimer-banner">
          <div className="disclaimer-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
          </div>
          <div className="disclaimer-text">
            <strong>Educational &amp; Architectural Simulation:</strong> Applications submitted here undergo an administrative review workflow. In accordance with strict banking project evaluation rules, accounts are not automatically claimed to be officially opened or statutory KYC-verified until approved.
          </div>
        </div>

        {/* Form Grid */}
        <div className="opening-content-grid">
          {/* Main Application Form */}
          <div className="opening-card">
            <h2 className="form-heading">Account Specifications</h2>
            <p className="form-subheading">Select your preferred account type and provide source details.</p>

            {formError && (
              <div className="error-banner" role="alert">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="opening-form">
              {/* Account Type Selector Cards */}
              <div className="type-cards-grid">
                {ACCOUNT_TYPES_INFO.map((item) => {
                  const isSelected = selectedType === item.type;
                  return (
                    <div
                      key={item.type}
                      className={`type-select-card ${isSelected ? "type-select-card--active" : ""}`}
                      onClick={() => {
                        setSelectedType(item.type);
                        setInitialDeposit(item.minDeposit.toString());
                      }}
                    >
                      <div className="type-icon">{item.icon}</div>
                      <h3 className="type-title">{item.title}</h3>
                      <p className="type-desc">{item.subtitle}</p>
                      <span className="min-deposit-tag">Min Initial: ₹{item.minDeposit.toLocaleString("en-IN")}</span>
                    </div>
                  );
                })}
              </div>

              {/* Deposit Amount */}
              <div className="form-group">
                <label className="form-label" htmlFor="init-deposit">
                  Initial Opening Deposit (INR) *
                </label>
                <div className="amount-input-wrap">
                  <span className="prefix">₹</span>
                  <input
                    id="init-deposit"
                    type="number"
                    step="500"
                    min="500"
                    className="form-input"
                    value={initialDeposit}
                    onChange={(e) => setInitialDeposit(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Occupation & Source */}
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label" htmlFor="app-occ">
                    Occupation / Profession *
                  </label>
                  <input
                    id="app-occ"
                    type="text"
                    className="form-input"
                    placeholder="e.g. IT Consultant, Business Owner"
                    value={occupation}
                    onChange={(e) => setOccupation(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="app-source">
                    Source of Funds
                  </label>
                  <select
                    id="app-source"
                    className="form-select"
                    value={sourceOfFunds}
                    onChange={(e) => setSourceOfFunds(e.target.value)}
                  >
                    <option value="Salary">Salary &amp; Employment Income</option>
                    <option value="Business">Business Revenue / Profits</option>
                    <option value="Savings">Personal Accumulated Savings</option>
                    <option value="Investments">Investments / Dividends</option>
                    <option value="Other">Other Verified Source</option>
                  </select>
                </div>
              </div>

              {/* Annual Income & Purpose */}
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label" htmlFor="app-income">
                    Annual Income Range
                  </label>
                  <select
                    id="app-income"
                    className="form-select"
                    value={annualIncome}
                    onChange={(e) => setAnnualIncome(e.target.value)}
                  >
                    <option value="Up to ₹5L">Up to ₹5 Lakhs</option>
                    <option value="₹5L - ₹10L">₹5 Lakhs – ₹10 Lakhs</option>
                    <option value="₹10L - ₹25L">₹10 Lakhs – ₹25 Lakhs</option>
                    <option value="₹25L+">Above ₹25 Lakhs</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="app-purpose">
                    Primary Banking Purpose
                  </label>
                  <input
                    id="app-purpose"
                    type="text"
                    className="form-input"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                  />
                </div>
              </div>

              {/* Branch Selection */}
              <div className="form-group">
                <label className="form-label" htmlFor="app-branch">
                  Home Branch Designation (Simulated)
                </label>
                <select
                  id="app-branch"
                  className="form-select"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                >
                  <option value="Connaught Place Flagship Branch, New Delhi [SIMULATED]">
                    Connaught Place Flagship Branch, New Delhi (NXBK-DEL-01)
                  </option>
                  <option value="Bandra-Kurla Complex Financial Hub, Mumbai [SIMULATED]">
                    Bandra-Kurla Complex Hub, Mumbai (NXBK-MUM-02)
                  </option>
                  <option value="Koramangala Tech District, Bangalore [SIMULATED]">
                    Koramangala Tech District, Bangalore (NXBK-BLR-03)
                  </option>
                </select>
              </div>

              <button
                type="submit"
                className="submit-app-btn"
                disabled={isSubmitting}
              >
                {isSubmitting ? "Submitting Application..." : "Submit Account Application"}
              </button>
            </form>
          </div>

          {/* Application History & Tracking Column */}
          <div className="applications-tracking-column">
            <div className="tracking-card">
              <h3 className="tracking-title">Submitted Applications ({applications.length})</h3>
              <p className="tracking-desc">Review status tracking for customer account requests.</p>

              {isLoadingApps ? (
                <div className="apps-loading">
                  <div className="spinner" />
                </div>
              ) : applications.length > 0 ? (
                <div className="apps-list">
                  {applications.map((app) => (
                    <div key={app._id || app.applicationId} className="app-item">
                      <div className="app-item-top">
                        <span className="app-type">{app.accountType}</span>
                        <span className={`app-status app-status--${app.status.toLowerCase().replace(/\s+/g, "-")}`}>
                          {app.status}
                        </span>
                      </div>

                      <div className="app-meta">
                        <span className="app-id font-mono">{app.applicationId}</span>
                        <span className="app-deposit">Initial: {formatCurrency(app.initialDeposit || 1000)}</span>
                      </div>

                      {app.resultingAccountNumber && (
                        <div className="app-result-box">
                          <span>Account Opened: </span>
                          <span className="font-mono font-bold text-success">{app.resultingAccountNumber}</span>
                        </div>
                      )}

                      {app.adminRemarks && (
                        <div className="app-remarks">
                          <em>Note:</em> {app.adminRemarks}
                        </div>
                      )}

                      {/* Admin Simulation Sandbox Controls */}
                      {adminMode && app.status === "Pending" && (
                        <div className="admin-sandbox-actions">
                          <button
                            type="button"
                            className="sandbox-btn sandbox-btn--approve"
                            onClick={() => handleSimulateAdminReview(app.applicationId, "Approved")}
                          >
                            Simulate Approve
                          </button>
                          <button
                            type="button"
                            className="sandbox-btn sandbox-btn--reject"
                            onClick={() => handleSimulateAdminReview(app.applicationId, "Rejected")}
                          >
                            Simulate Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-apps-box">
                  <p>No account applications submitted yet.</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Success Modal */}
        {submittedApp && (
          <div className="modal-backdrop">
            <div className="modal-card success-app-card">
              <div className="success-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" width="32" height="32">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>

              <h3 className="modal-title">Application Submitted</h3>
              <p className="modal-subtitle">
                Your application for <strong>{submittedApp.accountType}</strong> has been assigned reference number:
              </p>

              <div className="app-id-display font-mono">
                {submittedApp.applicationId}
              </div>

              <p className="app-next-steps">
                Our administrative compliance reviewers will verify your initial deposit and educational simulation details. You can track this application in your dashboard.
              </p>

              <div className="modal-actions">
                <button
                  type="button"
                  className="modal-confirm-btn"
                  onClick={() => setSubmittedApp(null)}
                >
                  Understood
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default AccountOpeningPage;
