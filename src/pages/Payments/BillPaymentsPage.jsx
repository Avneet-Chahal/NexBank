import React, { useState, useEffect } from "react";
import {
  fetchBillers,
  payUtilityBill,
  fetchBillHistory
} from "../../services/billPaymentService";
import { fetchDashboardData, formatCurrency } from "../../services/dashboardService";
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

export function BillPaymentsPage({ user, onNavigate, onLogout }) {
  const [categories, setCategories] = useState({});
  const [selectedCategory, setSelectedCategory] = useState("Electricity");
  const [selectedBiller, setSelectedBiller] = useState("");
  const [consumerNumber, setConsumerNumber] = useState("");
  const [billNumber, setBillNumber] = useState("");
  const [amount, setAmount] = useState("");
  const [availableBalance, setAvailableBalance] = useState(user?.balance || 84250.75);
  const [billHistory, setBillHistory] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [toastMessage, setToastMessage] = useState("");
  const [paidReceipt, setPaidReceipt] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [billersData, historyData, dashData] = await Promise.all([
        fetchBillers(),
        fetchBillHistory(),
        fetchDashboardData()
      ]);

      setCategories(billersData || {});
      setBillHistory(historyData.bills || []);

      if (billersData?.Electricity?.length > 0) {
        setSelectedBiller(billersData.Electricity[0].name);
      }

      if (dashData?.metrics?.availableBalance !== undefined) {
        setAvailableBalance(dashData.metrics.availableBalance);
      }
    } catch (err) {
      console.error("Bill payments loading error:", err);
    } finally {
      setIsLoading(false);
    }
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

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 4500);
  };

  const handleSubmitPayment = async (e) => {
    e.preventDefault();
    setFormError("");

    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      setFormError("Please enter a valid payment amount.");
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
        paymentAccount: user?.accountNumber || "NB8577145",
        otp: "123456"
      };

      const res = await payUtilityBill(payload);
      setPaidReceipt(res.data);
      setAvailableBalance((prev) => Math.max(0, prev - numAmount));
      setAmount("");
      setConsumerNumber("");
      setBillNumber("");

      // Refresh history
      const historyRes = await fetchBillHistory();
      setBillHistory(historyRes.bills || []);
      showToast("Utility bill paid successfully! Reference recorded.");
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
        {toastMessage && (
          <div className="bills-toast" role="alert">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{toastMessage}</span>
          </div>
        )}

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

            <form onSubmit={handleSubmitPayment} className="bills-form">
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
                  Payment will be debited directly from your NexBank Premier Account ({user?.accountNumber || "NB8577145"}). Zero convenience fees.
                </span>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="pay-bill-btn"
                disabled={isSubmitting || !amount || Number(amount) <= 0 || !consumerNumber.trim()}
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
            <h3 className="history-card-title">Recent Bill Payments</h3>
            <p className="history-card-desc">Audit history of your settled utility bills.</p>

            {billHistory.length > 0 ? (
              <div className="bills-history-list">
                {billHistory.map((b) => (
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
                <p>No past utility payments on record.</p>
              </div>
            )}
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
