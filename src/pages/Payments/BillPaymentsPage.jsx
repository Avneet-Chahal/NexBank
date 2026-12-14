import React, { useState, useEffect } from "react";
import {
  fetchBillers,
  payUtilityBill,
  fetchBillHistory
} from "../../services/billPaymentService";
import { fetchAccounts } from "../../services/accountService";
import { fetchCards, getSelectedCardId } from "../../services/cardService";
import { formatCurrency } from "../../services/dashboardService";
import { useNotification } from "../../context/NotificationContext";
import "./BillPayments.css";

const UTILITY_CATEGORIES = [
  {
    id: "Electricity",
    label: "Electricity",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
      </svg>
    ),
    color: "#F59E0B"
  },
  {
    id: "Water",
    label: "Water Supply",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
      </svg>
    ),
    color: "#0284C7"
  },
  {
    id: "Gas",
    label: "Piped Gas",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
        <path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 3z" />
      </svg>
    ),
    color: "#EA580C"
  },
  {
    id: "Broadband",
    label: "Broadband & Fiber",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
        <path d="M5 12.55a11 11 0 0 1 14.08 0" />
        <path d="M1.42 9a16 16 0 0 1 21.16 0" />
        <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
        <line x1="12" y1="20" x2="12.01" y2="20" strokeWidth="3" />
      </svg>
    ),
    color: "#6366F1"
  },
  {
    id: "Mobile",
    label: "Mobile Recharge",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
        <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
        <line x1="12" y1="18" x2="12.01" y2="18" />
      </svg>
    ),
    color: "#10B981"
  },
  {
    id: "DTH",
    label: "DTH / Cable TV",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
        <rect x="2" y="7" width="20" height="15" rx="2" ry="2" />
        <polyline points="17 2 12 7 7 2" />
      </svg>
    ),
    color: "#8B5CF6"
  }
];

export function BillPaymentsPage({ onNavigate, onLogout }) {
  const { showToast } = useNotification();
  const [categories, setCategories] = useState({});
  const [selectedCategory, setSelectedCategory] = useState("Electricity");
  const [selectedBiller, setSelectedBiller] = useState("");
  const [consumerNumber, setConsumerNumber] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [sourceAccounts, setSourceAccounts] = useState([]);
  const [selectedSourceAccountId, setSelectedSourceAccountId] = useState("");
  const [accountLoadError, setAccountLoadError] = useState("");
  const [billHistory, setBillHistory] = useState([]);
  const [historyFilter, setHistoryFilter] = useState("All");
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [paidReceipt, setPaidReceipt] = useState(null);
  const [selectedCardId, setSelectedCardId] = useState(getSelectedCardId);
  const [selectedCardIsPrimary, setSelectedCardIsPrimary] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const selectedSourceAccount = sourceAccounts.find((account) =>
    String(account._id || account.id) === String(selectedSourceAccountId)
  );
  const availableBalance = Number(selectedSourceAccount?.availableBalance ?? 0);

  const updateSourceAccounts = (accounts, isPrimaryCard = selectedCardIsPrimary) => {
    const activeAccounts = (accounts || []).filter((account) =>
      account.accountStatus === "Active" &&
      account.availableBalance !== undefined &&
      account.availableBalance !== null &&
      Number.isFinite(Number(account.availableBalance))
    );
    setSourceAccounts(activeAccounts.map((account) => ({
      ...account,
      availableBalance: isPrimaryCard
        ? Number(account.availableBalance)
        : Number(account.balance)
    })));
    setSelectedSourceAccountId((currentId) => {
      if (activeAccounts.some((account) =>
        String(account._id || account.id) === String(currentId)
      )) {
        return currentId;
      }
      const primaryAccount = activeAccounts.find((account) => account.isPrimary);
      return String(primaryAccount?._id || primaryAccount?.id || activeAccounts[0]?._id || activeAccounts[0]?.id || "");
    });
  };

  const loadData = async () => {
    setIsLoading(true);
    let isPrimaryCardForLoad = true;
    try {
      const [billersData, cardsData] = await Promise.all([
        fetchBillers(),
        fetchCards()
      ]);

      setCategories(billersData || {});

      const storedCardId = getSelectedCardId();
      const availableCards = cardsData.cards || [];
      const selectedCard =
        availableCards.find((card) =>
          String(card._id || card.id || "") === storedCardId
        ) ||
        availableCards.find((card) => card.isPrimary) ||
        availableCards[0] ||
        null;
      const activeCardId = String(selectedCard?._id || selectedCard?.id || "");
      const isPrimary = Boolean(selectedCard?.isPrimary);
      isPrimaryCardForLoad = isPrimary;
      setSelectedCardId(activeCardId);
      setSelectedCardIsPrimary(isPrimary);

      const historyData = await fetchBillHistory(activeCardId, isPrimary);
      setBillHistory(historyData.bills || []);

      if (billersData?.Electricity?.length > 0) {
        setSelectedBiller(billersData.Electricity[0].name);
      }
    } catch (err) {
      console.error("Bill payments loading error:", err);
    }

    try {
      const accountsData = await fetchAccounts({ requireBackend: true });
      updateSourceAccounts(accountsData.accounts, isPrimaryCardForLoad);
      setAccountLoadError("");
    } catch (err) {
      updateSourceAccounts([]);
      setAccountLoadError(err.message || "Unable to load authoritative account balances.");
      console.error("Bill payment accounts loading error:", err);
    }
    setIsLoading(false);
  };

  const handleCategorySelect = (catId) => {
    setSelectedCategory(catId);
    setFormError("");
    const list = categories[catId] || [];
    if (list.length > 0) {
      setSelectedBiller(list[0].name);
    } else {
      setSelectedBiller("");
    }
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    setFormError("");

    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setFormError("Please enter a valid payment amount.");
      return;
    }

    if (!selectedSourceAccount) {
      setFormError("Select an active payment source account.");
      return;
    }

    if (numAmount > availableBalance) {
      setFormError(`Insufficient funds. Your available balance is ${formatCurrency(availableBalance)}.`);
      return;
    }

    if (!consumerNumber.trim()) {
      setFormError("Consumer / Account number is required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        category: selectedCategory,
        billerName: selectedBiller,
        consumerNumber: consumerNumber.trim(),
        billNumber: billNumber.trim() || `BILL-${Date.now().toString().slice(-6)}`,
        amount: numAmount,
        paymentAccountId: selectedSourceAccount._id || selectedSourceAccount.id,
        paymentAccount: selectedSourceAccount.accountNumber,
        cardId: selectedCardId,
        otp: "123456"
      };

      const res = await payUtilityBill(payload);
      setPaidReceipt(res.data);
      setSourceAccounts((accounts) => accounts.map((account) =>
        String(account._id || account.id) === String(payload.paymentAccountId)
          ? {
            ...account,
            availableBalance: Number(res.data.newBalance),
            ledgerBalance: Number(res.data.newBalance)
          }
          : account
      ));
      setAmount("");
      setConsumerNumber("");
      setBillNumber("");

      try {
        const accountsData = await fetchAccounts({ requireBackend: true });
        updateSourceAccounts(accountsData.accounts);
        setAccountLoadError("");
      } catch (refreshError) {
        setAccountLoadError("Payment succeeded, but the latest account balance could not be refreshed.");
        console.error("Bill payment account refresh error:", refreshError);
      }
      try {
        const historyRes = await fetchBillHistory(selectedCardId, selectedCardIsPrimary);
        setBillHistory(historyRes.bills || []);
      } catch (historyError) {
        console.error("Bill payment history refresh error:", historyError);
      }
      showToast({
        type: "success",
        title: "Bill Payment Completed",
        message: `${formatCurrency(numAmount)} was paid successfully. Reference: ${res.data.paymentId || "recorded"}.`
      });
    } catch (err) {
      setFormError(err.message || "Failed to process bill payment.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const currentBillerOptions = categories[selectedCategory] || [];

  return (
    <div className="bills-layout">
      <main className="bills-main">
        {/* Header */}
        <section className="bills-header">
          <div>
            <h1 className="bills-header__title">Utility &amp; Bill Payments</h1>
            <p className="bills-header__subtitle">
              Direct-debit utility settlements with automated instant receipts and zero surcharge.
            </p>
          </div>

          <div className="bills-header__balance-badge">
            <span className="balance-label">Available Balance</span>
            <span className="balance-value">{formatCurrency(availableBalance)}</span>
            {selectedSourceAccount && (
              <span className="balance-account-label">
                {selectedSourceAccount.nickname || selectedSourceAccount.accountType} ···· {String(selectedSourceAccount.accountNumber || "").slice(-4)}
              </span>
            )}
          </div>
        </section>

        {/* Categories Bar */}
        <div className="utility-categories-grid">
          {UTILITY_CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                className={`utility-cat-card ${isSelected ? "utility-cat-card--active" : ""}`}
                onClick={() => handleCategorySelect(cat.id)}
              >
                <div className="cat-icon-wrapper" style={{ color: cat.color }}>
                  {cat.icon}
                </div>
                <span className="cat-label">{cat.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Content Layout */}
        <div className="bills-content-grid">
          {/* Bill Payment Form Card */}
          <div className="bills-form-card">
            <div className="form-card-header">
              <h2 className="form-card-title">Pay {selectedCategory} Bill</h2>
              <span className="form-card-tag">Instant Settlement</span>
            </div>

            {formError && (
              <div className="bills-error-banner" role="alert">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{formError}</span>
              </div>
            )}
            {accountLoadError && (
              <div className="bills-error-banner" role="alert">
                <span>{accountLoadError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitPayment} className="bills-form">
              {sourceAccounts.length > 1 && (
                <div className="form-group">
                  <label className="form-label" htmlFor="bill-source-account-select">
                    Pay From *
                  </label>
                  <select
                    id="bill-source-account-select"
                    className="form-select"
                    value={selectedSourceAccountId}
                    onChange={(event) => setSelectedSourceAccountId(event.target.value)}
                    required
                  >
                    {sourceAccounts.map((account) => {
                      const accountId = account._id || account.id;
                      return (
                        <option key={accountId} value={accountId}>
                          {account.nickname || account.accountType} ···· {String(account.accountNumber || "").slice(-4)} ({formatCurrency(Number(account.availableBalance))})
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}
              {sourceAccounts.length === 0 && !isLoading && (
                <div className="bills-error-banner" role="alert">
                  No active account with an authoritative balance is available for bill payments.
                </div>
              )}
              {/* Biller Select */}
              <div className="form-group">
                <label className="form-label" htmlFor="biller-select">
                  Select Provider / Board *
                </label>
                <select
                  id="biller-select"
                  className="form-select"
                  value={selectedBiller}
                  onChange={(e) => setSelectedBiller(e.target.value)}
                  required
                >
                  {currentBillerOptions.map((b) => (
                    <option key={b.id || b.name} value={b.name}>
                      {b.name} ({b.state || "National"})
                    </option>
                  ))}
                </select>
              </div>

              {/* Consumer ID */}
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label" htmlFor="consumer-num">
                    Consumer / Account / CA Number *
                  </label>
                  <input
                    id="consumer-num"
                    type="text"
                    className="form-input"
                    placeholder="e.g. EL-9821401"
                    value={consumerNumber}
                    onChange={(e) => setConsumerNumber(e.target.value)}
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="bill-num">
                    Bill / Invoice Number (Optional)
                  </label>
                  <input
                    id="bill-num"
                    type="text"
                    className="form-input"
                    placeholder="e.g. INV-2026-10"
                    value={billNumber}
                    onChange={(e) => setBillNumber(e.target.value)}
                  />
                </div>
              </div>

              {/* Amount */}
              <div className="form-group">
                <div className="label-with-balance">
                  <label className="form-label" htmlFor="bill-amount">Bill Amount (INR) *</label>
                  <span className="balance-hint">Max: {formatCurrency(availableBalance)}</span>
                </div>
                <div className="amount-input-wrapper">
                  <span className="amount-prefix">₹</span>
                  <input
                    id="bill-amount"
                    type="number"
                    step="1"
                    min="10"
                    max={availableBalance}
                    className="form-input amount-input"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </div>

                {/* Quick Chips */}
                <div className="amount-chips">
                  {[500, 1000, 1500, 2500, 5000].map((val) => (
                    <button
                      key={val}
                      type="button"
                      className="chip-btn"
                      onClick={() => setAmount(val.toString())}
                    >
                      ₹{val.toLocaleString("en-IN")}
                    </button>
                  ))}
                </div>
              </div>

              {/* Direct Debit Account Note */}
              <div className="direct-debit-note">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                  <rect x="2" y="5" width="20" height="14" rx="2" />
                  <line x1="2" y1="10" x2="22" y2="10" />
                </svg>
                <span>
                  Payment will be debited from {selectedSourceAccount
                    ? `${selectedSourceAccount.nickname || selectedSourceAccount.accountType} (•••• ${String(selectedSourceAccount.accountNumber || "").slice(-4)})`
                    : "your selected NexBank account"}. Zero convenience fees.
                </span>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="pay-bill-btn"
                disabled={isSubmitting || isLoading || !selectedSourceAccount || !amount || Number(amount) <= 0 || Number(amount) > availableBalance || !consumerNumber.trim()}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
                <span>{isSubmitting ? "Processing Payment..." : `Pay ${amount ? formatCurrency(Number(amount)) : "Now"}`}</span>
              </button>
            </form>
          </div>

          {/* Past Paid Bills History Card */}
          <div className="bills-history-card">
            <div className="bills-history-header">
              <div>
                <h3 className="history-card-title">Recent Bill Payments</h3>
                <p className="history-card-desc">Audit history of your settled utility bills.</p>
              </div>
              <select
                className="bills-history-filter"
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value)}
                aria-label="Filter recent bill payments by category"
              >
                <option value="All">All Bills</option>
                <option value="Electricity">Electricity</option>
                <option value="Water">Water</option>
                <option value="Gas">Gas</option>
                <option value="Broadband">Broadband</option>
                <option value="Mobile">Mobile</option>
                <option value="DTH">DTH</option>
              </select>
            </div>

            {(() => {
              const filteredHistory =
                historyFilter === "All"
                  ? billHistory
                  : billHistory.filter((b) =>
                      (b.category || "").toLowerCase().includes(historyFilter.toLowerCase())
                    );
              return filteredHistory.length > 0 ? (
              <div className="bills-history-list">
                {filteredHistory.map((b) => (
                  <div key={b._id || b.paymentId} className="bill-history-item">
                    <div className="bill-item-icon">
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    </div>
                    <div className="bill-item-info">
                      <div className="bill-item-name">{b.billerName}</div>
                      <div className="bill-item-sub">
                        <span>{b.category}</span> &bull; <span className="font-mono">#{b.consumerNumber}</span>
                      </div>
                      <div className="bill-item-time">
                        {new Date(b.createdAt || Date.now()).toLocaleDateString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric"
                        })}
                      </div>
                    </div>
                    <div className="bill-item-amount">
                      <span className="font-bold">-{formatCurrency(b.amount)}</span>
                      <span className="paid-tag">Paid</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="empty-bills-box">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="36" height="36">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
                <p>
                  {historyFilter === "All"
                    ? "No past utility payments on record."
                    : `No ${historyFilter} bill payments found.`}
                </p>
              </div>
            );
            })()}
          </div>
        </div>

        {/* Digital Payment Receipt Modal */}
        {paidReceipt && (
          <div className="modal-backdrop">
            <div className="modal-card receipt-card">
              <div className="receipt-success-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" width="32" height="32">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>

              <h3 className="receipt-title">Payment Successful</h3>
              <div className="receipt-amount">{formatCurrency(paidReceipt.amount)}</div>
              <p className="receipt-desc">
                Your utility bill has been settled and acknowledged by the service provider.
              </p>

              <div className="receipt-details-list">
                <div className="receipt-row">
                  <span>Payment ID:</span>
                  <span className="font-mono font-bold">{paidReceipt.paymentId}</span>
                </div>
                <div className="receipt-row">
                  <span>Provider:</span>
                  <span className="font-bold">{paidReceipt.billerName}</span>
                </div>
                <div className="receipt-row">
                  <span>Category:</span>
                  <span>{paidReceipt.category}</span>
                </div>
                <div className="receipt-row">
                  <span>Consumer Number:</span>
                  <span className="font-mono">{paidReceipt.consumerNumber}</span>
                </div>
                <div className="receipt-row">
                  <span>Payment Method:</span>
                  <span>{paidReceipt.paymentMethod || "NexBank Direct Debit"}</span>
                </div>
                <div className="receipt-row">
                  <span>Status:</span>
                  <span className="receipt-status-success">Paid &bull; Verified</span>
                </div>
              </div>

              <div className="modal-actions">
                <button
                  type="button"
                  className="modal-confirm-btn"
                  onClick={() => setPaidReceipt(null)}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default BillPaymentsPage;
