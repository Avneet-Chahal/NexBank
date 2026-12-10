import React, { useEffect, useState, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { fetchAdminDashboard, fetchNexAiAnalytics } from "../../../services/adminService";
import styles from "../AdminPanel.module.css";

function formatINR(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(amount || 0));
}

export function AnalyticsSection() {
  const { refreshTick } = useOutletContext() || {};
  const [dateFilter, setDateFilter] = useState("all");
  const [dashboard, setDashboard] = useState(null);
  const [nexAi, setNexAi] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const dashParams = {};
      if (dateFilter === "7d") {
        const d = new Date();
        d.setDate(d.getDate() - 7);
        dashParams.startDate = d.toISOString();
      } else if (dateFilter === "30d") {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        dashParams.startDate = d.toISOString();
      }

      const [dashRes, aiRes] = await Promise.all([
        fetchAdminDashboard(dashParams),
        fetchNexAiAnalytics()
      ]);
      if (dashRes?.success) setDashboard(dashRes.data);
      if (aiRes?.success) setNexAi(aiRes.data);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load analytics.");
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics, refreshTick]);

  const monthlyTrends = dashboard?.transactions?.monthlyTrends || [];
  const maxVolume = Math.max(1, ...monthlyTrends.map((m) => Number(m.volume || 0)));
  const queryTypes = nexAi?.queryTypes || [];
  const maxQueries = Math.max(1, ...queryTypes.map((q) => Number(q.count || 0)));

  return (
    <div>
      <div className={styles.controlsBar}>
        <div className={styles.resultCount}>
          Real-time banking, user, account, and AI analytics
        </div>
        <div className={styles.filtersRight}>
          <select
            className={styles.select}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter analytics by date range"
          >
            <option value="all">All Time History</option>
            <option value="30d">Last 30 Days</option>
            <option value="7d">Last 7 Days</option>
          </select>
        </div>
      </div>

      {error && (
        <div className={styles.errorBanner}>
          <span>{error}</span>
          <button type="button" className={`${styles.btnSecondary} ${styles.btnSm}`} onClick={loadAnalytics}>
            Retry
          </button>
        </div>
      )}

      {loading && !dashboard ? (
        <div className={styles.loadingBox}>
          <div className={styles.spinner} />
          Aggregating banking &amp; AI analytics...
        </div>
      ) : (
        <>
          <div className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Active vs Suspended Users</span>
                <span className={styles.kpiIcon}>👥</span>
              </div>
              <div className={styles.kpiValue}>
                {dashboard?.users?.activeUsers ?? 0} / {dashboard?.users?.suspendedUsers ?? 0}
              </div>
              <div className={styles.kpiSub}>
                {dashboard?.users?.totalUsers ?? 0} total registered users
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Total Accounts &amp; Balance</span>
                <span className={styles.kpiIcon}>🏦</span>
              </div>
              <div className={styles.kpiValue}>{dashboard?.accounts?.totalAccounts ?? 0}</div>
              <div className={styles.kpiSub}>
                {formatINR(dashboard?.accounts?.totalInternalBalance)} internal balance
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Support Ticket Resolution</span>
                <span className={styles.kpiIcon}>💬</span>
              </div>
              <div className={styles.kpiValue}>
                {dashboard?.support?.resolvedTickets ?? 0} / {dashboard?.support?.totalTickets ?? 0}
              </div>
              <div className={styles.kpiSub}>
                {dashboard?.support?.openTickets ?? 0} open • {dashboard?.support?.inReviewTickets ?? 0} in review
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Statement Import Batches</span>
                <span className={styles.kpiIcon}>📄</span>
              </div>
              <div className={styles.kpiValue}>{dashboard?.imports?.totalBatches ?? 0}</div>
              <div className={styles.kpiSub}>
                {dashboard?.imports?.totalImportedRows ?? 0} imported ledger rows
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>NexAI Total Queries</span>
                <span className={styles.kpiIcon}>✨</span>
              </div>
              <div className={styles.kpiValue}>{nexAi?.totalQueries ?? 0}</div>
              <div className={styles.kpiSub}>
                {nexAi?.totalResponses ?? 0} assistant responses
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Active AI Provider</span>
                <span className={styles.kpiIcon}>⚙</span>
              </div>
              <div className={styles.kpiValue} style={{ fontSize: "1.15rem" }}>
                {nexAi?.activeProvider || "Deterministic"}
              </div>
              <div className={styles.kpiSub}>
                ~{nexAi?.estimatedAvgLatencyMs ?? 0}ms avg latency
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Blocked AI Injections</span>
                <span className={`${styles.kpiIcon} ${styles.kpiIconWarn}`}>🛡</span>
              </div>
              <div className={styles.kpiValue}>{nexAi?.blockedRequests ?? 0}</div>
              <div className={`${styles.kpiSub} ${styles.kpiSubMuted}`}>
                Privacy-preserving telemetry
              </div>
            </div>
          </div>

          <div className={styles.twoColGrid}>
            {/* Monthly Transaction Volume */}
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>Monthly Transaction Volume</h2>
                  <p className={styles.cardSubtitle}>Aggregated from MongoDB Transaction collection</p>
                </div>
              </div>
              <div className={styles.cardBody}>
                {monthlyTrends.length === 0 ? (
                  <div className={styles.emptyBox}>No monthly transaction history available yet.</div>
                ) : (
                  <div className={styles.barChart}>
                    {monthlyTrends.map((item) => {
                      const pct = Math.round((Number(item.volume || 0) / maxVolume) * 100);
                      return (
                        <div key={item.month} className={styles.barRow}>
                          <span className={styles.mono}>{item.month}</span>
                          <div className={styles.barTrack}>
                            <div className={styles.barFill} style={{ width: `${pct}%` }} />
                          </div>
                          <span className={styles.cellPrimary} style={{ textAlign: "right" }}>
                            {formatINR(item.volume)} ({item.count})
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* NexAI Query Breakdown */}
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>NexAI Query Categories</h2>
                  <p className={styles.cardSubtitle}>Aggregate counts without exposing private chats</p>
                </div>
              </div>
              <div className={styles.cardBody}>
                {queryTypes.length === 0 ? (
                  <div className={styles.emptyBox}>No NexAI query telemetry recorded yet.</div>
                ) : (
                  <div className={styles.barChart}>
                    {queryTypes.map((qt) => {
                      const pct = Math.round((Number(qt.count || 0) / maxQueries) * 100);
                      return (
                        <div key={qt.type} className={styles.barRow}>
                          <span className={styles.cellSecondary}>{qt.type}</span>
                          <div className={styles.barTrack}>
                            <div className={styles.barFill} style={{ width: `${pct}%` }} />
                          </div>
                          <span className={styles.cellPrimary} style={{ textAlign: "right" }}>
                            {qt.count} queries
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default AnalyticsSection;
