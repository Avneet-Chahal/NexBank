import React, { useState, useEffect } from "react";
import { fetchSecurityActivity } from "../../services/securityService";

const EVENT_TYPE_OPTIONS = [
  { value: "ALL", label: "All Activity Types" },
  { value: "LOGIN_SUCCESS", label: "Successful Sign In" },
  { value: "LOGIN_FAILED", label: "Failed Sign In Attempt" },
  { value: "PASSWORD_CHANGED", label: "Password Changed" },
  { value: "PASSWORD_RESET_REQUESTED", label: "Password Reset Requested" },
  { value: "PASSWORD_RESET_COMPLETED", label: "Password Reset Completed" },
  { value: "SESSION_REVOKED", label: "Session Revoked" },
  { value: "LOGOUT_ALL", label: "Sign Out All Devices" },
  { value: "ACCOUNT_LOCKED", label: "Account Lock Event" },
  { value: "CARD_FROZEN", label: "Card Frozen / Unfrozen" },
  { value: "CARD_BLOCKED", label: "Card Permanently Blocked" },
  { value: "SENSITIVE_ACTION_VERIFIED", label: "Sensitive Re-Authentication" }
];

const STATUS_OPTIONS = [
  { value: "ALL", label: "All Statuses" },
  { value: "SUCCESS", label: "Success" },
  { value: "FAILED", label: "Failed" },
  { value: "WARNING", label: "Security Alert / Warning" }
];

export function SecurityActivity() {
  const [logs, setLogs] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });
  const [eventType, setEventType] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadActivity = async (targetPage = 1) => {
    setIsLoading(true);
    try {
      const params = {
        page: targetPage,
        limit: 15,
        eventType,
        status
      };
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await fetchSecurityActivity(params);
      if (res && res.data) {
        setLogs(res.data);
        if (res.pagination) {
          setPagination(res.pagination);
        }
      }
    } catch (err) {
      console.warn("Failed to load security activity logs:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadActivity(1);
  }, [eventType, status, startDate, endDate]);

  const getEventBadge = (type, logStatus) => {
    let label = type.replace(/_/g, " ");
    let variant = "info";

    switch (type) {
      case "LOGIN_SUCCESS":
        label = "Sign In Success";
        variant = "success";
        break;
      case "LOGIN_FAILED":
        label = "Failed Sign In";
        variant = "danger";
        break;
      case "PASSWORD_CHANGED":
        label = "Password Changed";
        variant = "success";
        break;
      case "PASSWORD_RESET_REQUESTED":
        label = "Reset Requested";
        variant = "warning";
        break;
      case "PASSWORD_RESET_COMPLETED":
        label = "Password Reset";
        variant = "success";
        break;
      case "ACCOUNT_LOCKED":
        label = "Account Locked";
        variant = "danger";
        break;
      case "CARD_BLOCKED":
        label = "Card Blocked";
        variant = "danger";
        break;
      case "CARD_FROZEN":
        label = "Card Controls";
        variant = "warning";
        break;
      case "SESSION_REVOKED":
      case "LOGOUT_ALL":
        label = "Session Revoked";
        variant = "neutral";
        break;
      case "SENSITIVE_ACTION_VERIFIED":
        label = logStatus === "SUCCESS" ? "Re-Auth Verified" : "Re-Auth Failed";
        variant = logStatus === "SUCCESS" ? "success" : "danger";
        break;
      default:
        break;
    }

    return <span className={`nex-event-badge nex-event-badge--${variant}`}>{label}</span>;
  };

  const formatTimestamp = (dateStr) => {
    if (!dateStr) return "N/A";
    const d = new Date(dateStr);
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
  };

  const resetFilters = () => {
    setEventType("ALL");
    setStatus("ALL");
    setStartDate("");
    setEndDate("");
  };

  return (
    <div className="nex-security-card nex-activity-card">
      <div className="nex-security-card__header">
        <div>
          <h3 className="nex-security-card__title">Security Audit Log & Activity History</h3>
          <p className="nex-security-card__subtitle">
            Immutable log of all authentication events, device sessions, and account protection actions.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="nex-activity-filters">
        <div className="nex-filter-group">
          <label className="nex-filter-label" htmlFor="eventTypeSelect">Event Type</label>
          <select
            id="eventTypeSelect"
            className="nex-filter-select"
            value={eventType}
            onChange={(e) => setEventType(e.target.value)}
          >
            {EVENT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div className="nex-filter-group">
          <label className="nex-filter-label" htmlFor="statusSelect">Outcome</label>
          <select
            id="statusSelect"
            className="nex-filter-select"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>

        <div className="nex-filter-group">
          <label className="nex-filter-label" htmlFor="startDateInput">From Date</label>
          <input
            id="startDateInput"
            type="date"
            className="nex-filter-input"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>

        <div className="nex-filter-group">
          <label className="nex-filter-label" htmlFor="endDateInput">To Date</label>
          <input
            id="endDateInput"
            type="date"
            className="nex-filter-input"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>

        {(eventType !== "ALL" || status !== "ALL" || startDate || endDate) && (
          <button
            type="button"
            className="nex-btn nex-btn--sm nex-btn--secondary nex-filter-clear-btn"
            onClick={resetFilters}
          >
            Clear Filters
          </button>
        )}
      </div>

      {/* Activity Table */}
      {isLoading ? (
        <div className="nex-security-loading">
          <span className="nex-spinner" />
          <p>Retrieving security activity records...</p>
        </div>
      ) : logs.length === 0 ? (
        <div className="nex-security-empty">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="40" height="40">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <line x1="9" y1="9" x2="15" y2="9" />
            <line x1="9" y1="13" x2="15" y2="13" />
            <line x1="9" y1="17" x2="11" y2="17" />
          </svg>
          <p>No security events matching the selected criteria.</p>
        </div>
      ) : (
        <div className="nex-activity-table-wrap">
          <table className="nex-activity-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Security Event</th>
                <th>Status</th>
                <th>IP Address</th>
                <th>Device / Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const metadataStr = log.metadata
                  ? Object.entries(log.metadata)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join(", ")
                  : "";

                return (
                  <tr key={log.id || log._id}>
                    <td className="nex-activity-cell--time">
                      {formatTimestamp(log.timestamp)}
                    </td>
                    <td>{getEventBadge(log.eventType, log.status)}</td>
                    <td>
                      <span className={`nex-status-indicator nex-status-indicator--${log.status ? log.status.toLowerCase() : "success"}`}>
                        {log.status || "SUCCESS"}
                      </span>
                    </td>
                    <td className="nex-activity-cell--ip">
                      <code>{log.ipAddress || "127.0.0.1"}</code>
                    </td>
                    <td className="nex-activity-cell--meta">
                      {metadataStr || log.userAgent || "Authentication checkpoint verified"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      {pagination.totalPages > 1 && (
        <div className="nex-pagination-footer">
          <button
            type="button"
            className="nex-btn nex-btn--sm nex-btn--secondary"
            disabled={pagination.page <= 1 || isLoading}
            onClick={() => loadActivity(pagination.page - 1)}
          >
            ← Previous
          </button>
          <span className="nex-pagination-info">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} events)
          </span>
          <button
            type="button"
            className="nex-btn nex-btn--sm nex-btn--secondary"
            disabled={pagination.page >= pagination.totalPages || isLoading}
            onClick={() => loadActivity(pagination.page + 1)}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}

export default SecurityActivity;
