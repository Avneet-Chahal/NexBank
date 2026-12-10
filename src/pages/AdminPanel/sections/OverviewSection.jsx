import React, { useEffect, useState, useCallback } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";
import {
  fetchAdminDashboard,
  fetchAdminUsers,
  fetchAdminApplications,
  fetchAdminAccounts,
  fetchAdminTransactions,
  fetchSecurityEvents,
  fetchSecuritySummary
} from "../../../services/adminService";
import styles from "../AdminPanel.module.css";

function formatINR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(num);
}

function getStatusBadgeClass(status) {
  const s = (status || "").toLowerCase();
  if (s === "completed" || s === "active" || s === "success") return styles.badgeGreen;
  if (s === "pending" || s === "under review" || s === "warning") return styles.badgeAmber;
  if (s === "failed" || s === "cancelled" || s === "suspended" || s === "deactivated" || s === "blocked") {
    return styles.badgeRed;
  }
  if (s === "reversed") return styles.badgeBlue;
  return styles.badgeNeutral;
}

export function OverviewSection() {
  const navigate = useNavigate();
  const { refreshTick } = useOutletContext() || {};
  const [dateFilter, setDateFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [dashboard, setDashboard] = useState(null);
  const [dataSource, setDataSource] = useState("");
  const [pendingAppsCount, setPendingAppsCount] = useState(0);
  const [suspendedAccountsCount, setSuspendedAccountsCount] = useState(0);
  const [recentUsers, setRecentUsers] = useState([]);
  const [recentTransactions, setRecentTransactions] = useState([]);
  const [recentEvents, setRecentEvents] = useState([]);
  const [securitySummary, setSecuritySummary] = useState(null);

  const loadOverview = useCallback(async () => {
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

      const [dashRes, usersRes, appsRes, suspAccRes, txRes, secEvtRes, secSumRes] = await Promise.all([
        fetchAdminDashboard(dashParams),
        fetchAdminUsers({ limit: 5, sortBy: "createdAt", sortOrder: "desc" }),
        fetchAdminApplications({ status: "Pending", limit: 1 }),
        fetchAdminAccounts({ status: "Suspended", limit: 1 }),
        fetchAdminTransactions({ limit: 6 }),
        fetchSecurityEvents({ limit: 6 }),
        fetchSecuritySummary()
      ]);

      if (dashRes?.success) {
        setDashboard(dashRes.data);
        setDataSource(dashRes.source || "Live Database");
      }
      setRecentUsers(usersRes?.data || []);
      setPendingAppsCount(appsRes?.total ?? 0);
      setSuspendedAccountsCount(suspAccRes?.total ?? 0);
      setRecentTransactions(txRes?.data || []);
      setRecentEvents(secEvtRes?.data || []);
      setSecuritySummary(secSumRes?.data || null);
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load overview metrics.");
    } finally {
      setLoading(false);
    }
  }, [dateFilter]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview, refreshTick]);

  const users = dashboard?.users || {};
  const accounts = dashboard?.accounts || {};
  const transactions = dashboard?.transactions || {};
  const support = dashboard?.support || {};

  const systemAlerts = [];
  if (pendingAppsCount > 0) {
    systemAlerts.push({
      id: "alert-apps",
      level: "warn",
      title: `${pendingAppsCount} Pending Account Application${pendingAppsCount > 1 ? "s" : ""}`,
      desc: "Customer applications awaiting administrative review.",
      actionLabel: "Review",
      onAction: () => navigate("/admin-panel/accounts?tab=applications")
    });
  }
  if (suspendedAccountsCount > 0) {
    systemAlerts.push({
      id: "alert-susp-acc",
      level: "danger",
      title: `${suspendedAccountsCount} Suspended Bank Account${suspendedAccountsCount > 1 ? "s" : ""}`,
      desc: "Accounts currently frozen or restricted from transactions.",
      actionLabel: "Inspect",
      onAction: () => navigate("/admin-panel/accounts")
    });
  }
  if ((support.openTickets || 0) > 0) {
    systemAlerts.push({
      id: "alert-tickets",
      level: "warn",
      title: `${support.openTickets} Open Support Ticket${support.openTickets > 1 ? "s" : ""}`,
      desc: "Customer inquiries requiring agent assignment or response.",
      actionLabel: "Open Desk",
      onAction: () => navigate("/admin-panel/support")
    });
  }
  if ((securitySummary?.accountLocks || 0) > 0 || (securitySummary?.loginFailures || 0) > 0) {
    systemAlerts.push({
      id: "alert-sec",
      level: "danger",
      title: `Security Events: ${securitySummary?.loginFailures || 0} Login Failures, ${securitySummary?.accountLocks || 0} Locks`,
      desc: "Monitor authentication anomalies in Security Monitoring.",
      actionLabel: "View Logs",
      onAction: () => navigate("/admin-panel/security")
    });
  }

  return (
    <div>
      {/* Filter / Source Bar */}
      <div className={styles.controlsBar}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
          <span className={`${styles.badge} ${styles.badgeGreen}`}>
            {dataSource || "MongoDB Live"}
          </span>
          <span className={styles.resultCount}>
            Real-time database telemetry
          </span>
        </div>

        <div className={styles.filtersRight}>
          <select
            className={styles.select}
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            aria-label="Filter dashboard metrics by date"
          >
            <option value="all">All Time History</option>
            <option value="30d">Last 30 Days</option>
            <option value="7d">Last 7 Days</option>
          </select>
        </div>
      </div>

      {error && (
        <div className={styles.errorBanner}>
          <span><strong>Error:</strong> {error}</span>
          <button type="button" className={`${styles.btnSecondary} ${styles.btnSm}`} onClick={loadOverview}>
            Retry
          </button>
        </div>
      )}

      {loading && !dashboard ? (
        <div className={styles.loadingBox}>
          <div className={styles.spinner} />
          Loading banking operations overview...
        </div>
      ) : (
        <>
          {/* 8 Required KPI Cards */}
          <div className={styles.kpiGrid}>
            <div
              className={`${styles.kpiCard} ${styles.kpiCardClickable}`}
              onClick={() => navigate("/admin-panel/customers")}
            >
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Total Registered Users</span>
                <span className={styles.kpiIcon}>👥</span>
              </div>
              <div className={styles.kpiValue}>{users.totalUsers ?? 0}</div>
              <div className={styles.kpiSub}>
                {users.customers ?? 0} customers • {users.admins ?? 0} admins
              </div>
            </div>

            <div
              className={`${styles.kpiCard} ${styles.kpiCardClickable}`}
              onClick={() => navigate("/admin-panel/customers")}
            >
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Active Users</span>
                <span className={styles.kpiIcon}>✓</span>
              </div>
              <div className={styles.kpiValue}>{users.activeUsers ?? 0}</div>
              <div className={styles.kpiSub}>
                Verified active accounts
              </div>
            </div>

            <div
              className={`${styles.kpiCard} ${styles.kpiCardClickable}`}
              onClick={() => navigate("/admin-panel/customers")}
            >
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Suspended Users</span>
                <span className={`${styles.kpiIcon} ${(users.suspendedUsers || 0) > 0 ? styles.kpiIconDanger : ""}`}>⚠</span>
              </div>
              <div className={styles.kpiValue}>{users.suspendedUsers ?? 0}</div>
              <div className={`${styles.kpiSub} ${(users.suspendedUsers || 0) > 0 ? styles.kpiSubDanger : styles.kpiSubMuted}`}>
                {(users.suspendedUsers || 0) > 0 ? "Restricted user access" : "No suspended users"}
              </div>
            </div>

            <div
              className={`${styles.kpiCard} ${styles.kpiCardClickable}`}
              onClick={() => navigate("/admin-panel/accounts")}
            >
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Total Accounts</span>
                <span className={styles.kpiIcon}>🏦</span>
              </div>
              <div className={styles.kpiValue}>{accounts.totalAccounts ?? 0}</div>
              <div className={styles.kpiSub}>
                {formatINR(accounts.totalInternalBalance)} internal balance
              </div>
            </div>

            <div
              className={`${styles.kpiCard} ${styles.kpiCardClickable}`}
              onClick={() => navigate("/admin-panel/transactions")}
            >
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Total Transactions</span>
                <span className={styles.kpiIcon}>₹</span>
              </div>
              <div className={styles.kpiValue}>{transactions.totalTransactions ?? 0}</div>
              <div className={styles.kpiSub}>
                Volume: {formatINR(transactions.totalVolume)}
              </div>
            </div>

            <div
              className={`${styles.kpiCard} ${styles.kpiCardClickable}`}
              onClick={() => navigate("/admin-panel/transactions")}
            >
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Completed Transactions</span>
                <span className={styles.kpiIcon}>⇄</span>
              </div>
              <div className={styles.kpiValue}>{transactions.completedTransactions ?? 0}</div>
              <div className={`${styles.kpiSub} ${styles.kpiSubMuted}`}>
                {transactions.reversedOrFailedTransactions ?? 0} reversed or failed
              </div>
            </div>

            <div
              className={`${styles.kpiCard} ${styles.kpiCardClickable}`}
              onClick={() => navigate("/admin-panel/transactions")}
            >
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Pending Transactions</span>
                <span className={`${styles.kpiIcon} ${(transactions.pendingTransactions || 0) > 0 ? styles.kpiIconWarn : ""}`}>⏳</span>
              </div>
              <div className={styles.kpiValue}>{transactions.pendingTransactions ?? 0}</div>
              <div className={`${styles.kpiSub} ${(transactions.pendingTransactions || 0) > 0 ? styles.kpiSubWarn : styles.kpiSubMuted}`}>
                {(transactions.pendingTransactions || 0) > 0 ? "Awaiting settlement" : "No pending entries"}
              </div>
            </div>

            <div
              className={`${styles.kpiCard} ${styles.kpiCardClickable}`}
              onClick={() => navigate("/admin-panel/support")}
            >
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Open Support Tickets</span>
                <span className={`${styles.kpiIcon} ${(support.openTickets || 0) > 0 ? styles.kpiIconWarn : ""}`}>💬</span>
              </div>
              <div className={styles.kpiValue}>{support.openTickets ?? 0}</div>
              <div className={`${styles.kpiSub} ${(support.openTickets || 0) > 0 ? styles.kpiSubWarn : styles.kpiSubMuted}`}>
                {support.totalTickets ?? 0} total • {support.resolvedTickets ?? 0} resolved
              </div>
            </div>
          </div>

          {/* Row 1: Recent User Registrations + System Alerts */}
          <div className={styles.twoColGrid} style={{ marginBottom: "1.25rem" }}>
            <section className={styles.card} style={{ marginBottom: 0 }}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>Recent User Registrations</h2>
                  <p className={styles.cardSubtitle}>Latest registered accounts from the database</p>
                </div>
                <button
                  type="button"
                  className={`${styles.btnSecondary} ${styles.btnSm}`}
                  onClick={() => navigate("/admin-panel/customers")}
                >
                  Manage Users
                </button>
              </div>
              <div className={styles.tableWrap}>
                {recentUsers.length === 0 ? (
                  <div className={styles.emptyBox}>No registered users found.</div>
                ) : (
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th>Registered</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentUsers.map((u) => (
                        <tr key={u._id}>
                          <td>
                            <div className={styles.cellPrimary}>{u.name}</div>
                            <div className={styles.cellSecondary}>{u.email}</div>
                          </td>
                          <td>
                            <span className={`${styles.badge} ${u.role === "admin" ? styles.badgeBlue : styles.badgeNeutral}`}>
                              {u.role}
                            </span>
                          </td>
                          <td>
                            <span className={`${styles.badge} ${getStatusBadgeClass(u.accountStatus || "Active")}`}>
                              {u.accountStatus || "Active"}
                            </span>
                          </td>
                          <td className={styles.cellSecondary}>
                            {u.createdAt
                              ? new Date(u.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                              : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            <section className={styles.card} style={{ marginBottom: 0 }}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>System Alerts</h2>
                  <p className={styles.cardSubtitle}>Security alerts and pending operational items</p>
                </div>
              </div>
              <div className={styles.cardBody}>
                {systemAlerts.length === 0 ? (
                  <div className={styles.alertItem}>
                    <div>
                      <div className={styles.alertTitle}>All Systems Nominal</div>
                      <div className={styles.alertDesc}>No pending applications, open tickets, or security alerts.</div>
                    </div>
                    <span className={`${styles.badge} ${styles.badgeGreen}`}>Healthy</span>
                  </div>
                ) : (
                  <div className={styles.alertList}>
                    {systemAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className={`${styles.alertItem} ${
                          alert.level === "danger" ? styles.alertItemDanger : styles.alertItemWarn
                        }`}
                      >
                        <div>
                          <div className={styles.alertTitle}>{alert.title}</div>
                          <div className={styles.alertDesc}>{alert.desc}</div>
                        </div>
                        <button
                          type="button"
                          className={`${styles.btnSecondary} ${styles.btnSm}`}
                          onClick={alert.onAction}
                        >
                          {alert.actionLabel}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Row 2: Recent Transactions + Recent Administrative Activity */}
          <div className={styles.twoColGrid}>
            <section className={styles.card} style={{ marginBottom: 0 }}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>Recent Transactions</h2>
                  <p className={styles.cardSubtitle}>Latest ledger entries from the database</p>
                </div>
                <button
                  type="button"
                  className={`${styles.btnSecondary} ${styles.btnSm}`}
                  onClick={() => navigate("/admin-panel/transactions")}
                >
                  View All
                </button>
              </div>

              <div className={styles.tableWrap}>
                {recentTransactions.length === 0 ? (
                  <div className={styles.emptyBox}>No transactions found in the ledger.</div>
                ) : (
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Reference</th>
                        <th>Type</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentTransactions.map((tx) => (
                        <tr key={tx._id || tx.transactionId}>
                          <td>
                            <div className={`${styles.cellPrimary} ${styles.mono}`}>{tx.transactionId}</div>
                            <div className={styles.cellSecondary}>{tx.user?.name || tx.title || "Customer"}</div>
                          </td>
                          <td className={styles.cellSecondary}>{tx.type || tx.category || "Transfer"}</td>
                          <td className={styles.cellPrimary}>
                            {tx.type === "income" || tx.type === "credit" ? "+" : "-"}
                            {formatINR(tx.amount)}
                          </td>
                          <td>
                            <span className={`${styles.badge} ${getStatusBadgeClass(tx.status)}`}>
                              {tx.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </section>

            <section className={styles.card} style={{ marginBottom: 0 }}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>Recent Administrative Activity</h2>
                  <p className={styles.cardSubtitle}>Latest audit and security events</p>
                </div>
                <button
                  type="button"
                  className={`${styles.btnSecondary} ${styles.btnSm}`}
                  onClick={() => navigate("/admin-panel/security")}
                >
                  Audit Log
                </button>
              </div>
              <div className={styles.cardBody}>
                {recentEvents.length === 0 ? (
                  <div className={styles.emptyBox} style={{ padding: "1rem" }}>
                    No recent administrative or security activity recorded.
                  </div>
                ) : (
                  <div className={styles.alertList}>
                    {recentEvents.map((ev) => (
                      <div key={ev._id} className={styles.alertItem}>
                        <div>
                          <div className={styles.alertTitle}>
                            {ev.eventType} {ev.metadata?.action ? `• ${ev.metadata.action}` : ""}
                          </div>
                          <div className={styles.alertDesc}>
                            {ev.user?.email || ev.userEmail || "System"} •{" "}
                            {ev.timestamp ? new Date(ev.timestamp).toLocaleString("en-IN") : ""}
                          </div>
                        </div>
                        <span className={`${styles.badge} ${getStatusBadgeClass(ev.status)}`}>
                          {ev.status}
                        </span>
                      </div>
                    ))}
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

export default OverviewSection;
