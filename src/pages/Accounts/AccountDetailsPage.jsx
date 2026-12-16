import TopNavbar from "../../components/common/TopNavbar";
import React, { useState, useEffect } from "react";
import {
  fetchAccountDetails,
  updateAccountPreferences,
  updateAccountLimits,
  submitAccountClosure
} from "../../services/accountService";
import { formatCurrency } from "../../services/dashboardService";
import {
  getSelectedCardId,
  SELECTED_CARD_CHANGED_EVENT
} from "../../services/cardService";
import "./AccountDetails.css";

export function AccountDetailsPage({ user, onNavigate, onLogout, accountId: routeAccountId }) {
  const accountId = routeAccountId;
  const navigate = (path) => { window.location.href = path; };

  const [account, setAccount] = useState(null);
  const [isUnmasked, setIsUnmasked] = useState(false);
  const [activeTab, setActiveTab] = useState("overview"); // 'overview' | 'limits' | 'preferences' | 'transactions'
  const [isLoading, setIsLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState("");

  // Preferences form
  const [nickname, setNickname] = useState("");
  const [statementFreq, setStatementFreq] = useState("Monthly");
  const [emailAlerts, setEmailAlerts] = useState(true);
  const [smsAlerts, setSmsAlerts] = useState(true);
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  // Limits form
  const [perTxLimit, setPerTxLimit] = useState(50000);
  const [dailyTransferLimit, setDailyTransferLimit] = useState(100000);
  const [dailyTxCount, setDailyTxCount] = useState(20);
  const [isSavingLimits, setIsSavingLimits] = useState(false);

  // Closure modal
  const [isClosureModalOpen, setIsClosureModalOpen] = useState(false);
  const [closureReason, setClosureReason] = useState("");
  const [transferBalanceTo, setTransferBalanceTo] = useState("");
  const [closureError, setClosureError] = useState("");
  const [isSubmittingClosure, setIsSubmittingClosure] = useState(false);

  useEffect(() => {
    loadData();
  }, [accountId, isUnmasked]);

  useEffect(() => {
    const handleCardChange = () => loadData();
    window.addEventListener(SELECTED_CARD_CHANGED_EVENT, handleCardChange);
    return () => window.removeEventListener(SELECTED_CARD_CHANGED_EVENT, handleCardChange);
  }, [accountId, isUnmasked]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const data = await fetchAccountDetails(accountId, isUnmasked, getSelectedCardId());
      setAccount(data);
      if (data) {
        setNickname(data.nickname || "");
        if (data.preferences) {
          setStatementFreq(data.preferences.statementFrequency || "Monthly");
          setEmailAlerts(data.preferences.emailAlerts !== false);
          setSmsAlerts(data.preferences.smsAlerts !== false);
        }
        if (data.limits) {
          setPerTxLimit(data.limits.perTransactionLimit || 50000);
          setDailyTransferLimit(data.limits.dailyTransferLimit || 100000);
          setDailyTxCount(data.limits.dailyTransactionCount || 20);
        }
      }
    } catch (err) {
      console.error("Failed to load account details:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4000);
  };

  const handleToggleMask = () => {
    setIsUnmasked(!isUnmasked);
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setIsSavingPrefs(true);
    try {
      await updateAccountPreferences(account._id || account.accountNumber, {
        nickname: nickname.trim(),
        statementFrequency: statementFreq,
        emailAlerts,
        smsAlerts
      });
      showToast("Account preferences updated successfully.");
      loadData();
    } catch (err) {
      showToast("Failed to update preferences.");
    } finally {
      setIsSavingPrefs(false);
    }
  };

  const handleSetPrimary = async () => {
    try {
      await updateAccountPreferences(account._id || account.accountNumber, {
        isPrimary: true
      });
      showToast("This account is now designated as your Primary Account.");
      loadData();
    } catch (err) {
      showToast("Failed to set as primary account.");
    }
  };

  const handleSaveLimits = async (e) => {
    e.preventDefault();
    setIsSavingLimits(true);
    try {
      await updateAccountLimits(account._id || account.accountNumber, {
        perTransactionLimit: Number(perTxLimit),
        dailyTransferLimit: Number(dailyTransferLimit),
        dailyTransactionCount: Number(dailyTxCount)
      });
      showToast("Simulated transfer limits saved and actively enforced.");
      loadData();
    } catch (err) {
      showToast(err.message || "Failed to update limits.");
    } finally {
      setIsSavingLimits(false);
    }
  };

  const handleOpenClosureModal = () => {
    setClosureReason("");
    setTransferBalanceTo("");
    setClosureError("");
    setIsClosureModalOpen(true);
  };

  const handleSubmitClosure = async (e) => {
    e.preventDefault();
    if (!closureReason.trim() || closureReason.trim().length < 5) {
      setClosureError("Please provide a valid explanation for closure (at least 5 characters).");
      return;
    }

    setIsSubmittingClosure(true);
    try {
      await submitAccountClosure(account._id || account.accountNumber, {
        reason: closureReason.trim(),
        transferRemainingBalanceTo: transferBalanceTo.trim()
      });
      setIsClosureModalOpen(false);
      showToast("Account closure request submitted for administrative review.");
      loadData();
    } catch (err) {
      setClosureError(err.message || "Failed to submit closure request.");
    } finally {
      setIsSubmittingClosure(false);
    }
  };

  if (isLoading && !account) {
    return (
      <div className="account-details-layout">
      <TopNavbar user={user} activePage="accounts" onNavigate={onNavigate} onLogout={onLogout} />
        <main className="account-details-main">
          <div className="account-loading-box">
            <div className="spinner" />
            <p>Loading account details...</p>
          </div>
        </main>
      </div>
    );
  }

  if (!account) {
    return (
      <div className="account-details-layout">
        <TopNavbar user={user} activePage="accounts" onNavigate={onNavigate} onLogout={onLogout} />
        <main className="account-details-main">
          <div className="account-not-found">
            <h2>Account Not Found</h2>
            <p>The requested account could not be found or you are not authorized to view it.</p>
            <button
              type="button"
              className="back-btn"
              onClick={() => onNavigate ? onNavigate("accounts") : navigate("/accounts")}
            >
              &larr; Return to My Accounts
            </button>
          </div>
        </main>
      </div>
    );
  }

  const isClosed = account.accountStatus === "Closed";
  const balance = Number(account.availableBalance !== undefined ? account.availableBalance : account.balance) || 0;
  const recentTxs = account.recentTransactions || [];

  return (
    <div className="account-details-layout">
      <TopNavbar user={user} activePage="accounts" onNavigate={onNavigate} onLogout={onLogout} />
      <main className="account-details-main">
        {toastMessage && (
          <div className="accounts-toast" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Back Link */}
        <div className="back-link-bar">
          <button
            type="button"
            className="back-btn"
            onClick={() => onNavigate ? onNavigate("accounts") : navigate("/accounts")}
          >
            &larr; Back to Accounts Portfolio
          </button>
        </div>

        {/* Header Hero Card */}
        <section className={`account-hero-card ${isClosed ? "account-hero-card--closed" : ""}`}>
          <div className="account-hero-left">
            <div className="hero-tags">
              <span className="account-type-badge">{account.accountType}</span>
              {account.isPrimary && (
                <span className="hero-primary-badge">
                  <svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12">
                    <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                  </svg>
                  Primary Account
                </span>
              )}
              <span className={`hero-status-badge hero-status-badge--${(account.accountStatus || "active").toLowerCase()}`}>
                {account.accountStatus || "Active"}
              </span>
            </div>

            <h1 className="hero-account-nickname">
              {account.nickname || `${account.accountType.split(" ")[0]} Portfolio`}
            </h1>

            <div className="hero-account-number-wrap">
              <span className="number-label">Account No:</span>
              <span className="number-value font-mono">
                {isUnmasked ? (account.accountNumber || "NB8577145") : (account.maskedAccountNumber || `•••• ${account.accountNumber?.slice(-4)}`)}
              </span>
              <button
                type="button"
                className="unmask-toggle-btn"
                onClick={handleToggleMask}
                title={isUnmasked ? "Hide account number" : "Show unmasked account number"}
              >
                {isUnmasked ? (
                  <>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                      <line x1="1" y1="1" x2="23" y2="23" />
                    </svg>
                    <span>Hide</span>
                  </>
                ) : (
                  <>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                    <span>Show</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="account-hero-right">
            <div className="hero-balance-box">
              <span className="hero-balance-label">Available Balance</span>
              <div className="hero-balance-value">{formatCurrency(balance)}</div>
              <span className="hero-ledger-label">
                Ledger Balance: {formatCurrency(account.ledgerBalance !== undefined ? account.ledgerBalance : balance)}
              </span>
            </div>

            <div className="hero-actions">
              <button
                type="button"
                className="hero-btn hero-btn--primary"
                onClick={() => onNavigate ? onNavigate(`statements?accountId=${account._id || account.accountNumber}`) : navigate(`/statements?accountId=${account._id || account.accountNumber}`)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
                <span>Statements</span>
              </button>

              <button
                type="button"
                className="hero-btn hero-btn--secondary"
                onClick={() => onNavigate ? onNavigate("transfers") : navigate("/transfers")}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
                <span>Transfer Money</span>
              </button>

              {!isClosed && !account.isPrimary && (
                <button
                  type="button"
                  className="hero-btn hero-btn--outline"
                  onClick={handleSetPrimary}
                >
                  Make Primary
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Tab Navigation */}
        <nav className="account-tabs" aria-label="Account details tabs">
          <button
            type="button"
            className={`account-tab-btn ${activeTab === "overview" ? "account-tab-btn--active" : ""}`}
            onClick={() => setActiveTab("overview")}
          >
            Overview &amp; Branch
          </button>
          <button
            type="button"
            className={`account-tab-btn ${activeTab === "limits" ? "account-tab-btn--active" : ""}`}
            onClick={() => setActiveTab("limits")}
          >
            Configured Limits
          </button>
          <button
            type="button"
            className={`account-tab-btn ${activeTab === "preferences" ? "account-tab-btn--active" : ""}`}
            onClick={() => setActiveTab("preferences")}
          >
            Account Preferences
          </button>
          <button
            type="button"
            className={`account-tab-btn ${activeTab === "transactions" ? "account-tab-btn--active" : ""}`}
            onClick={() => setActiveTab("transactions")}
          >
            Recent Activity ({recentTxs.length})
          </button>
        </nav>

        {/* =========================================================================
            TAB 1: OVERVIEW & BRANCH DETAILS
            ========================================================================= */}
        {activeTab === "overview" && (
          <div className="tab-pane-grid">
            {/* Account Profile Card */}
            <div className="details-card">
              <h3 className="details-card__title">Core Banking Profile</h3>
              <div className="details-list">
                <div className="details-row">
                  <span className="d-label">Account Holder:</span>
                  <span className="d-val font-bold">{account.accountHolder || user?.name || "Demo Customer"}</span>
                </div>
                <div className="details-row">
                  <span className="d-label">Account Type:</span>
                  <span className="d-val">{account.accountType}</span>
                </div>
                <div className="details-row">
                  <span className="d-label">Account Status:</span>
                  <span className={`status-pill status-pill--${(account.accountStatus || "active").toLowerCase()}`}>
                    {account.accountStatus || "Active"}
                  </span>
                </div>
                <div className="details-row">
                  <span className="d-label">Currency:</span>
                  <span className="d-val">INR (Indian Rupee &bull; ₹)</span>
                </div>
                <div className="details-row">
                  <span className="d-label">Opening Date:</span>
                  <span className="d-val">
                    {account.createdAt ? new Date(account.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" }) : "15 January 2026"}
                  </span>
                </div>
                <div className="details-row">
                  <span className="d-label">Primary Designation:</span>
                  <span className="d-val">{account.isPrimary ? "Yes (Default Payouts)" : "Secondary Portfolio"}</span>
                </div>
              </div>
            </div>

            {/* Branch Details Card */}
            <div className="details-card">
              <div className="card-header-badge-row">
                <h3 className="details-card__title">Branch Information</h3>
                <span className="simulated-tag">SIMULATED JURISDICTION</span>
              </div>
              <div className="details-list">
                <div className="details-row">
                  <span className="d-label">Assigned Branch:</span>
                  <span className="d-val font-bold">{account.branchName || "Connaught Place Flagship Branch"}</span>
                </div>
                <div className="details-row">
                  <span className="d-label">Branch Code:</span>
                  <span className="d-val font-mono">{account.branchCode || "NXBK-DEL-01"}</span>
                </div>
                <div className="details-row">
                  <span className="d-label">IFSC Code:</span>
                  <span className="d-val font-mono font-bold text-primary">{account.ifsc || "NXBK0001001"}</span>
                </div>
                <div className="details-row">
                  <span className="d-label">MICR Code:</span>
                  <span className="d-val font-mono">110024098</span>
                </div>
                <div className="details-row">
                  <span className="d-label">Location:</span>
                  <span className="d-val">New Delhi, India</span>
                </div>
              </div>

              {/* Account Closure Trigger */}
              {!isClosed && (
                <div className="closure-trigger-box">
                  <div>
                    <h4 className="closure-title">Account Closure Request</h4>
                    <p className="closure-desc">
                      Submit an official request to close this account. Historical ledger and statements remain fully archived.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="closure-btn"
                    onClick={handleOpenClosureModal}
                  >
                    Request Closure
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: CONFIGURABLE LIMITS
            ========================================================================= */}
        {activeTab === "limits" && (
          <div className="details-card full-width-card">
            <div className="limits-header">
              <div>
                <h3 className="details-card__title">Configurable Simulated Limits</h3>
                <p className="details-card__subtitle">
                  Configure real-time safety thresholds enforced by NexBank backend on all outward fund transfers.
                </p>
              </div>
              <span className="shield-tag">Backend Enforced</span>
            </div>

            <form onSubmit={handleSaveLimits} className="limits-form">
              <div className="limits-grid">
                <div className="limit-input-card">
                  <label className="limit-label" htmlFor="lim-single">
                    Per-Transaction Limit (INR)
                  </label>
                  <p className="limit-hint">Maximum amount allowed in a single transfer.</p>
                  <div className="amount-input-wrap">
                    <span className="prefix">₹</span>
                    <input
                      id="lim-single"
                      type="number"
                      step="1000"
                      min="1000"
                      max="500000"
                      className="form-input"
                      value={perTxLimit}
                      onChange={(e) => setPerTxLimit(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="limit-input-card">
                  <label className="limit-label" htmlFor="lim-daily">
                    Daily Cumulative Transfer Limit (INR)
                  </label>
                  <p className="limit-hint">Total outgoing transfers permitted within a single calendar day.</p>
                  <div className="amount-input-wrap">
                    <span className="prefix">₹</span>
                    <input
                      id="lim-daily"
                      type="number"
                      step="5000"
                      min="5000"
                      max="1000000"
                      className="form-input"
                      value={dailyTransferLimit}
                      onChange={(e) => setDailyTransferLimit(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="limit-input-card">
                  <label className="limit-label" htmlFor="lim-count">
                    Daily Transaction Count Limit
                  </label>
                  <p className="limit-hint">Maximum number of outward transactions permitted per day.</p>
                  <div className="amount-input-wrap">
                    <input
                      id="lim-count"
                      type="number"
                      min="1"
                      max="100"
                      className="form-input"
                      value={dailyTxCount}
                      onChange={(e) => setDailyTxCount(e.target.value)}
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="form-actions-bar">
                <button
                  type="submit"
                  className="save-btn"
                  disabled={isSavingLimits}
                >
                  {isSavingLimits ? "Saving Limits..." : "Save Limits"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* =========================================================================
            TAB 3: ACCOUNT PREFERENCES
            ========================================================================= */}
        {activeTab === "preferences" && (
          <div className="details-card full-width-card">
            <h3 className="details-card__title">Account Preferences &amp; Nicknames</h3>
            <p className="details-card__subtitle">
              Personalize your account presentation and configure statement alert frequencies.
            </p>

            <form onSubmit={handleSavePreferences} className="prefs-form">
              <div className="form-group">
                <label className="form-label" htmlFor="pref-nick">
                  Account Nickname
                </label>
                <input
                  id="pref-nick"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Daily Spending Hub, Salary Reserve"
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  maxLength="40"
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="pref-freq">
                  Statement Generation Frequency
                </label>
                <select
                  id="pref-freq"
                  className="form-select"
                  value={statementFreq}
                  onChange={(e) => setStatementFreq(e.target.value)}
                >
                  <option value="Monthly">Monthly Cycle</option>
                  <option value="Quarterly">Quarterly Cycle</option>
                  <option value="Annual">Annual Consolidated Cycle</option>
                </select>
              </div>

              <div className="toggles-grid">
                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={emailAlerts}
                    onChange={(e) => setEmailAlerts(e.target.checked)}
                  />
                  <div>
                    <span className="toggle-title">Email Transaction Notices</span>
                    <span className="toggle-desc">Receive real-time email receipts for all account movements.</span>
                  </div>
                </label>

                <label className="toggle-row">
                  <input
                    type="checkbox"
                    checked={smsAlerts}
                    onChange={(e) => setSmsAlerts(e.target.checked)}
                  />
                  <div>
                    <span className="toggle-title">SMS Security Alerts</span>
                    <span className="toggle-desc">Instant SMS notifications for high-value debits.</span>
                  </div>
                </label>
              </div>

              <div className="form-actions-bar">
                <button
                  type="submit"
                  className="save-btn"
                  disabled={isSavingPrefs}
                >
                  {isSavingPrefs ? "Updating..." : "Save Preferences"}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* =========================================================================
            TAB 4: RECENT ACTIVITY
            ========================================================================= */}
        {activeTab === "transactions" && (
          <div className="details-card full-width-card">
            <h3 className="details-card__title">Recent Account Activity</h3>
            <p className="details-card__subtitle">Latest double-entry ledger entries for this account.</p>

            {recentTxs.length > 0 ? (
              <div className="recent-txs-table-wrapper">
                <table className="recent-txs-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Reference</th>
                      <th>Description</th>
                      <th>Category</th>
                      <th>Type</th>
                      <th>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTxs.map((t) => (
                      <tr key={t.id || t._id}>
                        <td>{new Date(t.date).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</td>
                        <td className="font-mono text-muted">{t.transactionId || t.id}</td>
                        <td className="font-bold">{t.title}</td>
                        <td>{t.category}</td>
                        <td>
                          <span className={`type-tag type-tag--${t.type}`}>
                            {t.type.toUpperCase()}
                          </span>
                        </td>
                        <td className={`font-bold ${t.type === "income" ? "text-success" : "text-danger"}`}>
                          {t.type === "income" ? "+" : "-"}{formatCurrency(t.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-tx-box">
                <p>No recent activity recorded for this specific account.</p>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            MODAL: ACCOUNT CLOSURE REQUEST
            ========================================================================= */}
        {isClosureModalOpen && (
          <div className="modal-backdrop">
            <div className="modal-card">
              <div className="modal-header">
                <div className="modal-icon-badge modal-icon-badge--danger">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="15" y1="9" x2="9" y2="15" />
                    <line x1="9" y1="9" x2="15" y2="15" />
                  </svg>
                </div>
                <div>
                  <h3 className="modal-title">Close Account Request</h3>
                  <p className="modal-subtitle">{account.maskedAccountNumber} &bull; {account.accountType}</p>
                </div>
              </div>

              {closureError && (
                <div className="modal-error-banner">{closureError}</div>
              )}

              <form onSubmit={handleSubmitClosure} className="closure-form">
                <div className="form-group">
                  <label className="form-label" htmlFor="closure-reason">
                    Reason for Account Closure *
                  </label>
                  <textarea
                    id="closure-reason"
                    className="form-textarea"
                    rows="3"
                    placeholder="e.g. Consolidating business funds, no longer require secondary account"
                    value={closureReason}
                    onChange={(e) => setClosureReason(e.target.value)}
                    required
                  />
                </div>

                {balance > 0 && (
                  <div className="closure-balance-notice">
                    <span className="notice-title">Outstanding Available Balance: {formatCurrency(balance)}</span>
                    <p className="notice-sub">
                      Please designate a destination account number to receive the remaining settled balance upon closure approval.
                    </p>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Destination account number (e.g. NB8577145)"
                      value={transferBalanceTo}
                      onChange={(e) => setTransferBalanceTo(e.target.value)}
                    />
                  </div>
                )}

                <div className="academic-warning-box">
                  <p>
                    <strong>Academic Compliance Note:</strong> In accordance with audit standards, account history and past statements are permanently preserved and will NOT be erased upon closure.
                  </p>
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="modal-cancel-btn"
                    onClick={() => setIsClosureModalOpen(false)}
                    disabled={isSubmittingClosure}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="modal-confirm-btn modal-confirm-btn--danger"
                    disabled={isSubmittingClosure}
                  >
                    {isSubmittingClosure ? "Submitting..." : "Submit Closure Request"}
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

export default AccountDetailsPage;
