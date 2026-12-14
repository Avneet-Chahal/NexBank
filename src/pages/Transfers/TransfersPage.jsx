import React, { useState, useEffect, useRef } from "react";
import {
  fetchBeneficiaries,
  addBeneficiary,
  deleteBeneficiary,
  requestTransferOtp,
  executeTransfer,
  fetchTransferHistory
} from "../../services/transferService";
import { fetchAccounts } from "../../services/accountService";
import {
  fetchCards,
  getSelectedCardId,
  SELECTED_CARD_CHANGED_EVENT
} from "../../services/cardService";
import { formatCurrency } from "../../services/dashboardService";
import { useNotification } from "../../context/NotificationContext";
import "./Transfers.css";

export function TransfersPage({ onNavigate, onLogout }) {
  const { showToast: showGlobalToast } = useNotification();
  const [activeTab, setActiveTab] = useState("send"); // 'send' | 'beneficiaries' | 'history'
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [sourceAccounts, setSourceAccounts] = useState([]);
  const [selectedSourceAccountId, setSelectedSourceAccountId] = useState("");
  const [sourceAccountError, setSourceAccountError] = useState("");
  const [dataSource, setDataSource] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState("");
  const [selectedCardId, setSelectedCardId] = useState(getSelectedCardId);
  const [selectedCardIsPrimary, setSelectedCardIsPrimary] = useState(true);
  const selectedCardRef = useRef(null);

  // Send Money Form State
  const [transferMode, setTransferMode] = useState("beneficiary"); // 'beneficiary' | 'quick'
  const [selectedBenId, setSelectedBenId] = useState("");
  const [quickForm, setQuickForm] = useState({
    recipientName: "",
    accountNumber: "",
    confirmAccountNumber: "",
    ifsc: "NXBK0001001",
    bankName: "NexBank"
  });
  const [amount, setAmount] = useState("");
  const [transferType, setTransferType] = useState("Internal");
  const [remarks, setRemarks] = useState("");
  const [sendError, setSendError] = useState("");

  // OTP Modal State
  const [isOtpModalOpen, setIsOtpModalOpen] = useState(false);
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [otpInput, setOtpInput] = useState("");
  const [otpError, setOtpError] = useState("");
  const [isExecuting, setIsExecuting] = useState(false);

  // Success Receipt State
  const [completedTransfer, setCompletedTransfer] = useState(null);

  // Add Beneficiary Modal State
  const [isAddBenModalOpen, setIsAddBenModalOpen] = useState(false);
  const [newBenForm, setNewBenForm] = useState({
    name: "",
    bankName: "NexBank",
    accountNumber: "",
    confirmAccountNumber: "",
    ifsc: "NXBK0001001",
    accountType: "Savings",
    nickname: "",
    dailyLimit: "50000"
  });
  const [benError, setBenError] = useState("");
  const [isSavingBen, setIsSavingBen] = useState(false);

  // Load initial data
  useEffect(() => {
    loadAllData();
  }, []);

  useEffect(() => {
    const handleCardChange = () => loadAllData();
    window.addEventListener(SELECTED_CARD_CHANGED_EVENT, handleCardChange);
    return () => window.removeEventListener(SELECTED_CARD_CHANGED_EVENT, handleCardChange);
  }, []);

  const selectedSourceAccount = sourceAccounts.find((account) =>
    String(account._id || account.id) === String(selectedSourceAccountId)
  );
  const availableBalance = Number(selectedSourceAccount?.availableBalance ?? 0);

  const updateSourceAccounts = (accounts, isPrimaryCard = selectedCardIsPrimary) => {
    const activeAccounts = (accounts || []).filter(
      (account) =>
        account.accountStatus === "Active" &&
        account.availableBalance !== undefined &&
        account.availableBalance !== null &&
        Number.isFinite(Number(account.availableBalance))
    );
    const card = selectedCardRef.current;
    const scopedAccounts = !isPrimaryCard
      ? activeAccounts.filter((account) =>
          (card?.account && String(account._id || account.id) === String(card.account)) ||
          (card?.accountNumber && account.accountNumber === card.accountNumber)
        )
      : activeAccounts;
    setSourceAccounts(scopedAccounts.map((account) => ({
      ...account,
      availableBalance: isPrimaryCard
        ? Number(account.availableBalance)
        : Number(account.balance)
    })));
    setSelectedSourceAccountId((currentId) => {
      if (scopedAccounts.some((account) =>
        String(account._id || account.id) === String(currentId)
      )) {
        return currentId;
      }
      const defaultAccount = isPrimaryCard
        ? scopedAccounts.find((account) => account.isPrimary) || scopedAccounts[0]
        : scopedAccounts[0];
      return String(defaultAccount?._id || defaultAccount?.id || "");
    });
    return scopedAccounts.length;
  };

  const loadAllData = async () => {
    setIsLoading(true);
    let isPrimary = true;
    try {
      const [bensRes, cardsRes] = await Promise.all([
        fetchBeneficiaries(),
        fetchCards()
      ]);

      setBeneficiaries(bensRes.beneficiaries || []);
      const storedCardId = getSelectedCardId();
      const availableCards = cardsRes.cards || [];
      const selectedCard =
        availableCards.find((card) => String(card._id || card.id || "") === storedCardId) ||
        availableCards.find((card) => card.isPrimary) ||
        availableCards[0] ||
        null;
      const activeCardId = String(selectedCard?._id || selectedCard?.id || "");
      isPrimary = Boolean(selectedCard?.isPrimary);
      selectedCardRef.current = selectedCard;
      setSelectedCardId(activeCardId);
      setSelectedCardIsPrimary(isPrimary);
      const selectedHistory = await fetchTransferHistory(activeCardId, isPrimary);
      setTransfers(selectedHistory.transfers || []);
      setDataSource(bensRes.source || "Database");
    } catch (err) {
      console.error("Transfers page data loading error:", err);
    } finally {
      setIsLoading(false);
    }

    try {
      const accountsRes = await fetchAccounts({ requireBackend: true });
      const sourceCount = updateSourceAccounts(accountsRes.accounts, isPrimary);
      setSourceAccountError(!isPrimary && sourceCount === 0
        ? "No active source account is linked to this secondary card. Transfers are disabled to protect other accounts."
        : "");
    } catch (err) {
      updateSourceAccounts([]);
      setSourceAccountError(err.message || "Unable to load authoritative account balances.");
      console.error("Transfers account loading error:", err);
    }
  };

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4500);
  };

  // Helper to check if a beneficiary is currently in security cooling period
  const isCoolingActive = (coolingUntil) => {
    if (!coolingUntil) return false;
    return new Date(coolingUntil).getTime() > Date.now();
  };

  // Switch to send tab with a pre-selected beneficiary
  const handleQuickPayBeneficiary = (ben) => {
    setTransferMode("beneficiary");
    setSelectedBenId(ben._id || ben.id);
    setActiveTab("send");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Open OTP prompt
  const handleInitiateTransfer = async (e) => {
    e.preventDefault();
    setSendError("");

    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setSendError("Please enter a valid transfer amount.");
      return;
    }

    if (!selectedSourceAccount) {
      setSendError("Select an active source account before initiating a transfer.");
      return;
    }

    if (numAmount > availableBalance) {
      setSendError(`Insufficient funds. Your available balance is ${formatCurrency(availableBalance)}.`);
      return;
    }

    let destAccount = "";
    let destName = "";
    let destBank = "NexBank";
    let destIfsc = "NXBK0001001";

    if (transferMode === "beneficiary") {
      const ben = beneficiaries.find((b) => (b._id || b.id) === selectedBenId);
      if (!ben) {
        setSendError("Please choose a registered beneficiary payee.");
        return;
      }
      destAccount = ben.accountNumber;
      destName = ben.name;
      destBank = ben.bankName;
      destIfsc = ben.ifsc;

      if (ben.dailyLimit && numAmount > ben.dailyLimit) {
        setSendError(`Transfer amount exceeds payee daily limit of ${formatCurrency(ben.dailyLimit)}.`);
        return;
      }
    } else {
      if (!quickForm.recipientName.trim()) {
        setSendError("Recipient name is required.");
        return;
      }
      if (!quickForm.accountNumber.trim()) {
        setSendError("Account number is required.");
        return;
      }
      if (quickForm.accountNumber !== quickForm.confirmAccountNumber) {
        setSendError("Account numbers do not match. Please verify.");
        return;
      }
      destAccount = quickForm.accountNumber.trim();
      destName = quickForm.recipientName.trim();
      destBank = quickForm.bankName.trim();
      destIfsc = quickForm.ifsc.trim().toUpperCase();
    }

    // Request educational OTP
    try {
      const otpRes = await requestTransferOtp();
      setGeneratedOtp(otpRes.simulatedOtp || "123456");
      setOtpInput("");
      setOtpError("");
      setIsOtpModalOpen(true);
    } catch (err) {
      setSendError("Could not generate verification OTP. Please try again.");
    }
  };

  // Final confirmation and execution
  const handleConfirmTransfer = async () => {
    if (!otpInput.trim()) {
      setOtpError("Please enter the 6-digit authorization code.");
      return;
    }

    if (!selectedSourceAccount || Number(amount) > availableBalance) {
      setOtpError("The selected account's available balance is not sufficient for this transfer.");
      return;
    }

    setIsExecuting(true);
    setOtpError("");

    let destAccount = "";
    let destName = "";
    let destBank = "NexBank";
    let destIfsc = "NXBK0001001";

    if (transferMode === "beneficiary") {
      const ben = beneficiaries.find((b) => (b._id || b.id) === selectedBenId);
      destAccount = ben.accountNumber;
      destName = ben.name;
      destBank = ben.bankName;
      destIfsc = ben.ifsc;
    } else {
      destAccount = quickForm.accountNumber.trim();
      destName = quickForm.recipientName.trim();
      destBank = quickForm.bankName.trim();
      destIfsc = quickForm.ifsc.trim().toUpperCase();
    }

    try {
      const payload = {
        sourceAccountId: selectedSourceAccount._id || selectedSourceAccount.id,
        cardId: selectedCardId,
        sourceAccount: selectedSourceAccount.accountNumber,
        destinationAccount: destAccount,
        recipientName: destName,
        bankName: destBank,
        ifsc: destIfsc,
        amount: Number(amount),
        type: destBank.toLowerCase().includes("nexbank") ? "Internal" : transferType,
        remarks: remarks.trim() || "Fund Transfer",
        otp: otpInput.trim(),
        idempotencyKey: `TRF-IDEMP-${Date.now()}`
      };

      const result = await executeTransfer(payload);
      setIsOtpModalOpen(false);
      setCompletedTransfer(result.data);
      setAmount("");
      setRemarks("");
      setSourceAccounts((accounts) => accounts.map((account) =>
        String(account._id || account.id) === String(payload.sourceAccountId)
          ? {
            ...account,
            availableBalance: Number(result.data.newBalance),
            ledgerBalance: Number(result.data.newBalance)
          }
          : account
      ));

      try {
        const accountsRes = await fetchAccounts({ requireBackend: true });
        updateSourceAccounts(accountsRes.accounts);
        setSourceAccountError("");
      } catch (refreshError) {
        setSourceAccountError("Transfer succeeded, but the latest account balance could not be refreshed.");
        console.error("Transfers account refresh error:", refreshError);
      }
      try {
        const transfersRes = await fetchTransferHistory();
        setTransfers(transfersRes.transfers || []);
      } catch (historyError) {
        console.error("Transfers history refresh error:", historyError);
      }
      showGlobalToast({
        type: "success",
        title: "Fund Transfer Completed",
        message: `${formatCurrency(Number(amount))} was transferred successfully.`
      });
    } catch (err) {
      setOtpError(err.message || "Failed to process transfer. Please verify OTP.");
    } finally {
      setIsExecuting(false);
    }
  };

  // Add Beneficiary Handler
  const handleSaveBeneficiary = async (e) => {
    e.preventDefault();
    setBenError("");

    if (!newBenForm.name.trim()) {
      setBenError("Beneficiary legal name is required.");
      return;
    }
    if (!newBenForm.accountNumber.trim()) {
      setBenError("Account number is required.");
      return;
    }
    if (newBenForm.accountNumber !== newBenForm.confirmAccountNumber) {
      setBenError("Account numbers do not match.");
      return;
    }

    setIsSavingBen(true);
    try {
      const payload = {
        name: newBenForm.name.trim(),
        bankName: newBenForm.bankName.trim(),
        accountNumber: newBenForm.accountNumber.trim(),
        confirmAccountNumber: newBenForm.confirmAccountNumber.trim(),
        ifsc: newBenForm.ifsc.trim().toUpperCase(),
        accountType: newBenForm.accountType,
        nickname: newBenForm.nickname.trim() || newBenForm.name.trim(),
        dailyLimit: Number(newBenForm.dailyLimit) || 50000
      };

      await addBeneficiary(payload);
      setIsAddBenModalOpen(false);
      setNewBenForm({
        name: "",
        bankName: "NexBank",
        accountNumber: "",
        confirmAccountNumber: "",
        ifsc: "NXBK0001001",
        accountType: "Savings",
        nickname: "",
        dailyLimit: "50000"
      });

      const bensRes = await fetchBeneficiaries();
      setBeneficiaries(bensRes.beneficiaries || []);
      showToast("Payee added successfully. 30-minute security cooling period active.");
    } catch (err) {
      setBenError(err.message || "Failed to add beneficiary.");
    } finally {
      setIsSavingBen(false);
    }
  };

  // Delete Beneficiary Handler
  const handleDeleteBeneficiary = async (id, name) => {
    if (!window.confirm(`Are you sure you want to remove ${name} from your payees?`)) {
      return;
    }

    try {
      await deleteBeneficiary(id);
      setBeneficiaries((prev) => prev.filter((b) => b._id !== id && b.id !== id));
      if (selectedBenId === id) setSelectedBenId("");
      showToast(`${name} removed from payees.`);
    } catch (err) {
      showToast("Failed to delete payee.");
    }
  };

  return (
    <div className="transfers-layout">
      <main className="transfers-main">
        {toastMessage && (
          <div className="transfers-toast" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Page Header */}
        <section className="transfers-header">
          <div>
            <h1 className="transfers-header__title">Fund Transfers &amp; Payees</h1>
            <p className="transfers-header__subtitle">
              Instant double-entry transfers, automated UTR verification, and managed beneficiaries.
            </p>
          </div>

          <div className="transfers-header__balance-badge">
            <span className="balance-label">Available Balance</span>
            <span className="balance-value">{formatCurrency(availableBalance)}</span>
            {selectedSourceAccount && (
              <span className="balance-account-label">
                {selectedSourceAccount.nickname || selectedSourceAccount.accountType} ···· {String(selectedSourceAccount.accountNumber || "").slice(-4)}
              </span>
            )}
          </div>
        </section>

        {/* Tab Navigation */}
        <nav className="transfers-tabs" aria-label="Transfer feature tabs">
          <button
            type="button"
            className={`transfers-tab-btn ${activeTab === "send" ? "transfers-tab-btn--active" : ""}`}
            onClick={() => setActiveTab("send")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
            <span>Send Money</span>
          </button>

          <button
            type="button"
            className={`transfers-tab-btn ${activeTab === "beneficiaries" ? "transfers-tab-btn--active" : ""}`}
            onClick={() => setActiveTab("beneficiaries")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            <span>Registered Payees ({beneficiaries.length})</span>
          </button>

          <button
            type="button"
            className={`transfers-tab-btn ${activeTab === "history" ? "transfers-tab-btn--active" : ""}`}
            onClick={() => setActiveTab("history")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span>Transfer History</span>
          </button>
        </nav>

        {/* =========================================================================
            TAB 1: SEND MONEY
            ========================================================================= */}
        {activeTab === "send" && (
          <div className="transfers-send-grid">
            {/* Transfer Form Card */}
            <div className="transfers-card">
              <div className="transfers-card__header">
                <div>
                  <h2 className="transfers-card__title">Initiate Transfer</h2>
                  <p className="transfers-card__desc">Execute instant zero-fee NexBank or external RTGS/IMPS transfer.</p>
                </div>
                <div className="transfers-mode-switch">
                  <button
                    type="button"
                    className={`mode-btn ${transferMode === "beneficiary" ? "mode-btn--active" : ""}`}
                    onClick={() => { setTransferMode("beneficiary"); setSendError(""); }}
                  >
                    Saved Payee
                  </button>
                  <button
                    type="button"
                    className={`mode-btn ${transferMode === "quick" ? "mode-btn--active" : ""}`}
                    onClick={() => { setTransferMode("quick"); setSendError(""); }}
                  >
                    Quick Pay (New)
                  </button>
                </div>
              </div>

              {sendError && (
                <div className="transfers-error-banner" role="alert">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <span>{sendError}</span>
                </div>
              )}
              {sourceAccountError && (
                <div className="transfers-error-banner" role="alert">
                  <span>{sourceAccountError}</span>
                </div>
              )}

              <form onSubmit={handleInitiateTransfer} className="transfers-form">
                {sourceAccounts.length > 1 && (
                  <div className="form-group">
                    <label className="form-label" htmlFor="source-account-select">
                      Transfer From *
                    </label>
                    <select
                      id="source-account-select"
                      className="form-select"
                      value={selectedSourceAccountId}
                      onChange={(event) => setSelectedSourceAccountId(event.target.value)}
                      required
                    >
                      {sourceAccounts.map((account) => {
                        const accountId = account._id || account.id;
                        const accountBalance = Number(account.availableBalance);
                        return (
                          <option key={accountId} value={accountId}>
                            {account.nickname || account.accountType} ···· {String(account.accountNumber || "").slice(-4)} ({formatCurrency(accountBalance)})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}
                {sourceAccounts.length === 0 && !isLoading && (
                  <div className="transfers-error-banner" role="alert">
                    No active account is available for transfers.
                  </div>
                )}
                {/* Mode A: Select Beneficiary */}
                {transferMode === "beneficiary" ? (
                  <div className="form-group">
                    <label className="form-label" htmlFor="ben-select">
                      Select Payee *
                    </label>
                    {beneficiaries.length > 0 ? (
                      <select
                        id="ben-select"
                        className="form-select"
                        value={selectedBenId}
                        onChange={(e) => setSelectedBenId(e.target.value)}
                        required
                      >
                        <option value="">-- Choose from your payees --</option>
                        {beneficiaries.map((b) => (
                          <option key={b._id || b.id} value={b._id || b.id}>
                            {b.name} ({b.bankName} - {b.maskedAccountNumber}) {b.isNexBank ? "[Internal Instant]" : ""}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="empty-payee-hint">
                        <span>No saved payees found.</span>
                        <button
                          type="button"
                          className="link-btn"
                          onClick={() => { setIsAddBenModalOpen(true); }}
                        >
                          + Add your first payee
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  /* Mode B: Quick Pay Input */
                  <div className="quick-pay-fields">
                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label" htmlFor="qp-name">Recipient Name *</label>
                        <input
                          id="qp-name"
                          type="text"
                          className="form-input"
                          placeholder="Legal recipient name"
                          value={quickForm.recipientName}
                          onChange={(e) => setQuickForm({ ...quickForm, recipientName: e.target.value })}
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor="qp-bank">Bank Name *</label>
                        <input
                          id="qp-bank"
                          type="text"
                          className="form-input"
                          placeholder="e.g. NexBank or HDFC"
                          value={quickForm.bankName}
                          onChange={(e) => setQuickForm({ ...quickForm, bankName: e.target.value })}
                          required
                        />
                      </div>
                    </div>

                    <div className="form-row">
                      <div className="form-group">
                        <label className="form-label" htmlFor="qp-acc">Account Number *</label>
                        <input
                          id="qp-acc"
                          type="text"
                          className="form-input"
                          placeholder="e.g. NB7129034"
                          value={quickForm.accountNumber}
                          onChange={(e) => setQuickForm({ ...quickForm, accountNumber: e.target.value })}
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor="qp-cacc">Confirm Account Number *</label>
                        <input
                          id="qp-cacc"
                          type="text"
                          className="form-input"
                          placeholder="Re-enter account number"
                          value={quickForm.confirmAccountNumber}
                          onChange={(e) => setQuickForm({ ...quickForm, confirmAccountNumber: e.target.value })}
                          required
                        />
                      </div>
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="qp-ifsc">IFSC Code *</label>
                      <input
                        id="qp-ifsc"
                        type="text"
                        className="form-input"
                        placeholder="e.g. NXBK0001001"
                        value={quickForm.ifsc}
                        onChange={(e) => setQuickForm({ ...quickForm, ifsc: e.target.value.toUpperCase() })}
                        required
                      />
                    </div>
                  </div>
                )}

                {/* Amount Field */}
                <div className="form-group">
                  <div className="label-with-balance">
                    <label className="form-label" htmlFor="trf-amount">Transfer Amount (INR) *</label>
                    <span className="balance-hint">Max: {formatCurrency(availableBalance)}</span>
                  </div>
                  <div className="amount-input-wrapper">
                    <span className="amount-prefix">₹</span>
                    <input
                      id="trf-amount"
                      type="number"
                      step="1"
                      min="1"
                      max={availableBalance}
                      className="form-input amount-input"
                      placeholder="0.00"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      disabled={!selectedSourceAccount || isLoading}
                      required
                    />
                  </div>

                  {/* Quick Chips */}
                  <div className="amount-chips">
                    {[1000, 2500, 5000, 10000, 25000].map((val) => (
                      <button
                        key={val}
                        type="button"
                        className="chip-btn"
                        onClick={() => setAmount(val.toString())}
                      >
                        +₹{val.toLocaleString("en-IN")}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Transfer Rail / Method */}
                <div className="form-group">
                  <label className="form-label">Transfer Mechanism</label>
                  <div className="rails-grid">
                    <label className="rail-card">
                      <input
                        type="radio"
                        name="transferType"
                        value="Internal"
                        checked={transferType === "Internal"}
                        onChange={() => setTransferType("Internal")}
                      />
                      <div className="rail-content">
                        <span className="rail-name">NexBank Direct</span>
                        <span className="rail-detail">Instant &bull; 24x7 &bull; ₹0 Fee</span>
                      </div>
                    </label>

                    <label className="rail-card">
                      <input
                        type="radio"
                        name="transferType"
                        value="IMPS"
                        checked={transferType === "IMPS"}
                        onChange={() => setTransferType("IMPS")}
                      />
                      <div className="rail-content">
                        <span className="rail-name">IMPS Rail</span>
                        <span className="rail-detail">Immediate &bull; ₹0 Fee</span>
                      </div>
                    </label>

                    <label className="rail-card">
                      <input
                        type="radio"
                        name="transferType"
                        value="NEFT"
                        checked={transferType === "NEFT"}
                        onChange={() => setTransferType("NEFT")}
                      />
                      <div className="rail-content">
                        <span className="rail-name">NEFT / RTGS</span>
                        <span className="rail-detail">High Value &bull; Batch</span>
                      </div>
                    </label>
                  </div>
                </div>

                {/* Remarks */}
                <div className="form-group">
                  <label className="form-label" htmlFor="trf-remarks">Purpose / Remarks (Optional)</label>
                  <input
                    id="trf-remarks"
                    type="text"
                    className="form-input"
                    placeholder="e.g. Consulting fees, rent, personal expense"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    maxLength="80"
                  />
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  className="submit-transfer-btn"
                  disabled={!amount || Number(amount) <= 0 || Number(amount) > availableBalance || !selectedSourceAccount || isLoading}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <span>Review &amp; Authorize Transfer</span>
                </button>
              </form>
            </div>

            {/* Sidebar Guidelines & Security Tips */}
            <div className="transfers-sidebar-tips">
              <div className="tip-card tip-card--highlight">
                <div className="tip-card__icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                </div>
                <div className="tip-card__body">
                  <h4>Double-Entry Guaranteed</h4>
                  <p>
                    Every NexBank internal transfer creates an immutable debit transaction for you and an instantaneous credit transaction for the recipient with zero balance drift.
                  </p>
                </div>
              </div>

              <div className="tip-card">
                <div className="tip-card__icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </div>
                <div className="tip-card__body">
                  <h4>Security Cooling Period</h4>
                  <p>
                    New payees are subject to a mandatory 30-minute cooling window to protect accounts from unauthorized fast payouts.
                  </p>
                </div>
              </div>

              <div className="tip-card">
                <div className="tip-card__icon">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                </div>
                <div className="tip-card__body">
                  <h4>Idempotent Processing</h4>
                  <p>
                    Duplicate clicks or network retries are automatically de-duplicated to prevent double debits.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            TAB 2: REGISTERED BENEFICIARIES / PAYEES
            ========================================================================= */}
        {activeTab === "beneficiaries" && (
          <div className="transfers-beneficiaries-section">
            <div className="section-toolbar">
              <div>
                <h2 className="section-title">Saved Payees ({beneficiaries.length})</h2>
                <p className="section-subtitle">Manage authorized recipients and security daily limits.</p>
              </div>
              <button
                type="button"
                className="add-payee-btn"
                onClick={() => setIsAddBenModalOpen(true)}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>Add New Payee</span>
              </button>
            </div>

            {beneficiaries.length > 0 ? (
              <div className="beneficiaries-grid">
                {beneficiaries.map((b) => {
                  const cooling = isCoolingActive(b.coolingUntil);
                  return (
                    <div key={b._id || b.id} className="beneficiary-card">
                      <div className="ben-card-top">
                        <div className="ben-avatar">
                          {b.name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase()}
                        </div>
                        <div className="ben-meta">
                          <h3 className="ben-name">{b.name}</h3>
                          <span className="ben-nickname">{b.nickname || b.accountType}</span>
                        </div>
                        {b.isNexBank && (
                          <span className="internal-badge" title="NexBank internal account">Internal</span>
                        )}
                      </div>

                      <div className="ben-details">
                        <div className="ben-detail-row">
                          <span className="detail-label">Bank:</span>
                          <span className="detail-value">{b.bankName}</span>
                        </div>
                        <div className="ben-detail-row">
                          <span className="detail-label">Account:</span>
                          <span className="detail-value font-mono">{b.maskedAccountNumber || b.accountNumber}</span>
                        </div>
                        <div className="ben-detail-row">
                          <span className="detail-label">IFSC:</span>
                          <span className="detail-value font-mono">{b.ifsc}</span>
                        </div>
                        <div className="ben-detail-row">
                          <span className="detail-label">Daily Limit:</span>
                          <span className="detail-value">{formatCurrency(b.dailyLimit || 50000)}</span>
                        </div>
                      </div>

                      {cooling ? (
                        <div className="cooling-badge">
                          <span className="cooling-dot" />
                          <span>Cooling Period (30m security active)</span>
                        </div>
                      ) : (
                        <div className="active-badge">
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="14" height="14">
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                          <span>Verified Payee Active</span>
                        </div>
                      )}

                      <div className="ben-card-actions">
                        <button
                          type="button"
                          className="pay-now-btn"
                          onClick={() => handleQuickPayBeneficiary(b)}
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                            <line x1="22" y1="2" x2="11" y2="13" />
                            <polygon points="22 2 15 22 11 13 2 9 22 2" />
                          </svg>
                          <span>Pay Now</span>
                        </button>

                        <button
                          type="button"
                          className="delete-ben-btn"
                          onClick={() => handleDeleteBeneficiary(b._id || b.id, b.name)}
                          title="Remove payee"
                        >
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                          </svg>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state-card">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                </svg>
                <h3>No Payees Added Yet</h3>
                <p>Register trusted friends, family, or business partners to transfer money seamlessly.</p>
                <button
                  type="button"
                  className="add-payee-btn"
                  onClick={() => setIsAddBenModalOpen(true)}
                >
                  + Add First Payee
                </button>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 3: TRANSFER HISTORY
            ========================================================================= */}
        {activeTab === "history" && (
          <div className="transfers-history-section">
            <div className="section-toolbar">
              <div>
                <h2 className="section-title">Transfer History</h2>
                <p className="section-subtitle">Real-time audit log of all completed fund disbursements.</p>
              </div>
            </div>

            {transfers.length > 0 ? (
              <div className="history-table-wrapper">
                <table className="history-table">
                  <thead>
                    <tr>
                      <th>Ref &amp; UTR</th>
                      <th>Recipient</th>
                      <th>Destination Account</th>
                      <th>Amount</th>
                      <th>Rail</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transfers.map((t) => (
                      <tr key={t._id || t.transferId}>
                        <td>
                          <div className="font-bold">{t.transferId}</div>
                          <div className="font-mono text-muted">{t.utr || "N/A"}</div>
                        </td>
                        <td>
                          <div className="font-bold">{t.recipientName}</div>
                          <div className="text-muted">{t.bankName}</div>
                        </td>
                        <td className="font-mono">
                          {t.destinationAccount}
                        </td>
                        <td className="font-bold text-danger">
                          -{formatCurrency(t.amount)}
                        </td>
                        <td>
                          <span className="rail-pill">{t.type}</span>
                        </td>
                        <td>
                          <span className="status-pill status-pill--completed">{t.status || "Completed"}</span>
                        </td>
                        <td className="text-muted">
                          {new Date(t.createdAt).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric"
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state-card">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <h3>No Transfers Found</h3>
                <p>You have not executed any fund transfers yet.</p>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            MODAL 1: OTP VERIFICATION
            ========================================================================= */}
        {isOtpModalOpen && (
          <div className="modal-backdrop">
            <div className="modal-card">
              <div className="modal-header">
                <div className="modal-icon-badge modal-icon-badge--blue">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                  </svg>
                </div>
                <div>
                  <h3 className="modal-title">Authorize Transfer</h3>
                  <p className="modal-subtitle">Two-Factor Authentication Simulation</p>
                </div>
              </div>

              <div className="modal-body">
                <div className="otp-sandbox-banner">
                  <span className="sandbox-tag">EDUCATIONAL DEMO CODE</span>
                  <div className="otp-code-display">{generatedOtp || "123456"}</div>
                  <span className="sandbox-hint">Enter this 6-digit code or &quot;123456&quot; below to confirm.</span>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="otp-input">Enter 6-Digit OTP</label>
                  <input
                    id="otp-input"
                    type="text"
                    maxLength="6"
                    className="form-input otp-text-input"
                    placeholder="------"
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                    autoFocus
                  />
                </div>

                {otpError && (
                  <div className="modal-error-text">{otpError}</div>
                )}
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="modal-cancel-btn"
                  onClick={() => setIsOtpModalOpen(false)}
                  disabled={isExecuting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="modal-confirm-btn"
                  onClick={handleConfirmTransfer}
                  disabled={isExecuting || otpInput.length < 6}
                >
                  {isExecuting ? "Authorizing..." : "Confirm & Send"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 2: TRANSFER SUCCESS RECEIPT
            ========================================================================= */}
        {completedTransfer && (
          <div className="modal-backdrop">
            <div className="modal-card receipt-card">
              <div className="receipt-success-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" width="32" height="32">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>

              <h3 className="receipt-title">Transfer Successful</h3>
              <div className="receipt-amount">{formatCurrency(completedTransfer.amount)}</div>
              <p className="receipt-desc">
                Funds have been debited from your account and dispatched immediately.
              </p>

              <div className="receipt-details-list">
                <div className="receipt-row">
                  <span>Reference ID:</span>
                  <span className="font-mono font-bold">{completedTransfer.transferId}</span>
                </div>
                <div className="receipt-row">
                  <span>UTR Number:</span>
                  <span className="font-mono font-bold text-primary">{completedTransfer.utr}</span>
                </div>
                <div className="receipt-row">
                  <span>Recipient:</span>
                  <span className="font-bold">{completedTransfer.recipientName}</span>
                </div>
                <div className="receipt-row">
                  <span>Destination Account:</span>
                  <span className="font-mono">{completedTransfer.destinationAccount}</span>
                </div>
                <div className="receipt-row">
                  <span>Payment Rail:</span>
                  <span>{completedTransfer.type || "Internal Direct"}</span>
                </div>
                <div className="receipt-row">
                  <span>Status:</span>
                  <span className="receipt-status-success">Success &bull; Settled</span>
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="modal-confirm-btn"
                  onClick={() => setCompletedTransfer(null)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL 3: ADD BENEFICIARY
            ========================================================================= */}
        {isAddBenModalOpen && (
          <div className="modal-backdrop">
            <div className="modal-card">
              <div className="modal-header">
                <div className="modal-icon-badge modal-icon-badge--indigo">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                    <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                    <circle cx="8.5" cy="7" r="4" />
                    <line x1="20" y1="8" x2="20" y2="14" />
                    <line x1="23" y1="11" x2="17" y2="11" />
                  </svg>
                </div>
                <div>
                  <h3 className="modal-title">Register Payee</h3>
                  <p className="modal-subtitle">Add a trusted account for fast recurring transfers.</p>
                </div>
              </div>

              {benError && (
                <div className="modal-error-banner">{benError}</div>
              )}

              <form onSubmit={handleSaveBeneficiary} className="ben-modal-form">
                <div className="form-group">
                  <label className="form-label" htmlFor="ben-m-name">Payee Full Legal Name *</label>
                  <input
                    id="ben-m-name"
                    type="text"
                    className="form-input"
                    placeholder="e.g. Priya Sharma"
                    value={newBenForm.name}
                    onChange={(e) => setNewBenForm({ ...newBenForm, name: e.target.value })}
                    required
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="ben-m-bank">Bank Name *</label>
                    <input
                      id="ben-m-bank"
                      type="text"
                      className="form-input"
                      placeholder="e.g. NexBank or HDFC"
                      value={newBenForm.bankName}
                      onChange={(e) => setNewBenForm({ ...newBenForm, bankName: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="ben-m-ifsc">IFSC Code *</label>
                    <input
                      id="ben-m-ifsc"
                      type="text"
                      className="form-input"
                      placeholder="e.g. NXBK0001001"
                      value={newBenForm.ifsc}
                      onChange={(e) => setNewBenForm({ ...newBenForm, ifsc: e.target.value.toUpperCase() })}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="ben-m-acc">Account Number *</label>
                    <input
                      id="ben-m-acc"
                      type="text"
                      className="form-input"
                      placeholder="e.g. NB7129034"
                      value={newBenForm.accountNumber}
                      onChange={(e) => setNewBenForm({ ...newBenForm, accountNumber: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="ben-m-cacc">Confirm Account *</label>
                    <input
                      id="ben-m-cacc"
                      type="text"
                      className="form-input"
                      placeholder="Re-enter account number"
                      value={newBenForm.confirmAccountNumber}
                      onChange={(e) => setNewBenForm({ ...newBenForm, confirmAccountNumber: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label" htmlFor="ben-m-nick">Nickname / Tag</label>
                    <input
                      id="ben-m-nick"
                      type="text"
                      className="form-input"
                      placeholder="e.g. Sister, Landlord"
                      value={newBenForm.nickname}
                      onChange={(e) => setNewBenForm({ ...newBenForm, nickname: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label" htmlFor="ben-m-limit">Daily Limit (INR)</label>
                    <input
                      id="ben-m-limit"
                      type="number"
                      step="1000"
                      className="form-input"
                      placeholder="50000"
                      value={newBenForm.dailyLimit}
                      onChange={(e) => setNewBenForm({ ...newBenForm, dailyLimit: e.target.value })}
                    />
                  </div>
                </div>

                <div className="modal-actions">
                  <button
                    type="button"
                    className="modal-cancel-btn"
                    onClick={() => setIsAddBenModalOpen(false)}
                    disabled={isSavingBen}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="modal-confirm-btn"
                    disabled={isSavingBen}
                  >
                    {isSavingBen ? "Saving..." : "Save Payee"}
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

export default TransfersPage;
