import React, { useState, useEffect } from "react";
import DataSourceBadge from "../Dashboard/components/DataSourceBadge";
import {
  fetchCards,
  issueCard,
  updateCardSettings,
  toggleCardFreeze,
  blockCardPermanently,
  reportCardSecurity,
  simulateCardTransaction,
  fetchCardTransactions
} from "../../services/cardService";
import { fetchAccounts } from "../../services/accountService";
import { formatCurrency, getAuthoritativeBalance } from "../../services/dashboardService";
import { useNotification } from "../../context/NotificationContext";
import "./Cards.css";

export function CardsPage({ user, onNavigate, onLogout }) {
  const { showToast: showGlobalToast } = useNotification();
  const [cards, setCards] = useState([]);
  const [selectedCardId, setSelectedCardId] = useState(null);
  const [dataSource, setDataSource] = useState("Loading...");
  const [isLoading, setIsLoading] = useState(true);
  const [showDetails, setShowDetails] = useState(false);
  const [showBalance, setShowBalance] = useState(true);
  const [activeTab, setActiveTab] = useState("controls"); // 'controls' | 'security' | 'transactions' | 'simulator'
  const [toastMessage, setToastMessage] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  const [accountBalance, setAccountBalance] = useState(null);
  const [isBalanceLoading, setIsBalanceLoading] = useState(true);
  const [balanceError, setBalanceError] = useState(null);

  // User accounts for card association
  const [accounts, setAccounts] = useState([]);

  // Card specific transactions
  const [cardTransactions, setCardTransactions] = useState([]);
  const [isTxsLoading, setIsTxsLoading] = useState(false);

  // Modals state
  const [isIssueModalOpen, setIsIssueModalOpen] = useState(false);
  const [issueForm, setIssueForm] = useState({
    cardType: "Visa Infinite Virtual",
    nickname: "Secondary Virtual Card",
    network: "Visa",
    accountNumber: "NB8577145",
    isVirtual: true
  });
  const [isIssuing, setIsIssuing] = useState(false);

  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [blockReason, setBlockReason] = useState("Lost / Stolen");
  const [blockConfirmText, setBlockConfirmText] = useState("");
  const [isBlocking, setIsBlocking] = useState(false);

  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportType, setReportType] = useState("Suspicious Activity");
  const [reportDescription, setReportDescription] = useState("");
  const [isReporting, setIsReporting] = useState(false);

  // Limits editing state
  const [limitsForm, setLimitsForm] = useState({
    onlineLimit: 75000,
    contactlessLimit: 5000,
    atmLimit: 25000,
    posLimit: 50000,
    dailyLimit: 100000
  });

  // Channels state
  const [channelsForm, setChannelsForm] = useState({
    onlineTransactionsEnabled: true,
    contactlessEnabled: true,
    atmWithdrawalsEnabled: true,
    posTransactionsEnabled: true,
    internationalEnabled: false
  });

  // Transaction Simulator state
  const [simForm, setSimForm] = useState({
    amount: "1500",
    channel: "Online",
    merchant: "Amazon Cloud Services",
    category: "Shopping"
  });
  const [simResult, setSimResult] = useState(null);
  const [isSimulating, setIsSimulating] = useState(false);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 5000);
  };

  useEffect(() => {
    loadAllCards();
    loadAccountsList();
    loadBalance();

    const handleTxUpdate = () => {
      loadBalance();
    };

    window.addEventListener("nexbank_transaction_updated", handleTxUpdate);
    return () => {
      window.removeEventListener("nexbank_transaction_updated", handleTxUpdate);
    };
  }, [user]);

  const loadAllCards = async () => {
    setIsLoading(true);
    try {
      const res = await fetchCards();
      const cardList = res.cards || (res.card ? [res.card] : []);
      setCards(cardList);
      setDataSource(res.source);

      // Select initial active card
      if (cardList.length > 0) {
        const primary = cardList.find((c) => c.isPrimary) || cardList[0];
        const initialId = primary._id || primary.id;
        setSelectedCardId(initialId);
        populateCardForms(primary);
        loadTransactionsForCard(initialId);
      }
    } catch (err) {
      console.error("Failed to load cards:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadAccountsList = async () => {
    try {
      const res = await fetchAccounts();
      if (res && res.accounts) {
        setAccounts(res.accounts);
        if (res.accounts.length > 0 && !issueForm.accountNumber) {
          setIssueForm((prev) => ({ ...prev, accountNumber: res.accounts[0].accountNumber }));
        }
      }
    } catch (err) {
      console.warn("Failed to fetch customer accounts for cards:", err);
    }
  };

  const loadBalance = async () => {
    setIsBalanceLoading(true);
    setBalanceError(null);
    try {
      const base = user?.balance !== undefined ? user.balance : 84250.75;
      const res = await getAuthoritativeBalance(base);
      setAccountBalance(res.availableBalance);
    } catch (err) {
      console.error("Failed to load balance:", err);
      setBalanceError("Unable to retrieve balance");
    } finally {
      setIsBalanceLoading(false);
    }
  };

  const loadTransactionsForCard = async (cardId) => {
    setIsTxsLoading(true);
    try {
      const txs = await fetchCardTransactions(cardId);
      setCardTransactions(txs);
    } catch (err) {
      console.warn("Card transactions load error:", err);
    } finally {
      setIsTxsLoading(false);
    }
  };

  const populateCardForms = (card) => {
    if (!card) return;
    setLimitsForm({
      onlineLimit: card.limits?.onlineLimit ?? 75000,
      contactlessLimit: card.limits?.contactlessLimit ?? 5000,
      atmLimit: card.limits?.atmLimit ?? 25000,
      posLimit: card.limits?.posLimit ?? 50000,
      dailyLimit: card.limits?.dailyLimit ?? 100000
    });

    setChannelsForm({
      onlineTransactionsEnabled: card.channels?.onlineTransactionsEnabled ?? card.onlineTransactionsEnabled ?? true,
      contactlessEnabled: card.channels?.contactlessEnabled ?? card.contactlessEnabled ?? true,
      atmWithdrawalsEnabled: card.channels?.atmWithdrawalsEnabled ?? true,
      posTransactionsEnabled: card.channels?.posTransactionsEnabled ?? true,
      internationalEnabled: card.channels?.internationalEnabled ?? card.internationalEnabled ?? false
    });
  };

  const currentCard = cards.find((c) => (c._id || c.id) === selectedCardId) || cards[0];

  const handleSelectCard = (card) => {
    const id = card._id || card.id;
    setSelectedCardId(id);
    populateCardForms(card);
    setSimResult(null);
    loadTransactionsForCard(id);
  };

  // Toggle freeze/unfreeze
  const handleToggleFreeze = async () => {
    if (!currentCard) return;
    setIsUpdating(true);
    const cardId = currentCard._id || currentCard.id;
    try {
      const updated = await toggleCardFreeze(cardId);
      updateCardInState(updated);
      showToast(updated.isFrozen ? "Card temporarily frozen." : "Card unfrozen and active.");
    } catch (err) {
      showToast("Error: " + err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  // Save Limits & Channels
  const handleSaveControls = async (e) => {
    e.preventDefault();
    if (!currentCard) return;
    setIsUpdating(true);
    const cardId = currentCard._id || currentCard.id;
    try {
      const updated = await updateCardSettings(
        {
          limits: limitsForm,
          channels: channelsForm,
          nickname: currentCard.nickname
        },
        cardId
      );
      updateCardInState(updated);
      showGlobalToast({
        type: "success",
        title: "Card Security Settings Updated",
        message: `Security controls for ${updated.nickname || updated.maskedNumber || "your card"} were saved.`
      });
    } catch (err) {
      showToast("Failed to save controls: " + err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  // Channel toggle inline
  const handleChannelToggle = (channelKey) => {
    setChannelsForm((prev) => ({
      ...prev,
      [channelKey]: !prev[channelKey]
    }));
  };

  // Issue New Card
  const handleIssueCardSubmit = async (e) => {
    e.preventDefault();
    setIsIssuing(true);
    try {
      const newCard = await issueCard(issueForm);
      setCards((prev) => [...prev, newCard]);
      setSelectedCardId(newCard._id || newCard.id);
      populateCardForms(newCard);
      setIsIssueModalOpen(false);
      showToast(`New ${newCard.cardType} generated and activated successfully!`);
    } catch (err) {
      alert("Issuance error: " + err.message);
    } finally {
      setIsIssuing(false);
    }
  };

  // Permanent Block
  const handlePermanentBlockSubmit = async (e) => {
    e.preventDefault();
    if (blockConfirmText !== "PERMANENT BLOCK") {
      alert("Please type 'PERMANENT BLOCK' to confirm this irreversible security action.");
      return;
    }
    setIsBlocking(true);
    const cardId = currentCard._id || currentCard.id;
    try {
      const blocked = await blockCardPermanently(cardId, blockReason);
      updateCardInState(blocked);
      setIsBlockModalOpen(false);
      setBlockConfirmText("");
      showToast("Card permanently blocked. All future authorizations will be declined.");
    } catch (err) {
      alert("Failed to block card: " + err.message);
    } finally {
      setIsBlocking(false);
    }
  };

  // Report Security Incident
  const handleReportSecuritySubmit = async (e) => {
    e.preventDefault();
    setIsReporting(true);
    const cardId = currentCard._id || currentCard.id;
    try {
      const updated = await reportCardSecurity(cardId, {
        type: reportType,
        description: reportDescription
      });
      updateCardInState(updated);
      setIsReportModalOpen(false);
      setReportDescription("");
      showToast(`Card reported as ${reportType}. Immediate protection measures engaged.`);
    } catch (err) {
      alert("Report error: " + err.message);
    } finally {
      setIsReporting(false);
    }
  };

  // Simulate Card Transaction
  const handleSimulateTransaction = async (e) => {
    e.preventDefault();
    if (!currentCard) return;
    setIsSimulating(true);
    setSimResult(null);
    const cardId = currentCard._id || currentCard.id;

    try {
      const res = await simulateCardTransaction(cardId, {
        amount: Number(simForm.amount),
        channel: simForm.channel,
        merchant: simForm.merchant,
        category: simForm.category
      });
      setSimResult({
        success: true,
        message: res.message || "Transaction Authorized!",
        details: res.data
      });
      showToast("Transaction authorized and debited from ledger!");
      loadBalance();
      loadTransactionsForCard(cardId);
      window.dispatchEvent(new Event("nexbank_transaction_updated"));
    } catch (err) {
      setSimResult({
        success: false,
        message: err.message || "Transaction Declined."
      });
    } finally {
      setIsSimulating(false);
    }
  };

  const updateCardInState = (updatedCard) => {
    if (!updatedCard) return;
    const uId = updatedCard._id || updatedCard.id;
    setCards((prev) => prev.map((c) => ((c._id || c.id) === uId ? updatedCard : c)));
  };

  const maskedNumber = currentCard?.cardNumber
    ? showDetails
      ? currentCard.cardNumber
      : `•••• •••• •••• ${currentCard.cardNumber.slice(-4)}`
    : "•••• •••• •••• 9104";

  const maskedCvv = showDetails ? (currentCard?.cvv || "842") : "•••";

  return (
    <div className="cards-layout">
      <main className="cards-main">
        {toastMessage && <div className="cards-toast-banner">{toastMessage}</div>}

        {/* Header */}
        <div className="cards-header">
          <div>
            <div className="cards-breadcrumbs">
              <span onClick={() => onNavigate("dashboard")}>Dashboard</span> &rsaquo;{" "}
              <span className="current">Cards Hub</span>
            </div>
            <h1 className="cards-header__title">Debit &amp; Virtual Card Management</h1>
            <p className="cards-header__subtitle">
              Manage multi-card portfolios, configure channel-level transaction limits, and operate the real-time card security centre.
            </p>
          </div>

          <div className="cards-header__actions">
            <DataSourceBadge source={dataSource} />
            <button
              type="button"
              className="cards-issue-btn"
              onClick={() => setIsIssueModalOpen(true)}
              id="issue-new-card-btn"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="16" height="16">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>+ Issue New Card</span>
            </button>
          </div>
        </div>

        {/* Academic Prototype Notice */}
        <div className="cards-academic-notice">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18" className="academic-notice-icon">
            <rect x="2" y="5" width="20" height="14" rx="2" />
            <line x1="2" y1="10" x2="22" y2="10" />
          </svg>
          <span>
            <strong>Academic Portfolio Simulation:</strong> Multi-card virtual debit accounts with backend limit enforcement and fraud mitigation protocols. No real-world card network or physical magnetic stripes are involved.
          </span>
        </div>

        {/* Card Selector Pills */}
        <div className="cards-selector-bar">
          <span className="cards-selector-label">Your Cards ({cards.length}):</span>
          <div className="cards-pill-list">
            {cards.map((c) => {
              const cId = c._id || c.id;
              const isSel = cId === selectedCardId;
              const isBlk = c.status === "Blocked";
              const isFrz = c.status === "Frozen" || c.isFrozen;
              return (
                <button
                  key={cId}
                  type="button"
                  className={`card-pill ${isSel ? "card-pill--active" : ""}`}
                  onClick={() => handleSelectCard(c)}
                >
                  <span className="card-pill-network">{c.cardType?.includes("Mastercard") ? "MC" : c.cardType?.includes("RuPay") ? "RP" : "VISA"}</span>
                  <span className="card-pill-name">{c.nickname || c.cardType}</span>
                  <span className="card-pill-last4">•••• {c.cardNumber?.slice(-4)}</span>
                  {isBlk ? (
                    <span className="card-pill-badge card-pill-badge--blocked">Blocked</span>
                  ) : isFrz ? (
                    <span className="card-pill-badge card-pill-badge--frozen">Frozen</span>
                  ) : c.isPrimary ? (
                    <span className="card-pill-badge card-pill-badge--primary">Primary</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {isLoading ? (
          <div className="dashboard-loading">
            <div className="dashboard-loading__spinner" />
            <h2>Loading card details &amp; security state...</h2>
          </div>
        ) : (
          <div className="cards-content-grid">
            {/* Left: 3D Virtual Card Display & Card Activity */}
            <div className="card-display-section">
              {/* Card Container */}
              <div className="premium-card-stage">
                <div
                  className={`premium-card ${
                    currentCard?.status === "Blocked"
                      ? "premium-card--blocked"
                      : currentCard?.isFrozen
                      ? "premium-card--frozen"
                      : ""
                  }`}
                >
                  <div className="card-ambient-glow" />

                  {currentCard?.status === "Blocked" ? (
                    <div className="card-blocked-ribbon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="12" height="12">
                        <circle cx="12" cy="12" r="10" />
                        <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                      </svg>
                      <span>PERMANENTLY BLOCKED</span>
                    </div>
                  ) : currentCard?.isFrozen ? (
                    <div className="card-frozen-ribbon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="12" height="12">
                        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                        <path d="M7 11V7a5 5 0 0110 0v4" />
                      </svg>
                      <span>CARD FROZEN</span>
                    </div>
                  ) : null}

                  {/* Top row */}
                  <div className="card-top-row">
                    <div className="card-emv-chip" />
                    <div className="card-top-right">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20" className="card-contactless-icon" aria-label="Contactless payment ready">
                        <path d="M8.5 16.5a5 5 0 0 1 0-7" strokeLinecap="round" />
                        <path d="M12 19a8.5 8.5 0 0 0 0-14" strokeLinecap="round" />
                        <path d="M15.5 21.5a12 12 0 0 0 0-19" strokeLinecap="round" />
                      </svg>
                      <span className="card-brand-badge">NexBank</span>
                    </div>
                  </div>

                  {/* Card Nickname & Associated Account */}
                  <div className="card-association-tag">
                    <span>{currentCard?.nickname || "Virtual Debit Card"}</span>
                    <span className="account-tag">Acct: {currentCard?.accountNumber || "NB8577145"}</span>
                  </div>

                  {/* Number row */}
                  <div className="card-number-row">
                    <span className="card-number-text">{maskedNumber}</span>
                    <button
                      type="button"
                      className="card-eye-btn"
                      onClick={() => setShowDetails(!showDetails)}
                      title={showDetails ? "Hide card details" : "Reveal card details"}
                      aria-label={showDetails ? "Hide card details" : "Reveal card details"}
                    >
                      {showDetails ? (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                          <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19m-6.72-1.07a3 3 0 11-4.24-4.24" />
                          <line x1="1" y1="1" x2="23" y2="23" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  </div>

                  {/* Bottom row */}
                  <div className="card-bottom-row">
                    <div>
                      <span className="card-meta-label">Cardholder</span>
                      <span className="card-holder-name">{user?.name || currentCard?.cardHolder || "Demo Customer"}</span>
                    </div>

                    <div className="card-meta-group">
                      <div>
                        <span className="card-meta-label">Expires</span>
                        <span className="card-meta-val">{currentCard?.expiryDate || "08/29"}</span>
                      </div>
                      <div>
                        <span className="card-meta-label">CVV</span>
                        <span className="card-meta-val">{maskedCvv}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Balance & Mask Toggle Strip */}
              <div className="card-balance-strip">
                <div>
                  <span className="card-balance-label">Linked Account Balance</span>
                  <strong className="card-balance-value">
                    {isBalanceLoading ? (
                      <span className="card-balance-loading">Loading balance...</span>
                    ) : balanceError ? (
                      <span className="card-balance-error">{balanceError}</span>
                    ) : showBalance ? (
                      formatCurrency(accountBalance !== null ? accountBalance : (user?.balance || 84250.75))
                    ) : (
                      "••••••••"
                    )}
                  </strong>
                </div>

                <button
                  type="button"
                  className="card-toggle-balance-btn"
                  onClick={() => setShowBalance(!showBalance)}
                >
                  {showBalance ? "Hide Balance" : "Show Balance"}
                </button>
              </div>

              {/* Quick Card Status Actions */}
              <div className="card-status-actions-panel">
                <button
                  type="button"
                  className={`card-freeze-toggle-btn ${currentCard?.isFrozen ? "btn-unfreeze" : "btn-freeze"}`}
                  onClick={handleToggleFreeze}
                  disabled={isUpdating || currentCard?.status === "Blocked"}
                  title={currentCard?.status === "Blocked" ? "Blocked card cannot be unfrozen" : "Toggle lock"}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0110 0v4" />
                  </svg>
                  <span>{currentCard?.isFrozen ? "Unfreeze Card" : "Freeze Card"}</span>
                </button>

                <button
                  type="button"
                  className="card-report-incident-btn"
                  onClick={() => setIsReportModalOpen(true)}
                  disabled={currentCard?.status === "Blocked"}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                  </svg>
                  <span>Report Issue</span>
                </button>

                <button
                  type="button"
                  className="card-block-btn"
                  onClick={() => setIsBlockModalOpen(true)}
                  disabled={currentCard?.status === "Blocked"}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                  </svg>
                  <span>{currentCard?.status === "Blocked" ? "Card Blocked" : "Permanent Block"}</span>
                </button>
              </div>

              {/* Navigation to Financial Intelligence & Reports */}
              <div className="cards-cross-nav-box">
                <div className="cross-nav-item" onClick={() => onNavigate("financial-insights")}>
                  <div className="cross-nav-icon">&#128200;</div>
                  <div>
                    <h4>Financial Intelligence</h4>
                    <p>Review spending trends and automated health alerts.</p>
                  </div>
                  <span className="cross-nav-arrow">&rarr;</span>
                </div>
                <div className="cross-nav-item" onClick={() => onNavigate("recurring-payments")}>
                  <div className="cross-nav-icon">&#128260;</div>
                  <div>
                    <h4>Subscriptions &amp; Recurring</h4>
                    <p>Track automated subscriptions and upcoming reminders.</p>
                  </div>
                  <span className="cross-nav-arrow">&rarr;</span>
                </div>
                <div className="cross-nav-item" onClick={() => onNavigate("financial-reports")}>
                  <div className="cross-nav-icon">&#128196;</div>
                  <div>
                    <h4>Financial Reports</h4>
                    <p>Export authoritative monthly &amp; annual PDF/CSV reports.</p>
                  </div>
                  <span className="cross-nav-arrow">&rarr;</span>
                </div>
              </div>
            </div>

            {/* Right: Tabbed Configuration Panel */}
            <div className="card-controls-card">
              {/* Tabs */}
              <div className="cards-tab-header">
                <button
                  type="button"
                  className={`card-tab-btn ${activeTab === "controls" ? "card-tab-btn--active" : ""}`}
                  onClick={() => setActiveTab("controls")}
                >
                  Controls &amp; Limits
                </button>
                <button
                  type="button"
                  className={`card-tab-btn ${activeTab === "security" ? "card-tab-btn--active" : ""}`}
                  onClick={() => setActiveTab("security")}
                >
                  Security Centre
                </button>
                <button
                  type="button"
                  className={`card-tab-btn ${activeTab === "simulator" ? "card-tab-btn--active" : ""}`}
                  onClick={() => setActiveTab("simulator")}
                >
                  Transaction Tester
                </button>
                <button
                  type="button"
                  className={`card-tab-btn ${activeTab === "transactions" ? "card-tab-btn--active" : ""}`}
                  onClick={() => setActiveTab("transactions")}
                >
                  Card Transactions
                </button>
              </div>

              {/* TAB 1: Controls & Limits */}
              {activeTab === "controls" && (
                <form className="card-tab-pane" onSubmit={handleSaveControls}>
                  <div className="control-card-header">
                    <h3 className="control-group-header">Channel Authorizations</h3>
                    <p className="control-group-desc">
                      Enable or disable payment rails. Disabled channels are strictly rejected by the NexBank backend engine.
                    </p>
                  </div>

                  {/* Channel toggles */}
                  <div className="channel-toggles-grid">
                    <div className="channel-toggle-item">
                      <div className="channel-toggle-info">
                        <strong>Online &amp; E-commerce Transactions</strong>
                        <span>Web checkout, streaming subscriptions, digital payments</span>
                      </div>
                      <label className="switch">
                        <input
                          type="checkbox"
                          checked={channelsForm.onlineTransactionsEnabled}
                          onChange={() => handleChannelToggle("onlineTransactionsEnabled")}
                          disabled={currentCard?.status === "Blocked"}
                        />
                        <span className="slider" />
                      </label>
                    </div>

                    <div className="channel-toggle-item">
                      <div className="channel-toggle-info">
                        <strong>Contactless (Tap &amp; Pay / NFC)</strong>
                        <span>Point-of-sale tap payments up to configured limit</span>
                      </div>
                      <label className="switch">
                        <input
                          type="checkbox"
                          checked={channelsForm.contactlessEnabled}
                          onChange={() => handleChannelToggle("contactlessEnabled")}
                          disabled={currentCard?.status === "Blocked"}
                        />
                        <span className="slider" />
                      </label>
                    </div>

                    <div className="channel-toggle-item">
                      <div className="channel-toggle-info">
                        <strong>ATM Cash Withdrawals</strong>
                        <span>Automated Teller Machine cash dispersion</span>
                      </div>
                      <label className="switch">
                        <input
                          type="checkbox"
                          checked={channelsForm.atmWithdrawalsEnabled}
                          onChange={() => handleChannelToggle("atmWithdrawalsEnabled")}
                          disabled={currentCard?.status === "Blocked"}
                        />
                        <span className="slider" />
                      </label>
                    </div>

                    <div className="channel-toggle-item">
                      <div className="channel-toggle-info">
                        <strong>In-Store Point of Sale (POS)</strong>
                        <span>Physical terminal card swipe or chip insert</span>
                      </div>
                      <label className="switch">
                        <input
                          type="checkbox"
                          checked={channelsForm.posTransactionsEnabled}
                          onChange={() => handleChannelToggle("posTransactionsEnabled")}
                          disabled={currentCard?.status === "Blocked"}
                        />
                        <span className="slider" />
                      </label>
                    </div>

                    <div className="channel-toggle-item">
                      <div className="channel-toggle-info">
                        <strong>International Transactions</strong>
                        <span>Cross-border foreign currency authorizations</span>
                      </div>
                      <label className="switch">
                        <input
                          type="checkbox"
                          checked={channelsForm.internationalEnabled}
                          onChange={() => handleChannelToggle("internationalEnabled")}
                          disabled={currentCard?.status === "Blocked"}
                        />
                        <span className="slider" />
                      </label>
                    </div>
                  </div>

                  <div className="control-card-header" style={{ marginTop: "24px" }}>
                    <h3 className="control-group-header">Configurable Transaction Limits (INR)</h3>
                    <p className="control-group-desc">
                      Set maximum threshold values enforced by the core banking engine.
                    </p>
                  </div>

                  {/* Limit inputs */}
                  <div className="limits-inputs-grid">
                    <div className="limit-input-card">
                      <label>Daily Spending Limit</label>
                      <div className="limit-currency-field">
                        <span>₹</span>
                        <input
                          type="number"
                          value={limitsForm.dailyLimit}
                          onChange={(e) => setLimitsForm({ ...limitsForm, dailyLimit: Number(e.target.value) })}
                          min="1000"
                          max="500000"
                          step="1000"
                        />
                      </div>
                      <span className="limit-hint">Combined limit for all channels today</span>
                    </div>

                    <div className="limit-input-card">
                      <label>Online Per-Transaction Limit</label>
                      <div className="limit-currency-field">
                        <span>₹</span>
                        <input
                          type="number"
                          value={limitsForm.onlineLimit}
                          onChange={(e) => setLimitsForm({ ...limitsForm, onlineLimit: Number(e.target.value) })}
                          min="500"
                          max="200000"
                          step="500"
                        />
                      </div>
                      <span className="limit-hint">Max per digital e-commerce purchase</span>
                    </div>

                    <div className="limit-input-card">
                      <label>Contactless Tap Limit</label>
                      <div className="limit-currency-field">
                        <span>₹</span>
                        <input
                          type="number"
                          value={limitsForm.contactlessLimit}
                          onChange={(e) => setLimitsForm({ ...limitsForm, contactlessLimit: Number(e.target.value) })}
                          min="500"
                          max="25000"
                          step="500"
                        />
                      </div>
                      <span className="limit-hint">No-PIN contact threshold</span>
                    </div>

                    <div className="limit-input-card">
                      <label>ATM Withdrawal Limit</label>
                      <div className="limit-currency-field">
                        <span>₹</span>
                        <input
                          type="number"
                          value={limitsForm.atmLimit}
                          onChange={(e) => setLimitsForm({ ...limitsForm, atmLimit: Number(e.target.value) })}
                          min="1000"
                          max="100000"
                          step="1000"
                        />
                      </div>
                      <span className="limit-hint">Daily cash limit per calendar day</span>
                    </div>
                  </div>

                  <div className="card-save-controls-row">
                    <button
                      type="submit"
                      className="card-save-btn"
                      disabled={isUpdating || currentCard?.status === "Blocked"}
                    >
                      {isUpdating ? "Saving Changes..." : "Save Controls & Limits"}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 2: Security Centre */}
              {activeTab === "security" && (
                <div className="card-tab-pane">
                  <div className="control-card-header">
                    <h3 className="control-group-header">Card Security Centre</h3>
                    <p className="control-group-desc">
                      Monitor fraud flags, inspect incident reports, and manage emergency card states.
                    </p>
                  </div>

                  <div className="security-status-card">
                    <div className="security-status-header">
                      <div>
                        <h4>Card Protection Status</h4>
                        <span className={`status-badge status-badge--${currentCard?.status?.toLowerCase()}`}>
                          {currentCard?.status || "Active"}
                        </span>
                      </div>
                      <div className="security-shield-icon">&#128737;</div>
                    </div>
                    <p className="security-status-text">
                      {currentCard?.status === "Blocked"
                        ? `This card was permanently blocked on ${new Date(currentCard.security?.blockedAt || Date.now()).toLocaleDateString()}. Reason: ${currentCard.security?.blockReason || "Customer Request"}.`
                        : currentCard?.isFrozen
                        ? "This card is temporarily frozen. All attempted authorizations will be safely declined without impacting your credit profile."
                        : "Your card is active and monitored under simulated 24/7 rule-based fraud detection."}
                    </p>
                  </div>

                  <div className="security-incidents-section">
                    <h4>Security Incident Log</h4>
                    {(!currentCard?.security?.reports || currentCard.security.reports.length === 0) ? (
                      <div className="security-empty-state">
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="28" height="28">
                          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                        </svg>
                        <p>No suspicious incidents or fraud alerts have been recorded for this card.</p>
                      </div>
                    ) : (
                      <div className="security-reports-list">
                        {currentCard.security.reports.map((rep, idx) => (
                          <div key={idx} className="security-report-item">
                            <div>
                              <strong>{rep.type}</strong>
                              <p>{rep.description || "Report logged by authenticated customer."}</p>
                              <span className="report-time">
                                {new Date(rep.reportedAt).toLocaleString()}
                              </span>
                            </div>
                            <span className="report-status-badge">{rep.status}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: Transaction Tester / Simulator */}
              {activeTab === "simulator" && (
                <div className="card-tab-pane">
                  <div className="control-card-header">
                    <h3 className="control-group-header">Interactive Authorization Simulator</h3>
                    <p className="control-group-desc">
                      Simulate a real-time card swipe or digital checkout. Tests backend limit enforcement, channel blocks, and balance deductions live!
                    </p>
                  </div>

                  <form className="simulator-form" onSubmit={handleSimulateTransaction}>
                    <div className="sim-field-row">
                      <div className="sim-field">
                        <label>Transaction Amount (₹)</label>
                        <input
                          type="number"
                          value={simForm.amount}
                          onChange={(e) => setSimForm({ ...simForm, amount: e.target.value })}
                          min="1"
                          required
                        />
                      </div>

                      <div className="sim-field">
                        <label>Payment Channel</label>
                        <select
                          value={simForm.channel}
                          onChange={(e) => setSimForm({ ...simForm, channel: e.target.value })}
                        >
                          <option value="Online">Online / E-Commerce</option>
                          <option value="Contactless">Contactless (Tap &amp; Pay)</option>
                          <option value="POS">In-Store POS</option>
                          <option value="ATM">ATM Withdrawal</option>
                        </select>
                      </div>
                    </div>

                    <div className="sim-field-row">
                      <div className="sim-field">
                        <label>Simulated Merchant</label>
                        <input
                          type="text"
                          value={simForm.merchant}
                          onChange={(e) => setSimForm({ ...simForm, merchant: e.target.value })}
                          required
                        />
                      </div>

                      <div className="sim-field">
                        <label>Category</label>
                        <select
                          value={simForm.category}
                          onChange={(e) => setSimForm({ ...simForm, category: e.target.value })}
                        >
                          <option value="Shopping">Shopping</option>
                          <option value="Food & Dining">Food &amp; Dining</option>
                          <option value="Entertainment">Entertainment</option>
                          <option value="Travel">Travel</option>
                          <option value="Utilities">Utilities</option>
                        </select>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="sim-submit-btn"
                      disabled={isSimulating}
                    >
                      {isSimulating ? "Authorizing via Core Engine..." : "Submit Authorization Test"}
                    </button>
                  </form>

                  {/* Simulator Result Output */}
                  {simResult && (
                    <div className={`sim-result-box ${simResult.success ? "sim-result--success" : "sim-result--declined"}`}>
                      <div className="sim-result-header">
                        <span className="sim-result-icon">{simResult.success ? "&#10004;" : "&#10006;"}</span>
                        <strong>{simResult.success ? "TRANSACTION APPROVED" : "TRANSACTION DECLINED"}</strong>
                      </div>
                      <p className="sim-result-message">{simResult.message}</p>
                      {simResult.details?.transaction && (
                        <div className="sim-result-details">
                          <span>Ref: {simResult.details.transaction.transactionId}</span>
                          <span>Debited: ₹{simResult.details.transaction.amount}</span>
                          <span>Remaining Balance: ₹{simResult.details.remainingBalance}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: Card Transactions */}
              {activeTab === "transactions" && (
                <div className="card-tab-pane">
                  <div className="control-card-header">
                    <h3 className="control-group-header">Card Ledger History</h3>
                    <p className="control-group-desc">
                      Transactions executed via this specific card ending in {currentCard?.cardNumber?.slice(-4)}.
                    </p>
                  </div>

                  {isTxsLoading ? (
                    <div className="tab-loading-spinner">Loading card transactions...</div>
                  ) : cardTransactions.length === 0 ? (
                    <div className="security-empty-state">
                      <p>No card transactions recorded yet. Use the Transaction Tester tab to simulate a charge!</p>
                    </div>
                  ) : (
                    <div className="card-transactions-table-wrapper">
                      <table className="card-txs-table">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Description</th>
                            <th>Channel</th>
                            <th>Amount</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {cardTransactions.map((tx) => (
                            <tr key={tx._id || tx.id}>
                              <td>{new Date(tx.date || tx.createdAt).toLocaleDateString()}</td>
                              <td>{tx.title}</td>
                              <td><span className="channel-badge">{tx.channel || "Debit Card"}</span></td>
                              <td className="tx-amount-debit">-₹{Number(tx.amount).toLocaleString("en-IN")}</td>
                              <td><span className="tx-status-pill">{tx.status || "Completed"}</span></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODAL 1: Issue New Card */}
        {isIssueModalOpen && (
          <div className="cards-modal-overlay">
            <div className="cards-modal">
              <div className="cards-modal-header">
                <h3>Issue New Debit Card</h3>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setIsIssueModalOpen(false)}
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handleIssueCardSubmit} className="cards-modal-form">
                <div className="form-group">
                  <label>Card Type &amp; Network</label>
                  <select
                    value={issueForm.cardType}
                    onChange={(e) => {
                      const ct = e.target.value;
                      const net = ct.includes("Mastercard") ? "Mastercard" : ct.includes("RuPay") ? "RuPay" : "Visa";
                      setIssueForm({ ...issueForm, cardType: ct, network: net });
                    }}
                  >
                    <option value="Visa Infinite Virtual">Visa Infinite Virtual (Instant)</option>
                    <option value="Mastercard Platinum Debit">Mastercard Platinum Debit</option>
                    <option value="RuPay Select Debit">RuPay Select Domestic Debit</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Card Nickname / Purpose</label>
                  <input
                    type="text"
                    value={issueForm.nickname}
                    onChange={(e) => setIssueForm({ ...issueForm, nickname: e.target.value })}
                    placeholder="e.g. Shopping Virtual Card, Travel Expense"
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Associated Customer Account</label>
                  <select
                    value={issueForm.accountNumber}
                    onChange={(e) => setIssueForm({ ...issueForm, accountNumber: e.target.value })}
                  >
                    {accounts.length > 0 ? (
                      accounts.map((acc) => (
                        <option key={acc._id} value={acc.accountNumber}>
                          {acc.accountNumber} — {acc.accountType} (₹{acc.balance})
                        </option>
                      ))
                    ) : (
                      <option value="NB8577145">NB8577145 (Primary Checking)</option>
                    )}
                  </select>
                </div>

                <div className="modal-disclaimer-box">
                  <strong>Simulated Provisioning:</strong> Virtual cards are provisioned instantly with simulated CVV and 16-digit credentials. No physical plastics are dispatched.
                </div>

                <div className="modal-actions-row">
                  <button
                    type="button"
                    className="modal-cancel-btn"
                    onClick={() => setIsIssueModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="modal-confirm-btn" disabled={isIssuing}>
                    {isIssuing ? "Provisioning..." : "Activate & Issue Card"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL 2: Permanent Block */}
        {isBlockModalOpen && (
          <div className="cards-modal-overlay">
            <div className="cards-modal cards-modal--danger">
              <div className="cards-modal-header">
                <h3>Permanent Card Block Confirmation</h3>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setIsBlockModalOpen(false)}
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handlePermanentBlockSubmit} className="cards-modal-form">
                <div className="modal-warning-alert">
                  <strong>Warning:</strong> Permanent card blocking is IRREVERSIBLE. Once blocked, this card cannot be unfrozen or used for transactions ever again.
                </div>

                <div className="form-group">
                  <label>Reason for Permanent Block</label>
                  <select value={blockReason} onChange={(e) => setBlockReason(e.target.value)}>
                    <option value="Lost / Stolen">Card Lost or Stolen</option>
                    <option value="Suspected Compromise">Suspected Fraud or Data Compromise</option>
                    <option value="No Longer Needed">Card No Longer Needed</option>
                    <option value="Damaged / Replaced">Card Damaged / Replacement Needed</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Type &apos;PERMANENT BLOCK&apos; to confirm:</label>
                  <input
                    type="text"
                    value={blockConfirmText}
                    onChange={(e) => setBlockConfirmText(e.target.value)}
                    placeholder="PERMANENT BLOCK"
                    required
                  />
                </div>

                <div className="modal-actions-row">
                  <button
                    type="button"
                    className="modal-cancel-btn"
                    onClick={() => setIsBlockModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="modal-danger-btn"
                    disabled={isBlocking || blockConfirmText !== "PERMANENT BLOCK"}
                  >
                    {isBlocking ? "Blocking..." : "Permanently Block Card"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL 3: Report Incident */}
        {isReportModalOpen && (
          <div className="cards-modal-overlay">
            <div className="cards-modal">
              <div className="cards-modal-header">
                <h3>Report Card Security Issue</h3>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setIsReportModalOpen(false)}
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handleReportSecuritySubmit} className="cards-modal-form">
                <div className="form-group">
                  <label>Incident Classification</label>
                  <select value={reportType} onChange={(e) => setReportType(e.target.value)}>
                    <option value="Suspicious Activity">Suspicious Transaction / Activity</option>
                    <option value="Lost">Card Lost (Auto-Blocks Card)</option>
                    <option value="Stolen">Card Stolen (Auto-Blocks Card)</option>
                    <option value="Card Damage">Card Damaged / Skimming Feared</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Incident Details / Notes</label>
                  <textarea
                    rows="3"
                    value={reportDescription}
                    onChange={(e) => setReportDescription(e.target.value)}
                    placeholder="Describe unverified charges or circumstances..."
                    required
                  />
                </div>

                <div className="modal-actions-row">
                  <button
                    type="button"
                    className="modal-cancel-btn"
                    onClick={() => setIsReportModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="modal-confirm-btn" disabled={isReporting}>
                    {isReporting ? "Filing Report..." : "Submit Incident Report"}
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

export default CardsPage;
