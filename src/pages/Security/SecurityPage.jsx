import React, { useState, useEffect } from "react";
import { fetchSecurityOverview } from "../../services/securityService";
import ChangePasswordForm from "../../components/security/ChangePasswordForm";
import SessionList from "../../components/security/SessionList";
import SecurityActivity from "../../components/security/SecurityActivity";
import "./Security.css";

export function SecurityPage({ user, onNavigate, onLogout }) {
  const [activeTab, setActiveTab] = useState("overview"); // 'overview' | 'password' | 'sessions' | 'activity'
  const [overview, setOverview] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const loadOverview = async () => {
    setIsLoading(true);
    try {
      const res = await fetchSecurityOverview();
      if (res && res.data) {
        setOverview(res.data);
      }
    } catch (err) {
      console.warn("Failed to load security overview:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [refreshKey]);

  const handleRefresh = () => {
    setRefreshKey((prev) => prev + 1);
  };

  const getHealthBadge = (score, status) => {
    if (status === "LOCKED") {
      return <span className="nex-security-badge nex-security-badge--danger">ACCOUNT RESTRICTED</span>;
    }
    if (score >= 80) {
      return <span className="nex-security-badge nex-security-badge--success">PROTECTED (STRONG)</span>;
    }
    if (score >= 60) {
      return <span className="nex-security-badge nex-security-badge--warning">MODERATE PROTECTION</span>;
    }
    return <span className="nex-security-badge nex-security-badge--danger">NEEDS ATTENTION</span>;
  };

  const score = overview?.securityScore ?? 85;
  const activeSessionsCount = overview?.activeSessionsCount ?? 1;
  const failedAttempts = overview?.failedLoginAttempts;
  const lastPasswordChange = overview?.lastPasswordChange;
  const recommendations = overview?.recommendations || [];

  return (
    <div className="nex-page-wrapper nex-security-page">

      <main className="nex-security-container">
        {/* Page Hero Header */}
        <section className="nex-security-hero">
          <div className="nex-security-hero__content">
            <div className="nex-security-hero__title-row">
              <div>
                <h1 className="nex-security-title">Security & Account Protection Centre</h1>
                <p className="nex-security-subtitle">
                  Manage your credentials, view connected devices, inspect security audit logs, and protect your banking access.
                </p>
              </div>
              <div className="nex-security-hero__badge-wrap">
                {getHealthBadge(score, overview?.status)}
              </div>
            </div>
          </div>
        </section>

        {/* Security Metric KPI Cards */}
        <section className="nex-security-metrics-grid">
          {/* Card 1: Health Score */}
          <div className="nex-metric-card">
            <div className="nex-metric-card__header">
              <span className="nex-metric-card__label">Security Health Score</span>
              <div className="nex-metric-card__icon nex-metric-card__icon--score">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </div>
            </div>
            <div className="nex-metric-card__value-row">
              <span className="nex-metric-card__value">{score}</span>
              <span className="nex-metric-card__unit">/ 100</span>
            </div>
            <div className="nex-metric-card__progress-wrap">
              <div
                className="nex-metric-card__progress-bar"
                style={{
                  width: `${score}%`,
                  backgroundColor: score >= 80 ? "#059669" : score >= 60 ? "#D97706" : "#DC2626"
                }}
              />
            </div>
            <span className="nex-metric-card__hint">
              {score >= 80 ? "Multi-factor & session limits healthy" : "Review recommendations below"}
            </span>
          </div>

          {/* Card 2: Active Connected Devices */}
          <div className="nex-metric-card">
            <div className="nex-metric-card__header">
              <span className="nex-metric-card__label">Active Devices</span>
              <div className="nex-metric-card__icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                  <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                  <line x1="8" y1="21" x2="16" y2="21" />
                  <line x1="12" y1="17" x2="12" y2="21" />
                </svg>
              </div>
            </div>
            <div className="nex-metric-card__value-row">
              <span className="nex-metric-card__value">{activeSessionsCount}</span>
              <span className="nex-metric-card__unit">{activeSessionsCount === 1 ? "Session" : "Sessions"}</span>
            </div>
            <span className="nex-metric-card__hint">
              {activeSessionsCount > 3 ? "Multiple active sessions detected" : "All authorized sessions active"}
            </span>
          </div>

          {/* Card 3: Failed Login Attempts */}
          <div className="nex-metric-card">
            <div className="nex-metric-card__header">
              <span className="nex-metric-card__label">Current Consecutive Failed Attempts</span>
              <div className="nex-metric-card__icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="15" y1="9" x2="9" y2="15" />
                  <line x1="9" y1="9" x2="15" y2="15" />
                </svg>
              </div>
            </div>
            <div className="nex-metric-card__value-row">
              <span className={`nex-metric-card__value ${failedAttempts > 0 ? "nex-metric-card__value--warn" : ""}`}>
                {failedAttempts ?? "—"}
              </span>
              <span className="nex-metric-card__unit">/ 5 lock threshold</span>
            </div>
            <span className="nex-metric-card__hint">
              {isLoading
                ? "Loading current attempt count..."
                : failedAttempts == null
                ? "Current attempt count unavailable"
                : failedAttempts >= 5
                ? "Account temporarily locked"
                : failedAttempts > 0
                ? "Since your last successful sign-in; locked at 5 consecutive failures"
                : "Resets after successful sign-in; historical events remain in Security Activity"}
            </span>
          </div>

          {/* Card 4: Password Status */}
          <div className="nex-metric-card">
            <div className="nex-metric-card__header">
              <span className="nex-metric-card__label">Password Status</span>
              <div className="nex-metric-card__icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </div>
            </div>
            <div className="nex-metric-card__value-row">
              <span className="nex-metric-card__value-small">
                {lastPasswordChange
                  ? new Date(lastPasswordChange).toLocaleDateString()
                  : "Default Credentials"}
              </span>
            </div>
            <span className="nex-metric-card__hint">
              {lastPasswordChange
                ? `Last modified: ${new Date(lastPasswordChange).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                : "Initial password update recommended"}
            </span>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="nex-security-tabs-bar">
          <button
            type="button"
            className={`nex-security-tab-btn ${activeTab === "overview" ? "active" : ""}`}
            onClick={() => setActiveTab("overview")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
              <rect x="3" y="3" width="7" height="7" />
              <rect x="14" y="3" width="7" height="7" />
              <rect x="14" y="14" width="7" height="7" />
              <rect x="3" y="14" width="7" height="7" />
            </svg>
            <span>Overview & Advisory</span>
          </button>

          <button
            type="button"
            className={`nex-security-tab-btn ${activeTab === "password" ? "active" : ""}`}
            onClick={() => setActiveTab("password")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span>Password & Auth</span>
          </button>

          <button
            type="button"
            className={`nex-security-tab-btn ${activeTab === "sessions" ? "active" : ""}`}
            onClick={() => setActiveTab("sessions")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
              <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
              <line x1="8" y1="21" x2="16" y2="21" />
              <line x1="12" y1="17" x2="12" y2="21" />
            </svg>
            <span>Devices & Sessions ({activeSessionsCount})</span>
          </button>

          <button
            type="button"
            className={`nex-security-tab-btn ${activeTab === "activity" ? "active" : ""}`}
            onClick={() => setActiveTab("activity")}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
            </svg>
            <span>Security Activity</span>
          </button>
        </div>

        {/* Tab Content Display */}
        <div className="nex-security-tab-content">
          {/* TAB 1: OVERVIEW */}
          {activeTab === "overview" && (
            <div className="nex-overview-tab">
              {/* Recommendations */}
              <div className="nex-security-card nex-recommendations-card">
                <div className="nex-security-card__header">
                  <div>
                    <h3 className="nex-security-card__title">Deterministic Security Recommendations</h3>
                    <p className="nex-security-card__subtitle">
                      Rule-based protective checks evaluated continuously against your account activity.
                    </p>
                  </div>
                </div>

                <div className="nex-recommendations-list">
                  {recommendations.map((rec) => (
                    <div key={rec.id} className={`nex-rec-item nex-rec-item--${rec.level}`}>
                      <div className="nex-rec-item__icon-wrap">
                        {rec.level === "good" ? (
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                            <polyline points="22 4 12 14.01 9 11.01" />
                          </svg>
                        ) : rec.level === "high" ? (
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                            <polygon points="7.86 2 16.14 2 22 7.86 22 16.14 16.14 22 7.86 22 2 16.14 2 7.86 7.86 2" />
                            <line x1="12" y1="8" x2="12" y2="12" />
                            <line x1="12" y1="16" x2="12.01" y2="16" />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
                            <circle cx="12" cy="12" r="10" />
                            <line x1="12" y1="8" x2="12" y2="12" />
                            <line x1="12" y1="16" x2="12.01" y2="16" />
                          </svg>
                        )}
                      </div>

                      <div className="nex-rec-item__body">
                        <div className="nex-rec-item__title">{rec.title}</div>
                        <p className="nex-rec-item__desc">{rec.description}</p>
                      </div>

                      {rec.actionTarget && (
                        <div className="nex-rec-item__action">
                          <button
                            type="button"
                            className="nex-btn nex-btn--sm nex-btn--secondary"
                            onClick={() => {
                              if (rec.actionTarget === "password-tab") setActiveTab("password");
                              else if (rec.actionTarget === "sessions-tab") setActiveTab("sessions");
                              else if (rec.actionTarget === "activity-tab") setActiveTab("activity");
                            }}
                          >
                            {rec.actionText} →
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Quick Summary of Recent Activity */}
              <div className="nex-security-card nex-recent-preview-card">
                <div className="nex-security-card__header">
                  <div>
                    <h3 className="nex-security-card__title">Recent Authentication Events</h3>
                    <p className="nex-security-card__subtitle">Latest audit checkpoints recorded on your profile.</p>
                  </div>
                  <button
                    type="button"
                    className="nex-btn nex-btn--sm nex-btn--text"
                    onClick={() => setActiveTab("activity")}
                  >
                    View All Activity Logs →
                  </button>
                </div>

                <div className="nex-recent-events-list">
                  {overview?.recentActivity && overview.recentActivity.length > 0 ? (
                    overview.recentActivity.map((ev) => (
                      <div key={ev._id || ev.id} className="nex-recent-event-row">
                        <div className="nex-recent-event-time">
                          {new Date(ev.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </div>
                        <div className="nex-recent-event-type">
                          <code>{ev.eventType}</code>
                        </div>
                        <div className="nex-recent-event-status">
                          <span className={`nex-status-pill nex-status-pill--${ev.status?.toLowerCase() || "success"}`}>
                            {ev.status}
                          </span>
                        </div>
                        <div className="nex-recent-event-ip">{ev.ipAddress || "127.0.0.1"}</div>
                      </div>
                    ))
                  ) : (
                    <div className="nex-security-empty-small">No recent security events logged.</div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PASSWORD & AUTHENTICATION */}
          {activeTab === "password" && (
            <div className="nex-password-tab-layout">
              <ChangePasswordForm onPasswordChanged={handleRefresh} />

              <div className="nex-security-card nex-forgot-password-card">
                <div className="nex-security-card__header">
                  <div>
                    <h3 className="nex-security-card__title">Password Reset & Account Recovery</h3>
                    <p className="nex-security-card__subtitle">
                      Safe cryptographic account recovery protocols for NexBank customers.
                    </p>
                  </div>
                </div>

                <div className="nex-forgot-card-content">
                  <div className="nex-recovery-step">
                    <span className="nex-step-number">1</span>
                    <div className="nex-step-info">
                      <h4>Single-Use Cryptographic Tokens</h4>
                      <p>
                        Password reset tokens are generated using SHA-256 cryptographic hashing and expire automatically after 15 minutes.
                      </p>
                    </div>
                  </div>

                  <div className="nex-recovery-step">
                    <span className="nex-step-number">2</span>
                    <div className="nex-step-info">
                      <h4>Automated Session Invalidation</h4>
                      <p>
                        Resetting your credentials immediately revokes all active web and mobile device sessions to protect compromised accounts.
                      </p>
                    </div>
                  </div>

                  <div className="nex-recovery-step">
                    <span className="nex-step-number">3</span>
                    <div className="nex-step-info">
                      <h4>Temporary Lock Protection</h4>
                      <p>
                        Five consecutive incorrect login attempts trigger a 15-minute lock. Passwords can also be reset while locked to regain access safely.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: DEVICES & SESSIONS */}
          {activeTab === "sessions" && (
            <SessionList onSessionsChanged={handleRefresh} />
          )}

          {/* TAB 4: SECURITY ACTIVITY */}
          {activeTab === "activity" && (
            <SecurityActivity />
          )}
        </div>
      </main>
    </div>
  );
}

export default SecurityPage;
