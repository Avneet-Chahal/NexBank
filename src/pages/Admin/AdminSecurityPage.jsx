import React, { useState, useEffect, useCallback } from "react";
import {
  ShieldAlert,
  Search,
  Filter,
  RefreshCw,
  AlertTriangle,
  Lock,
  UserX,
  KeyRound,
  FileText,
  Eye,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight
} from "./AdminIcons";
import { fetchSecurityEvents, fetchSecuritySummary } from "../../services/adminService";
import "./Admin.css";

export default function AdminSecurityPage() {
  const [events, setEvents] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters & Pagination
  const [eventTypeFilter, setEventTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setPages] = useState(1);
  const [totalEvents, setTotalEvents] = useState(0);

  // Inspect Modal
  const [inspectModal, setInspectModal] = useState({ open: false, event: null });

  const loadSummary = useCallback(async () => {
    try {
      const res = await fetchSecuritySummary();
      if (res?.success) {
        setSummary(res.data);
      }
    } catch (err) {
      console.warn("Could not load security summary:", err.message);
    }
  }, []);

  const loadEvents = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = {
        page,
        limit: 15,
        eventType: eventTypeFilter !== "all" ? eventTypeFilter : undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        search: searchQuery.trim() || undefined
      };

      const res = await fetchSecurityEvents(params);
      if (res?.success) {
        setEvents(res.data || []);
        setTotalEvents(res.total || 0);
        setPages(res.totalPages || 1);
      }
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message || "Failed to load security audit events.");
    } finally {
      setLoading(false);
    }
  }, [page, eventTypeFilter, statusFilter, searchQuery]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    loadEvents();
  };

  const getSeverity = (event) => {
    const type = event.eventType;
    const status = event.status;
    if (type === "ACCOUNT_LOCKED" || type === "PROMPT_INJECTION_BLOCKED") {
      return { level: "CRITICAL", badgeClass: "badge-rejected" };
    }
    if (type === "LOGIN_FAILED" || status === "FAILURE") {
      return { level: "WARNING", badgeClass: "badge-under-review" };
    }
    return { level: "INFO", badgeClass: "badge-active" };
  };

  return (
    <div className="admin-page">
      {/* Page Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">Security & SOC Audit Stream</h1>
          <p className="admin-page-subtitle">
            Deterministic threat classification, authentication audit logs, and administrative action oversight.
          </p>
        </div>
        <div className="admin-header-actions">
          <button
            className="admin-btn admin-btn-secondary"
            onClick={() => {
              loadSummary();
              loadEvents();
            }}
            disabled={loading}
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh Telemetry
          </button>
        </div>
      </div>

      {/* Security Incident Summary Cards */}
      {summary && (
        <div className="admin-stats-grid" style={{ marginBottom: "2rem" }}>
          <div className="admin-stat-card">
            <div className="stat-card-header">
              <span className="stat-card-title">Failed Logins</span>
              <div className="stat-card-icon" style={{ background: "rgba(239, 68, 68, 0.15)", color: "#ef4444" }}>
                <AlertTriangle size={20} />
              </div>
            </div>
            <div className="stat-card-value">{summary.loginFailures ?? 0}</div>
            <div className="stat-card-note">Brute-force monitoring trigger</div>
          </div>

          <div className="admin-stat-card">
            <div className="stat-card-header">
              <span className="stat-card-title">Account Locks</span>
              <div className="stat-card-icon" style={{ background: "rgba(245, 158, 11, 0.15)", color: "#f59e0b" }}>
                <Lock size={20} />
              </div>
            </div>
            <div className="stat-card-value">{summary.accountLocks ?? 0}</div>
            <div className="stat-card-note">5-attempt lockout defense</div>
          </div>

          <div className="admin-stat-card">
            <div className="stat-card-header">
              <span className="stat-card-title">Session Revocations</span>
              <div className="stat-card-icon" style={{ background: "rgba(37, 99, 235, 0.15)", color: "var(--primary-400)" }}>
                <UserX size={20} />
              </div>
            </div>
            <div className="stat-card-value">{summary.sessionRevocations ?? 0}</div>
            <div className="stat-card-note">Emergency customer / admin logouts</div>
          </div>

          <div className="admin-stat-card">
            <div className="stat-card-header">
              <span className="stat-card-title">Password Changes</span>
              <div className="stat-card-icon" style={{ background: "rgba(16, 185, 129, 0.15)", color: "#10b981" }}>
                <KeyRound size={20} />
              </div>
            </div>
            <div className="stat-card-value">{summary.passwordChanges ?? 0}</div>
            <div className="stat-card-note">Credential rotations tracked</div>
          </div>

          <div className="admin-stat-card">
            <div className="stat-card-header">
              <span className="stat-card-title">Prompt Injections</span>
              <div className="stat-card-icon" style={{ background: "rgba(225, 29, 72, 0.15)", color: "#e11d48" }}>
                <ShieldAlert size={20} />
              </div>
            </div>
            <div className="stat-card-value">{summary.promptInjections ?? 0}</div>
            <div className="stat-card-note">NexAI boundary firewall blocks</div>
          </div>

          <div className="admin-stat-card">
            <div className="stat-card-header">
              <span className="stat-card-title">Admin Actions</span>
              <div className="stat-card-icon" style={{ background: "rgba(37, 99, 235, 0.15)", color: "var(--primary-400)" }}>
                <FileText size={20} />
              </div>
            </div>
            <div className="stat-card-value">{summary.adminActions ?? 0}</div>
            <div className="stat-card-note">Immutable governance trail</div>
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="admin-table-card">
        <div className="admin-filter-bar">
          <form onSubmit={handleSearchSubmit} className="admin-search-box">
            <Search size={16} />
            <input
              type="text"
              placeholder="Search by email, IP address, or action..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </form>

          <div className="admin-filter-group">
            <Filter size={16} />
            <select
              value={eventTypeFilter}
              onChange={(e) => {
                setEventTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Event Types</option>
              <option value="LOGIN_FAILED">Failed Logins</option>
              <option value="LOGIN_SUCCESS">Successful Logins</option>
              <option value="ACCOUNT_LOCKED">Account Lockouts</option>
              <option value="PASSWORD_CHANGED">Password Changes</option>
              <option value="SESSION_REVOKED">Session Revocations</option>
              <option value="PROMPT_INJECTION_BLOCKED">Prompt Injections</option>
              <option value="ADMIN_ACTION">Admin Actions</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Outcomes</option>
              <option value="SUCCESS">Success</option>
              <option value="FAILURE">Failure</option>
            </select>
          </div>
        </div>

        {error && (
          <div style={{ padding: "1rem 1.5rem", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444" }}>
            {error}
          </div>
        )}

        {/* Security Audit Table */}
        <div className="admin-table-container">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Event Type</th>
                <th>Severity</th>
                <th>Actor / Target</th>
                <th>IP Address</th>
                <th>Status</th>
                <th>Action Details</th>
                <th style={{ textAlign: "right" }}>Inspect</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" style={{ textAlign: "center", padding: "3rem" }}>
                    <RefreshCw className="animate-spin" size={24} style={{ margin: "0 auto 0.75rem", color: "var(--primary-400)" }} />
                    <p style={{ color: "#94a3b8" }}>Streaming security event logs...</p>
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan="8">
                    <div className="admin-empty-state">
                      <ShieldAlert size={36} style={{ color: "#64748b", margin: "0 auto 1rem" }} />
                      <p>No security events matching current criteria.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                events.map((ev) => {
                  const severity = getSeverity(ev);
                  return (
                    <tr key={ev._id || ev.id}>
                      <td style={{ fontSize: "0.8125rem", color: "#94a3b8" }}>
                        {new Date(ev.timestamp || ev.createdAt).toLocaleString()}
                      </td>
                      <td>
                        <span style={{ fontWeight: 600, color: "#f8fafc", fontSize: "0.8125rem" }}>
                          {ev.eventType}
                        </span>
                      </td>
                      <td>
                        <span className={`admin-badge ${severity.badgeClass}`}>
                          {severity.level}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 500, color: "#e2e8f0" }}>
                          {ev.userEmail || (ev.user?.email) || "Anonymous / System"}
                        </div>
                        {ev.user?.name && (
                          <div style={{ fontSize: "0.75rem", color: "#64748b" }}>
                            {ev.user.name} ({ev.user.role || "customer"})
                          </div>
                        )}
                      </td>
                      <td style={{ fontFamily: "monospace", fontSize: "0.8125rem", color: "#cbd5e1" }}>
                        {ev.ipAddress || "127.0.0.1"}
                      </td>
                      <td>
                        {ev.status === "SUCCESS" ? (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", color: "#10b981", fontSize: "0.8125rem" }}>
                            <CheckCircle2 size={14} /> Success
                          </span>
                        ) : (
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "0.25rem", color: "#ef4444", fontSize: "0.8125rem" }}>
                            <XCircle size={14} /> Failure
                          </span>
                        )}
                      </td>
                      <td style={{ maxWidth: "220px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: "0.8125rem", color: "#94a3b8" }}>
                        {ev.metadata?.action
                          ? `${ev.metadata.action}: ${ev.metadata.reason || ev.metadata.status || ""}`
                          : ev.metadata?.reason || "Standard system event"}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        <button
                          className="admin-action-btn view"
                          title="Inspect Event"
                          onClick={() => setInspectModal({ open: true, event: ev })}
                        >
                          <Eye size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="admin-pagination">
          <span className="pagination-info">
            Showing Page {page} of {totalPages} ({totalEvents} total events)
          </span>
          <div className="pagination-controls">
            <button
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={16} /> Prev
            </button>
            <button
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>

      {/* Security Event Inspection Modal */}
      {inspectModal.open && inspectModal.event && (
        <div className="admin-modal-overlay">
          <div className="admin-modal" style={{ maxWidth: "600px" }}>
            <div className="admin-modal-header">
              <h2 className="admin-modal-title" style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <ShieldAlert size={20} color="var(--primary-400)" /> Security Event Telemetry
              </h2>
              <button
                className="admin-modal-close"
                onClick={() => setInspectModal({ open: false, event: null })}
              >
                &times;
              </button>
            </div>
            <div className="admin-modal-body">
              <div className="admin-modal-fields-grid">
                <div>
                  <label style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase" }}>Event ID</label>
                  <p style={{ fontFamily: "monospace", fontSize: "0.8125rem", color: "#f8fafc" }}>
                    {inspectModal.event._id || inspectModal.event.id}
                  </p>
                </div>
                <div>
                  <label style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase" }}>Timestamp</label>
                  <p style={{ fontSize: "0.8125rem", color: "#f8fafc" }}>
                    {new Date(inspectModal.event.timestamp || inspectModal.event.createdAt).toLocaleString()}
                  </p>
                </div>
                <div>
                  <label style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase" }}>Event Type</label>
                  <p style={{ fontWeight: 600, color: "#38bdf8" }}>{inspectModal.event.eventType}</p>
                </div>
                <div>
                  <label style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase" }}>Outcome</label>
                  <p style={{ fontWeight: 600, color: inspectModal.event.status === "SUCCESS" ? "#10b981" : "#ef4444" }}>
                    {inspectModal.event.status}
                  </p>
                </div>
                <div>
                  <label style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase" }}>Actor Email</label>
                  <p style={{ fontSize: "0.8125rem", color: "#f8fafc" }}>
                    {inspectModal.event.userEmail || inspectModal.event.user?.email || "Anonymous / Unauthenticated"}
                  </p>
                </div>
                <div>
                  <label style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase" }}>IP Address</label>
                  <p style={{ fontFamily: "monospace", fontSize: "0.8125rem", color: "#cbd5e1" }}>
                    {inspectModal.event.ipAddress || "127.0.0.1"}
                  </p>
                </div>
              </div>

              <div>
                <label style={{ fontSize: "0.75rem", color: "#64748b", textTransform: "uppercase", display: "block", marginBottom: "0.5rem" }}>
                  Safe Metadata & Audit Trail (Zero Secrets Exposed)
                </label>
                <pre
                  style={{
                    background: "#090d16",
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                    borderRadius: "8px",
                    padding: "1rem",
                    fontSize: "0.75rem",
                    color: "#94a3b8",
                    overflowX: "auto",
                    maxHeight: "200px"
                  }}
                >
                  {JSON.stringify(inspectModal.event.metadata || {}, null, 2)}
                </pre>
              </div>

              <div style={{ marginTop: "1rem", padding: "0.75rem", background: "rgba(99, 102, 241, 0.08)", border: "1px solid rgba(99, 102, 241, 0.2)", borderRadius: "8px", fontSize: "0.75rem", color: "#a5b4fc" }}>
                🔒 Zero Secret Guarantee: Sensitive credentials, plain text passwords, bcrypt hashes, and JWT tokens are cryptographically redacted before ingestion into the security log.
              </div>
            </div>
            <div className="admin-modal-footer">
              <button
                className="admin-btn admin-btn-secondary"
                onClick={() => setInspectModal({ open: false, event: null })}
              >
                Close Telemetry
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
