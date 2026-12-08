import React, { useState, useEffect } from "react";
import { fetchSessions, revokeSession, logoutAllOtherSessions } from "../../services/securityService";

export function SessionList({ onSessionsChanged }) {
  const [sessions, setSessions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [actionFeedback, setActionFeedback] = useState(null);

  const loadSessions = async () => {
    setIsLoading(true);
    try {
      const res = await fetchSessions();
      if (res && res.data) {
        setSessions(res.data);
      }
    } catch (err) {
      console.warn("Failed to load device sessions:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  const handleRevokeSingle = async (sessionId, sessionName) => {
    if (!window.confirm(`Are you sure you want to revoke session "${sessionName || sessionId}"? That device will be signed out immediately.`)) {
      return;
    }

    setIsActionLoading(true);
    setActionFeedback(null);
    try {
      const res = await revokeSession(sessionId);
      setActionFeedback({
        type: "success",
        message: res.message || "Session successfully revoked."
      });
      await loadSessions();
      if (onSessionsChanged) onSessionsChanged();
    } catch (err) {
      setActionFeedback({
        type: "error",
        message: err.message || "Failed to revoke session."
      });
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleRevokeAllOthers = async () => {
    if (!window.confirm("Are you sure you want to sign out from all other devices? All existing sessions except this one will be terminated.")) {
      return;
    }

    setIsActionLoading(true);
    setActionFeedback(null);
    try {
      const res = await logoutAllOtherSessions(true);
      setActionFeedback({
        type: "success",
        message: res.message || "All other sessions have been successfully revoked."
      });
      await loadSessions();
      if (onSessionsChanged) onSessionsChanged();
    } catch (err) {
      setActionFeedback({
        type: "error",
        message: err.message || "Failed to revoke all other sessions."
      });
    } finally {
      setIsActionLoading(false);
    }
  };

  const formatLastActive = (dateStr) => {
    if (!dateStr) return "Just now";
    const date = new Date(dateStr);
    const diffMinutes = Math.floor((Date.now() - date.getTime()) / 60000);
    if (diffMinutes < 1) return "Active right now";
    if (diffMinutes < 60) return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"} ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
    return date.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  };

  const getDeviceIcon = (deviceType) => {
    const type = (deviceType || "Desktop").toLowerCase();
    if (type.includes("mobile") || type.includes("phone")) {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
          <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
          <line x1="12" y1="18" x2="12.01" y2="18" />
        </svg>
      );
    }
    if (type.includes("tablet")) {
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
          <rect x="4" y="2" width="16" height="20" rx="2" ry="2" />
          <line x1="12" y1="18" x2="12.01" y2="18" />
        </svg>
      );
    }
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
        <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
        <line x1="8" y1="21" x2="16" y2="21" />
        <line x1="12" y1="17" x2="12" y2="21" />
      </svg>
    );
  };

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="nex-security-card nex-sessions-card">
      <div className="nex-security-card__header nex-sessions-header">
        <div>
          <h3 className="nex-security-card__title">Connected Devices & Active Sessions</h3>
          <p className="nex-security-card__subtitle">
            Manage browser sessions and devices currently authenticated to your NexBank account.
          </p>
        </div>
        {otherSessionsCount > 0 && (
          <button
            type="button"
            className="nex-btn nex-btn--danger-outline"
            onClick={handleRevokeAllOthers}
            disabled={isActionLoading}
          >
            Sign Out All Other Devices ({otherSessionsCount})
          </button>
        )}
      </div>

      {actionFeedback && (
        <div className={`nex-security-banner nex-security-banner--${actionFeedback.type}`}>
          <div className="nex-security-banner__icon">
            {actionFeedback.type === "success" ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
              </svg>
            )}
          </div>
          <div className="nex-security-banner__text">{actionFeedback.message}</div>
        </div>
      )}

      {isLoading ? (
        <div className="nex-security-loading">
          <span className="nex-spinner" />
          <p>Loading active sessions...</p>
        </div>
      ) : sessions.length === 0 ? (
        <div className="nex-security-empty">
          <p>No active sessions found.</p>
        </div>
      ) : (
        <div className="nex-sessions-list">
          {sessions.map((session) => {
            const browserName = session.device?.browser || "Browser";
            const osName = session.device?.os || "Operating System";
            const deviceType = session.device?.deviceType || "Desktop";

            return (
              <div
                key={session.sessionId || session.id}
                className={`nex-session-item ${session.isCurrent ? "nex-session-item--current" : ""}`}
              >
                <div className="nex-session-item__icon-wrap">
                  {getDeviceIcon(deviceType)}
                </div>

                <div className="nex-session-item__details">
                  <div className="nex-session-item__title-row">
                    <span className="nex-session-device-name">
                      {browserName} on {osName}
                    </span>
                    {session.isCurrent && (
                      <span className="nex-session-badge nex-session-badge--current">
                        Current Session
                      </span>
                    )}
                  </div>

                  <div className="nex-session-item__meta-row">
                    <span className="nex-session-meta">
                      IP: <strong>{session.ipAddress || "127.0.0.1"}</strong>
                    </span>
                    <span className="nex-session-meta-divider">•</span>
                    <span className="nex-session-meta">
                      Last Active: <strong>{formatLastActive(session.lastActiveAt)}</strong>
                    </span>
                    <span className="nex-session-meta-divider">•</span>
                    <span className="nex-session-meta">
                      Signed in: {new Date(session.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                <div className="nex-session-item__actions">
                  {session.isCurrent ? (
                    <span className="nex-session-active-indicator" title="Your current browser window">
                      <span className="pulse-dot" /> In Use
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="nex-btn nex-btn--sm nex-btn--danger-outline"
                      onClick={() => handleRevokeSingle(session.sessionId, `${browserName} (${osName})`)}
                      disabled={isActionLoading}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default SessionList;
