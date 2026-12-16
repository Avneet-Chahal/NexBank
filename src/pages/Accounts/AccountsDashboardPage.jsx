import TopNavbar from "../../components/common/TopNavbar";
import React, { useState, useEffect } from "react";
import { fetchAccounts } from "../../services/accountService";
import {
  fetchCards,
  getSelectedCardId,
  SELECTED_CARD_CHANGED_EVENT
} from "../../services/cardService";
import { formatCurrency } from "../../services/dashboardService";
import "./AccountsDashboard.css";

export function AccountsDashboardPage({ user, onNavigate, onLogout }) {
  const [accounts, setAccounts] = useState([]);
  const [dataSource, setDataSource] = useState("Loading...");
  const [isLoading, setIsLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState("");

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    window.addEventListener("nexbank_transaction_updated", loadAccounts);
    window.addEventListener(SELECTED_CARD_CHANGED_EVENT, loadAccounts);
    return () => {
      window.removeEventListener("nexbank_transaction_updated", loadAccounts);
      window.removeEventListener(SELECTED_CARD_CHANGED_EVENT, loadAccounts);
    };
  }, []);

  const loadAccounts = async () => {
    setIsLoading(true);
    try {
      const [res, cardsRes] = await Promise.all([fetchAccounts(), fetchCards()]);
      const allAccounts = res.accounts || [];
      const storedCardId = getSelectedCardId();
      const selectedCard = (cardsRes.cards || []).find((card) =>
        String(card._id || card.id || "") === storedCardId
      );

      if (selectedCard && !selectedCard.isPrimary) {
        const linkedAccount = allAccounts.find((account) =>
          (selectedCard.account && String(account._id || account.id || "") === String(selectedCard.account)) ||
          (selectedCard.accountNumber && account.accountNumber === selectedCard.accountNumber)
        );
        const rawBalance = Number(linkedAccount?.balance || 0);
        setAccounts(linkedAccount ? [{
          ...linkedAccount,
          nickname: selectedCard.nickname || linkedAccount.nickname,
          balance: rawBalance,
          availableBalance: rawBalance,
          ledgerBalance: rawBalance,
          isPrimary: false
        }] : []);
      } else {
        setAccounts(allAccounts);
      }
      setDataSource(res.source || "Database");
    } catch (err) {
      console.error("Failed to load accounts:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4000);
  };

  const totalAggregatedBalance = accounts
    .filter((a) => a.accountStatus !== "Closed")
    .reduce((sum, a) => sum + (Number(a.availableBalance) || Number(a.balance) || 0), 0);

  const primaryAccount = accounts.find((a) => a.isPrimary) || accounts[0];

  return (
    <div className="accounts-layout">
      <TopNavbar user={user} activePage="accounts" onNavigate={onNavigate} onLogout={onLogout} />
      <main className="accounts-main">
        {toastMessage && (
          <div className="accounts-toast" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Header Section */}
        <section className="accounts-header">
          <div>
            <h1 className="accounts-header__title">My Bank Accounts</h1>
            <p className="accounts-header__subtitle">
              Manage your authenticated multi-account portfolio, view real-time balances, and configure preferences.
            </p>
          </div>

          <div className="accounts-header__actions">
            <button
              type="button"
              className="acc-action-btn acc-action-btn--secondary"
              onClick={() => onNavigate && onNavigate("account-requests")}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
              <span>Track Requests</span>
            </button>

            <button
              type="button"
              className="acc-action-btn acc-action-btn--primary"
              onClick={() => onNavigate && onNavigate("account-opening")}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="16" height="16">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>Apply for New Account</span>
            </button>
          </div>
        </section>

        {/* Aggregated Portfolio Card */}
        <section className="portfolio-summary-card">
          <div className="portfolio-summary-card__left">
            <span className="portfolio-badge">Total Net Portfolio</span>
            <div className="portfolio-balance">{formatCurrency(totalAggregatedBalance)}</div>
            <p className="portfolio-sub">
              Aggregated across {accounts.length} active account{accounts.length > 1 ? "s" : ""} under authoritative double-entry reconciliation.
            </p>
          </div>

          <div className="portfolio-summary-card__right">
            <div className="primary-pill">
              <span className="primary-pill__label">PRIMARY ACCOUNT</span>
              <span className="primary-pill__value">{primaryAccount?.nickname || primaryAccount?.accountType || "Savings"}</span>
              <span className="primary-pill__num">{primaryAccount?.maskedAccountNumber || "•••• 7145"}</span>
            </div>
          </div>
        </section>

        {/* Accounts Grid */}
        <section className="accounts-list-section">
          <div className="accounts-list-header">
            <h2 className="section-title">Your Accounts ({accounts.length})</h2>
            <span className="data-source-tag">Source: {dataSource}</span>
          </div>

          {isLoading ? (
            <div className="accounts-loading">
              <div className="spinner" />
              <p>Fetching authoritative account portfolios...</p>
            </div>
          ) : accounts.length > 0 ? (
            <div className="accounts-grid">
              {accounts.map((acc) => {
                const accId = acc._id || acc.id || acc.accountNumber;
                const isClosed = acc.accountStatus === "Closed";
                const currentBal = Number(acc.availableBalance !== undefined ? acc.availableBalance : acc.balance) || 0;

                return (
                  <div
                    key={accId}
                    className={`account-card ${acc.isPrimary ? "account-card--primary" : ""} ${isClosed ? "account-card--closed" : ""}`}
                  >
                    <div className="account-card__top">
                      <div className="account-type-wrap">
                        <span className="account-card__type">{acc.accountType}</span>
                        {acc.isPrimary && (
                          <span className="primary-tag">
                            <svg viewBox="0 0 24 24" fill="currentColor" width="12" height="12">
                              <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                            </svg>
                            Primary
                          </span>
                        )}
                      </div>

                      <span className={`status-badge status-badge--${(acc.accountStatus || "active").toLowerCase()}`}>
                        {acc.accountStatus || "Active"}
                      </span>
                    </div>

                    <div className="account-card__nickname">
                      {acc.nickname || `${acc.accountType.split(" ")[0]} Portfolio`}
                    </div>

                    <div className="account-card__balance-block">
                      <span className="balance-label">Available Balance</span>
                      <div className="balance-amount">{formatCurrency(currentBal)}</div>
                    </div>

                    <div className="account-card__metadata">
                      <div className="meta-row">
                        <span className="meta-label">Account No:</span>
                        <span className="meta-value font-mono">{acc.maskedAccountNumber || `•••• ${acc.accountNumber?.slice(-4)}`}</span>
                      </div>
                      <div className="meta-row">
                        <span className="meta-label">IFSC Code:</span>
                        <span className="meta-value font-mono">{acc.ifsc || "NXBK0001001"}</span>
                      </div>
                      <div className="meta-row">
                        <span className="meta-label">Branch:</span>
                        <span className="meta-value" title={acc.branchName}>{acc.branchCode || "NXBK-DEL-01"}</span>
                      </div>
                      <div className="meta-row">
                        <span className="meta-label">Opened:</span>
                        <span className="meta-value">
                          {acc.createdAt ? new Date(acc.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Jan 2026"}
                        </span>
                      </div>
                    </div>

                    <div className="account-card__actions">
                      <button
                        type="button"
                        className="card-btn card-btn--primary"
                        onClick={() => onNavigate && onNavigate(`accounts/${accId}`)}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                          <circle cx="12" cy="12" r="10" />
                          <line x1="12" y1="16" x2="12" y2="12" />
                          <line x1="12" y1="8" x2="12.01" y2="8" />
                        </svg>
                        <span>Account Details</span>
                      </button>

                      <button
                        type="button"
                        className="card-btn card-btn--secondary"
                        onClick={() => onNavigate && onNavigate(`statements?accountId=${accId}`)}
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                        </svg>
                        <span>Statement</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="empty-accounts-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                <rect x="2" y="5" width="20" height="14" rx="2" />
                <line x1="2" y1="10" x2="22" y2="10" />
              </svg>
              <h3>No Bank Accounts Found</h3>
              <p>Apply for a new account or sign in to verify your portfolio.</p>
              <button
                type="button"
                className="acc-action-btn acc-action-btn--primary"
                onClick={() => onNavigate && onNavigate("account-opening")}
              >
                Apply for Account
              </button>
            </div>
          )}
        </section>

        {/* Regulatory & Feature Information Footer */}
        <section className="accounts-info-banner">
          <div className="info-icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
          </div>
          <div className="info-text">
            <h4>Enterprise Architecture &amp; Security Compliance</h4>
            <p>
              NexBank isolates account ownership strictly by authenticated customer session. Transfer limits, account preferences, and closure requests are enforced through atomic database operations under educational simulation standards.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}

export default AccountsDashboardPage;
