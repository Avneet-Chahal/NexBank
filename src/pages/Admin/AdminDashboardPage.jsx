import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { fetchAdminDashboard } from "../../services/adminService";
import "./Admin.css";

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [dateFilter, setDateFilter] = useState("all");

  const loadMetrics = async (filterKey = dateFilter) => {
    setIsLoading(true);
    setError(null);
    try {
      const params = {};
      if (filterKey === "7d") {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        params.startDate = d.toISOString();
      } else if (filterKey === "30d") {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        params.startDate = d.toISOString();
      }
      const res = await fetchAdminDashboard(params);
      if (res.success && res.data) {
        setData(res.data);
      } else {
        setError("Failed to retrieve authoritative metrics from MongoDB Atlas.");
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load admin metrics.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics(dateFilter);
  }, [dateFilter]);

  const users = data?.users || {};
  const accounts = data?.accounts || {};
  const transactions = data?.transactions || {};
  const imports = data?.imports || {};
  const support = data?.support || {};
  const nexai = data?.nexai || {};

  return (
    <div className="admin-page">
      {/* Page Header */}
      <div className="admin-page-header">
        <div className="admin-page-header__left">
          <h1 className="admin-page-title">
            <span>Executive Dashboard</span>
            <span className="admin-badge admin-badge--active">Realtime Atlas</span>
          </h1>
          <p className="admin-page-subtitle">
            Core banking telemetry, double-entry ledger summaries, and operational health.
          </p>
        </div>

        <div className="admin-page-header__actions">
          <select
            className="admin-select"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          >
            <option value="all">All Time History</option>
            <option value="30d">Last 30 Days</option>
            <option value="7d">Last 7 Days</option>
          </select>

          <button
            type="button"
            className="admin-btn admin-btn--secondary"
            onClick={() => loadMetrics(dateFilter)}
            title="Refresh metrics"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
              <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
            </svg>
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {error && (
        <div style={{ background: "rgba(239, 68, 68, 0.15)", border: "1px solid rgba(239, 68, 68, 0.3)", padding: "1rem", borderRadius: "8px", marginBottom: "1.5rem", color: "#f87171" }}>
          <strong>Error loading metrics:</strong> {error}
        </div>
      )}

      {isLoading && !data ? (
        <div className="admin-loading-skeleton">
          <div className="admin-spinner" />
          <p>Aggregating MongoDB operational metrics...</p>
        </div>
      ) : (
        <>
          {/* Top Operational Metrics Grid */}
          <div className="admin-metrics-grid">
            {/* Registered Customers */}
            <div className="admin-metric-card" onClick={() => navigate("/admin/users")} style={{ cursor: "pointer" }}>
              <div className="admin-metric-card__header">
                <span className="admin-metric-card__title">Total Customers</span>
                <div className="admin-metric-card__icon" style={{ background: "rgba(99, 102, 241, 0.15)", color: "#818cf8" }}>
                  👥
                </div>
              </div>
              <div className="admin-metric-card__value">{users.totalUsers ?? 0}</div>
              <div className="admin-metric-card__subtext">
                <span style={{ color: "#34d399", fontWeight: 600 }}>{users.activeUsers ?? 0} Active</span>
                <span>•</span>
                <span style={{ color: users.suspendedUsers > 0 ? "#f87171" : "#94a3b8" }}>{users.suspendedUsers ?? 0} Suspended</span>
              </div>
            </div>

            {/* Internal Accounts & Deposits */}
            <div className="admin-metric-card" onClick={() => navigate("/admin/accounts")} style={{ cursor: "pointer" }}>
              <div className="admin-metric-card__header">
                <span className="admin-metric-card__title">Internal Accounts</span>
                <div className="admin-metric-card__icon" style={{ background: "rgba(14, 165, 233, 0.15)", color: "#38bdf8" }}>
                  🏦
                </div>
              </div>
              <div className="admin-metric-card__value">
                ₹{(accounts.totalInternalBalance || 0).toLocaleString("en-IN")}
              </div>
              <div className="admin-metric-card__subtext">
                <span>{accounts.internalAccounts ?? 0} native accounts</span>
                <span>•</span>
                <span>{accounts.externalAccounts ?? 0} external tracking</span>
              </div>
            </div>

            {/* Transaction Volume & Counts */}
            <div className="admin-metric-card" onClick={() => navigate("/admin/transactions")} style={{ cursor: "pointer" }}>
              <div className="admin-metric-card__header">
                <span className="admin-metric-card__title">Total Ledger Volume</span>
                <div className="admin-metric-card__icon" style={{ background: "rgba(16, 185, 129, 0.15)", color: "#34d399" }}>
                  💳
                </div>
              </div>
              <div className="admin-metric-card__value">
                ₹{(transactions.totalVolume || 0).toLocaleString("en-IN")}
              </div>
              <div className="admin-metric-card__subtext">
                <span style={{ color: "#34d399" }}>{transactions.completedTransactions ?? 0} Completed</span>
                <span>•</span>
                <span style={{ color: transactions.reversedOrFailedTransactions > 0 ? "#f87171" : "#94a3b8" }}>
                  {transactions.reversedOrFailedTransactions ?? 0} Rev/Failed
                </span>
              </div>
            </div>

            {/* Support Desk */}
            <div className="admin-metric-card" onClick={() => navigate("/admin/support")} style={{ cursor: "pointer" }}>
              <div className="admin-metric-card__header">
                <span className="admin-metric-card__title">Support Tickets</span>
                <div className="admin-metric-card__icon" style={{ background: "rgba(245, 158, 11, 0.15)", color: "#fbbf24" }}>
                  🎫
                </div>
              </div>
              <div className="admin-metric-card__value">{support.totalTickets ?? 0}</div>
              <div className="admin-metric-card__subtext">
                <span style={{ color: "#fbbf24", fontWeight: 600 }}>{support.openTickets ?? 0} Open</span>
                <span>•</span>
                <span style={{ color: "#34d399" }}>{support.resolvedTickets ?? 0} Resolved</span>
              </div>
            </div>
          </div>

          {/* Secondary Telemetry: Imports & NexAI */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "1.25rem", marginBottom: "1.75rem" }}>
            {/* Statement Import Telemetry */}
            <div className="admin-metric-card">
              <div className="admin-metric-card__header">
                <span className="admin-metric-card__title">Imported Statement Records</span>
                <span className="admin-badge admin-badge--neutral">Phase 7 ETL</span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: "0.75rem" }}>
                <span style={{ fontSize: "1.75rem", fontWeight: 700, color: "#f8fafc" }}>
                  {imports.totalImportedRows ?? 0}
                </span>
                <span style={{ color: "#94a3b8", fontSize: "0.85rem" }}>rows across {imports.totalBatches ?? 0} batch files</span>
              </div>
              <p style={{ fontSize: "0.78rem", color: "#64748b", margin: 0 }}>
                Imported external records are strictly segregated from simulated core ledger transactions.
              </p>
            </div>

            {/* NexAI Telemetry */}
            <div className="admin-metric-card" onClick={() => navigate("/admin/nexai")} style={{ cursor: "pointer" }}>
              <div className="admin-metric-card__header">
                <span className="admin-metric-card__title">NexAI Assistant Queries</span>
                <span className="admin-badge admin-badge--info">{nexai.activeProvider || "Deterministic Engine"}</span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: "0.75rem" }}>
                <span style={{ fontSize: "1.75rem", fontWeight: 700, color: "#f8fafc" }}>
                  {nexai.totalQueries ?? 0}
                </span>
                <span style={{ color: "#94a3b8", fontSize: "0.85rem" }}>user queries processed</span>
              </div>
              <div className="admin-metric-card__subtext">
                <span style={{ color: nexai.blockedQueries > 0 ? "#f87171" : "#34d399", fontWeight: 600 }}>
                  🛡️ {nexai.blockedQueries ?? 0} Prompt Injections Blocked
                </span>
              </div>
            </div>
          </div>

          {/* Monthly Transaction Trends Chart / Breakdown */}
          <div className="admin-table-card" style={{ padding: "1.5rem", marginBottom: "1.75rem" }}>
            <h2 style={{ fontSize: "1.05rem", fontWeight: 700, color: "#f8fafc", margin: "0 0 1rem 0" }}>
              Monthly Transaction Volume (Simulated Double-Entry Ledger)
            </h2>

            {transactions.monthlyTrends && transactions.monthlyTrends.length > 0 ? (
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                {transactions.monthlyTrends.map((trend) => {
                  const maxVol = Math.max(...transactions.monthlyTrends.map((t) => t.volume), 1);
                  const pct = Math.min(100, Math.round((trend.volume / maxVol) * 100));
                  return (
                    <div key={trend.month} style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                      <span style={{ width: "80px", fontSize: "0.82rem", color: "#94a3b8", fontWeight: 600 }}>
                        {trend.month}
                      </span>
                      <div style={{ flex: 1, background: "rgba(255, 255, 255, 0.05)", height: "20px", borderRadius: "6px", overflow: "hidden", display: "flex" }}>
                        <div
                          style={{
                            width: `${pct}%`,
                            background: "linear-gradient(90deg, #2563EB, #60A5FA)",
                            borderRadius: "6px",
                            transition: "width 0.4s ease"
                          }}
                        />
                      </div>
                      <span style={{ width: "120px", textAlign: "right", fontSize: "0.85rem", fontWeight: 600, color: "#f8fafc" }}>
                        ₹{trend.volume.toLocaleString("en-IN")}
                      </span>
                      <span style={{ width: "65px", textAlign: "right", fontSize: "0.75rem", color: "#64748b" }}>
                        {trend.count} txs
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p style={{ color: "#64748b", fontSize: "0.85rem" }}>No transaction trends recorded yet.</p>
            )}
          </div>

          {/* Operations Quick Action Launcher */}
          <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap" }}>
            <button
              type="button"
              className="admin-btn admin-btn--primary"
              onClick={() => navigate("/admin/users")}
            >
              👥 Manage Customers &amp; Staff
            </button>
            <button
              type="button"
              className="admin-btn admin-btn--secondary"
              onClick={() => navigate("/admin/accounts")}
            >
              🏦 Review Account Opening Applications
            </button>
            <button
              type="button"
              className="admin-btn admin-btn--secondary"
              onClick={() => navigate("/admin/transactions")}
            >
              💳 Inspect Ledger Transactions
            </button>
            <button
              type="button"
              className="admin-btn admin-btn--secondary"
              onClick={() => navigate("/admin/security")}
            >
              🛡️ Security Operations (SOC)
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default AdminDashboardPage;
