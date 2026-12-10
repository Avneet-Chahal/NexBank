import React, { useEffect, useState, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { fetchSecurityEvents, fetchSecuritySummary } from "../../../services/adminService";
import styles from "../AdminPanel.module.css";

function eventStatusBadge(status) {
  const s = (status || "").toUpperCase();
  if (s === "SUCCESS") return styles.badgeGreen;
  if (s === "BLOCKED" || s === "FAILURE" || s === "FAILED") return styles.badgeRed;
  if (s === "WARNING") return styles.badgeAmber;
  return styles.badgeNeutral;
}

export function SecuritySection() {
  const { refreshTick } = useOutletContext() || {};
  const [summary, setSummary] = useState(null);
  const [events, setEvents] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [search, setSearch] = useState("");
  const [eventType, setEventType] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSecurity = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sumRes, evtRes] = await Promise.all([
        fetchSecuritySummary(),
        fetchSecurityEvents({
          search: search.trim() || undefined,
          eventType,
          status: statusFilter,
          page,
          limit: 20
        })
      ]);
      if (sumRes?.success) setSummary(sumRes.data);
      if (evtRes?.success) {
        setEvents(evtRes.data || []);
        setTotal(evtRes.total || 0);
        setTotalPages(evtRes.totalPages || 1);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load security telemetry.");
    } finally {
      setLoading(false);
    }
  }, [search, eventType, statusFilter, page]);

  useEffect(() => {
    loadSecurity();
  }, [loadSecurity, refreshTick]);

  return (
    <div>
      {error && (
        <div className={styles.errorBanner}>
          <span>{error}</span>
          <button type="button" className={`${styles.btnSecondary} ${styles.btnSm}`} onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      {/* Security Summary KPIs */}
      <div className={styles.kpiGrid}>
        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Login Failures</span>
            <span className={`${styles.kpiIcon} ${styles.kpiIconWarn}`}>🔒</span>
          </div>
          <div className={styles.kpiValue}>{summary?.loginFailures ?? 0}</div>
          <div className={`${styles.kpiSub} ${styles.kpiSubMuted}`}>Recorded failed auth attempts</div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Account Locks</span>
            <span className={`${styles.kpiIcon} ${styles.kpiIconDanger}`}>⛔</span>
          </div>
          <div className={styles.kpiValue}>{summary?.accountLocks ?? 0}</div>
          <div className={`${styles.kpiSub} ${styles.kpiSubDanger}`}>Brute-force / admin lockouts</div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Prompt Injections Blocked</span>
            <span className={`${styles.kpiIcon} ${styles.kpiIconWarn}`}>🛡</span>
          </div>
          <div className={styles.kpiValue}>{summary?.promptInjections ?? 0}</div>
          <div className={styles.kpiSub}>NexAI security guardrails</div>
        </div>

        <div className={styles.kpiCard}>
          <div className={styles.kpiTop}>
            <span className={styles.kpiLabel}>Admin Audit Actions</span>
            <span className={styles.kpiIcon}>📋</span>
          </div>
          <div className={styles.kpiValue}>{summary?.adminActions ?? 0}</div>
          <div className={styles.kpiSub}>
            {summary?.sessionRevocations ?? 0} session revocations
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className={styles.controlsBar}>
        <div className={styles.searchInputWrap}>
          <span className={styles.searchInputIcon}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="15" height="15">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </span>
          <input
            type="search"
            className={`${styles.input} ${styles.inputWithIcon}`}
            placeholder="Search email, IP address, or action..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className={styles.filtersRight}>
          <select
            className={styles.select}
            value={eventType}
            onChange={(e) => {
              setEventType(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Event Types</option>
            <option value="ADMIN_ACTION">ADMIN_ACTION</option>
            <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
            <option value="LOGIN_FAILED">LOGIN_FAILED</option>
            <option value="ACCOUNT_LOCKED">ACCOUNT_LOCKED</option>
            <option value="SESSION_REVOKED">SESSION_REVOKED</option>
            <option value="PASSWORD_CHANGED">PASSWORD_CHANGED</option>
            <option value="PROMPT_INJECTION_BLOCKED">PROMPT_INJECTION_BLOCKED</option>
          </select>

          <select
            className={styles.select}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Outcomes</option>
            <option value="SUCCESS">SUCCESS</option>
            <option value="FAILURE">FAILURE</option>
            <option value="BLOCKED">BLOCKED</option>
          </select>

          <span className={styles.resultCount}>
            Showing {events.length} of {total}
          </span>
        </div>
      </div>

      {/* Audit Log Table */}
      <div className={styles.card}>
        <div className={styles.tableWrap}>
          {loading && events.length === 0 ? (
            <div className={styles.loadingBox}>
              <div className={styles.spinner} />
              Loading security audit trail...
            </div>
          ) : events.length === 0 ? (
            <div className={styles.emptyBox}>No security events match your filters.</div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Event Type</th>
                  <th>Actor / Email</th>
                  <th>IP Address</th>
                  <th>Details</th>
                  <th>Status</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev._id}>
                    <td className={`${styles.cellPrimary} ${styles.mono}`}>{ev.eventType}</td>
                    <td>
                      <div>{ev.user?.name || "System"}</div>
                      <div className={styles.cellSecondary}>{ev.user?.email || ev.userEmail || "—"}</div>
                    </td>
                    <td className={styles.mono}>{ev.ipAddress || "—"}</td>
                    <td>
                      <div className={styles.cellPrimary}>{ev.metadata?.action || "—"}</div>
                      {ev.metadata?.reason && (
                        <div className={styles.cellSecondary}>{ev.metadata.reason}</div>
                      )}
                    </td>
                    <td>
                      <span className={`${styles.badge} ${eventStatusBadge(ev.status)}`}>
                        {ev.status}
                      </span>
                    </td>
                    <td className={styles.cellSecondary}>
                      {ev.timestamp ? new Date(ev.timestamp).toLocaleString("en-IN") : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className={styles.pagination}>
          <span>Page {page} of {totalPages}</span>
          <div className={styles.paginationBtns}>
            <button
              type="button"
              className={`${styles.btnSecondary} ${styles.btnSm}`}
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className={`${styles.btnSecondary} ${styles.btnSm}`}
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SecuritySection;
