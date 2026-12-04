import React, { useState, useEffect } from "react";
import DataSourceBadge from "../Dashboard/components/DataSourceBadge";
import {
  fetchRecurringPayments,
  createRecurringPayment,
  updateRecurringPayment,
  deleteRecurringPayment,
  logRecurringPayment
} from "../../services/recurringService";
import { fetchCards } from "../../services/cardService";
import { fetchAccounts } from "../../services/accountService";
import { formatCurrency } from "../../services/dashboardService";
import "./RecurringPayments.css";

export function RecurringPaymentsPage({ user, onNavigate, onLogout }) {
  const [data, setData] = useState({
    subscriptions: [],
    activeCount: 0,
    totalMonthlyCommitment: 0,
    upcoming7DaysCount: 0,
    upcomingList: []
  });
  const [cards, setCards] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [toastMessage, setToastMessage] = useState("");

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    amount: "",
    frequency: "Monthly",
    category: "Subscriptions",
    nextDueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    paymentMethod: "Debit Card",
    accountNumber: "NB8577145",
    cardId: "",
    autoReminder: true,
    reminderDaysBefore: 3
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(""), 5000);
  };

  useEffect(() => {
    loadSubscriptions();
    loadMeta();
  }, [user]);

  const loadSubscriptions = async () => {
    setIsLoading(true);
    try {
      const res = await fetchRecurringPayments();
      setData(res || {});
    } catch (err) {
      console.error("Failed to load subscriptions:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMeta = async () => {
    try {
      const [cardsRes, accountsRes] = await Promise.all([fetchCards(), fetchAccounts()]);
      if (cardsRes?.cards) setCards(cardsRes.cards);
      if (accountsRes?.accounts) setAccounts(accountsRes.accounts);
    } catch (err) {
      console.warn("Meta loading warning:", err);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      await createRecurringPayment(form);
      setIsModalOpen(false);
      setForm({
        name: "",
        amount: "",
        frequency: "Monthly",
        category: "Subscriptions",
        nextDueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
        paymentMethod: "Debit Card",
        accountNumber: "NB8577145",
        cardId: "",
        autoReminder: true,
        reminderDaysBefore: 3
      });
      showToast("Subscription recorded and reminder schedule activated!");
      loadSubscriptions();
    } catch (err) {
      alert("Error: " + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (sub) => {
    const nextStatus = sub.status === "Active" ? "Paused" : "Active";
    try {
      await updateRecurringPayment(sub._id || sub.id, { status: nextStatus });
      showToast(`Subscription ${sub.name} is now ${nextStatus}.`);
      loadSubscriptions();
    } catch (err) {
      alert("Failed to toggle status: " + err.message);
    }
  };

  const handleDelete = async (sub) => {
    if (!window.confirm(`Are you sure you want to delete ${sub.name}?`)) return;
    try {
      await deleteRecurringPayment(sub._id || sub.id);
      showToast(`Subscription ${sub.name} deleted.`);
      loadSubscriptions();
    } catch (err) {
      alert("Failed to delete: " + err.message);
    }
  };

  const handleLogPayment = async (sub) => {
    try {
      const updated = await logRecurringPayment(sub._id || sub.id);
      showToast(`Payment recorded for ${sub.name}. Next due date: ${new Date(updated.nextDueDate).toLocaleDateString()}`);
      loadSubscriptions();
      window.dispatchEvent(new Event("nexbank_transaction_updated"));
    } catch (err) {
      alert("Payment log error: " + err.message);
    }
  };

  const subscriptions = data.subscriptions || [];
  const upcomingList = data.upcomingList || [];

  return (
    <div className="recurring-layout">
      <main className="recurring-main">
        {toastMessage && <div className="recurring-toast-banner">{toastMessage}</div>}

        {/* Header */}
        <div className="recurring-header">
          <div>
            <div className="recurring-breadcrumbs">
              <span onClick={() => onNavigate("dashboard")}>Dashboard</span> &rsaquo;{" "}
              <span className="current">Subscriptions &amp; Recurring Payments</span>
            </div>
            <h1 className="recurring-header__title">Recurring Expenses &amp; Subscriptions</h1>
            <p className="recurring-header__subtitle">
              Monitor active digital subscriptions, track recurring billing cycles, and review upcoming debit payment reminders.
            </p>
          </div>

          <div className="recurring-header__actions">
            <DataSourceBadge source="MongoDB Atlas" />
            <button
              type="button"
              className="recurring-add-btn"
              onClick={() => setIsModalOpen(true)}
              id="add-subscription-btn"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="16" height="16">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>+ Record Subscription</span>
            </button>
          </div>
        </div>

        {/* Academic Disclaimer Notice */}
        <div className="recurring-academic-notice">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
          <span>
            <strong>Simulated Expense Tracking:</strong> Records below represent proactive budget tracking and upcoming reminders. NexBank will not perform unauthorized real-world payment network debits without explicit customer simulation authorization.
          </span>
        </div>

        {/* Top 3 KPI Summary Cards */}
        <section className="recurring-kpi-grid">
          <div className="recurring-kpi-card">
            <span className="kpi-label">Active Subscriptions</span>
            <div className="kpi-value">{data.activeCount || 0}</div>
            <span className="kpi-desc">Currently tracking renewal schedules</span>
          </div>

          <div className="recurring-kpi-card">
            <span className="kpi-label">Estimated Monthly Commitment</span>
            <div className="kpi-value kpi-value--amount">{formatCurrency(data.totalMonthlyCommitment || 0)}</div>
            <span className="kpi-desc">Normalized monthly recurring outflow</span>
          </div>

          <div className="recurring-kpi-card">
            <span className="kpi-label">Due in Next 7 Days</span>
            <div className={`kpi-value ${(data.upcoming7DaysCount || 0) > 0 ? "kpi-value--due" : ""}`}>
              {data.upcoming7DaysCount || 0}
            </div>
            <span className="kpi-desc">Payments requiring account funding</span>
          </div>
        </section>

        {isLoading ? (
          <div className="dashboard-loading">
            <div className="dashboard-loading__spinner" />
            <h2>Loading subscriptions and due date reminders...</h2>
          </div>
        ) : (
          <div className="recurring-content-grid">
            {/* Left: Subscriptions List */}
            <div className="subscriptions-section">
              <div className="section-title-row">
                <h2 className="section-heading">Your Active Subscriptions</h2>
                <span className="section-count">{subscriptions.length} tracked</span>
              </div>

              {subscriptions.length === 0 ? (
                <div className="subscriptions-empty-card">
                  <div className="empty-icon">&#128260;</div>
                  <h3>No Recurring Payments Recorded</h3>
                  <p>Track streaming platforms, cloud hosting, gym memberships, and SaaS tools to avoid surprise debits.</p>
                  <button
                    type="button"
                    className="btn-record-first"
                    onClick={() => setIsModalOpen(true)}
                  >
                    + Add Your First Subscription
                  </button>
                </div>
              ) : (
                <div className="subscriptions-cards-list">
                  {subscriptions.map((sub) => {
                    const isPaused = sub.status === "Paused";
                    const isCancelled = sub.status === "Cancelled";
                    const dueDate = new Date(sub.nextDueDate);
                    const daysLeft = Math.ceil((dueDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

                    return (
                      <div
                        key={sub._id || sub.id}
                        className={`subscription-card ${isPaused ? "subscription-card--paused" : isCancelled ? "subscription-card--cancelled" : ""}`}
                      >
                        <div className="sub-card-left">
                          <div className="sub-icon-avatar">
                            {sub.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="sub-title-row">
                              <h3 className="sub-merchant-name">{sub.name}</h3>
                              <span className={`sub-status-badge status-badge--${sub.status.toLowerCase()}`}>
                                {sub.status}
                              </span>
                            </div>
                            <span className="sub-category-meta">
                              {sub.category} &bull; {sub.paymentMethod} &bull; Frequency: {sub.frequency}
                            </span>
                          </div>
                        </div>

                        <div className="sub-card-center">
                          <span className="sub-amount">{formatCurrency(sub.amount)}</span>
                          <span className="sub-freq-label">per {sub.frequency.toLowerCase()}</span>
                        </div>

                        <div className="sub-card-right">
                          <div className="sub-due-box">
                            <span className="due-label">Next Renewal</span>
                            <strong className="due-date-text">{dueDate.toLocaleDateString()}</strong>
                            <span className={`due-countdown ${daysLeft <= 3 ? "countdown--urgent" : ""}`}>
                              {daysLeft < 0 ? "Overdue" : daysLeft === 0 ? "Due Today" : `Due in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`}
                            </span>
                          </div>

                          <div className="sub-actions-row">
                            <button
                              type="button"
                              className="btn-log-payment"
                              onClick={() => handleLogPayment(sub)}
                              title="Simulate recording payment occurrence"
                            >
                              Log Paid
                            </button>
                            <button
                              type="button"
                              className="btn-pause-sub"
                              onClick={() => handleToggleStatus(sub)}
                              title={isPaused ? "Resume subscription" : "Pause subscription"}
                            >
                              {isPaused ? "Resume" : "Pause"}
                            </button>
                            <button
                              type="button"
                              className="btn-delete-sub"
                              onClick={() => handleDelete(sub)}
                              title="Delete record"
                            >
                              &times;
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Right: Upcoming Reminders & History Drawer */}
            <div className="recurring-sidebar">
              {/* Upcoming Reminders Card */}
              <div className="reminders-card">
                <div className="reminders-header">
                  <h3 className="reminders-title">Payment Reminders (Next 7 Days)</h3>
                  <span className="reminders-badge">{upcomingList.length}</span>
                </div>

                {upcomingList.length === 0 ? (
                  <p className="no-reminders-text">
                    No recurring debits due in the next 7 days. Your accounts are clear of near-term subscription obligations.
                  </p>
                ) : (
                  <div className="reminders-list">
                    {upcomingList.map((item) => (
                      <div key={item.id} className="reminder-item">
                        <div className="reminder-icon">&#128337;</div>
                        <div className="reminder-details">
                          <strong>{item.name}</strong>
                          <span>Due {new Date(item.nextDueDate).toLocaleDateString()} ({item.daysLeft}d left)</span>
                        </div>
                        <span className="reminder-amount">{formatCurrency(item.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Cross Navigation Link */}
              <div className="recurring-nav-card">
                <h4>Looking for Full Reports?</h4>
                <p>Generate monthly and annual financial statements with full ledger reconciliation.</p>
                <button
                  type="button"
                  className="btn-go-reports"
                  onClick={() => onNavigate("financial-reports")}
                >
                  View Financial Reports &rarr;
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: Record New Recurring Payment */}
        {isModalOpen && (
          <div className="recurring-modal-overlay">
            <div className="recurring-modal">
              <div className="recurring-modal-header">
                <h3>Record New Recurring Subscription</h3>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setIsModalOpen(false)}
                >
                  &times;
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="recurring-modal-form">
                <div className="form-group">
                  <label>Merchant / Subscription Name</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Netflix, Spotify, Amazon Prime, AWS"
                    required
                  />
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label>Amount (₹)</label>
                    <input
                      type="number"
                      value={form.amount}
                      onChange={(e) => setForm({ ...form, amount: e.target.value })}
                      placeholder="e.g. 649"
                      min="1"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label>Billing Frequency</label>
                    <select
                      value={form.frequency}
                      onChange={(e) => setForm({ ...form, frequency: e.target.value })}
                    >
                      <option value="Daily">Daily</option>
                      <option value="Weekly">Weekly</option>
                      <option value="Monthly">Monthly</option>
                      <option value="Quarterly">Quarterly</option>
                      <option value="Yearly">Yearly</option>
                    </select>
                  </div>
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label>Category</label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                    >
                      <option value="Subscriptions">Subscriptions &amp; Streaming</option>
                      <option value="Cloud & Software">Cloud &amp; Software</option>
                      <option value="Utilities">Utilities &amp; Telecom</option>
                      <option value="Fitness">Fitness &amp; Health</option>
                      <option value="Education">Education &amp; Courses</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Next Due Date</label>
                    <input
                      type="date"
                      value={form.nextDueDate}
                      onChange={(e) => setForm({ ...form, nextDueDate: e.target.value })}
                      required
                    />
                  </div>
                </div>

                <div className="form-row-2">
                  <div className="form-group">
                    <label>Payment Method</label>
                    <select
                      value={form.paymentMethod}
                      onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                    >
                      <option value="Debit Card">Debit Card</option>
                      <option value="Virtual Card">Virtual Card</option>
                      <option value="Direct Account Debit">Direct Account Debit</option>
                      <option value="UPI AutoPay">UPI AutoPay</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Reminder Schedule</label>
                    <select
                      value={form.reminderDaysBefore}
                      onChange={(e) => setForm({ ...form, reminderDaysBefore: Number(e.target.value) })}
                    >
                      <option value="1">1 Day Before</option>
                      <option value="3">3 Days Before</option>
                      <option value="5">5 Days Before</option>
                      <option value="7">7 Days Before</option>
                    </select>
                  </div>
                </div>

                <div className="modal-disclaimer-box">
                  <strong>Expense Tracking Only:</strong> This record adds reminders and projects your monthly commitment. No external card rails are charged automatically.
                </div>

                <div className="modal-actions-row">
                  <button
                    type="button"
                    className="modal-cancel-btn"
                    onClick={() => setIsModalOpen(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="modal-confirm-btn"
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? "Saving..." : "Add Subscription"}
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

export default RecurringPaymentsPage;
