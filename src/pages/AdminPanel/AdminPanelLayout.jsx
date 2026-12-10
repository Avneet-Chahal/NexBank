import React, { useState, useEffect } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import styles from "./AdminPanel.module.css";

const SIDEBAR_ITEMS = [
  {
    to: "/admin-panel/overview",
    label: "Overview",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="17" height="17">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    )
  },
  {
    to: "/admin-panel/customers",
    label: "Manage Users",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="17" height="17">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    )
  },
  {
    to: "/admin-panel/accounts",
    label: "Account Management",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="17" height="17">
        <rect x="2" y="5" width="20" height="14" rx="2" />
        <line x1="2" y1="10" x2="22" y2="10" />
      </svg>
    )
  },
  {
    to: "/admin-panel/transactions",
    label: "Transaction Monitoring",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="17" height="17">
        <polyline points="17 1 21 5 17 9" />
        <path d="M3 11V9a4 4 0 0 1 4-4h14" />
        <polyline points="7 23 3 19 7 15" />
        <path d="M21 13v2a4 4 0 0 1-4 4H3" />
      </svg>
    )
  },
  {
    to: "/admin-panel/support",
    label: "Support Management",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="17" height="17">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    )
  },
  {
    to: "/admin-panel/security",
    label: "Security Monitoring",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="17" height="17">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    )
  },
  {
    to: "/admin-panel/analytics",
    label: "Analytics",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="17" height="17">
        <line x1="18" y1="20" x2="18" y2="10" />
        <line x1="12" y1="20" x2="12" y2="4" />
        <line x1="6" y1="20" x2="6" y2="14" />
      </svg>
    )
  },
  {
    to: "/admin-panel/system-health",
    label: "System Health",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="17" height="17">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    )
  }
];

export function AdminPanelLayout() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const [globalQuery, setGlobalQuery] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);
  const [liveSync, setLiveSync] = useState(true);
  const [lastRefreshedAt, setLastRefreshedAt] = useState(() => new Date());
  const [currentTime, setCurrentTime] = useState(() => new Date());
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!liveSync) return;
    const syncTimer = setInterval(() => {
      setRefreshTick((prev) => prev + 1);
      setLastRefreshedAt(new Date());
    }, 15000);
    return () => clearInterval(syncTimer);
  }, [liveSync]);

  const handleRefresh = () => {
    setRefreshTick((prev) => prev + 1);
    setLastRefreshedAt(new Date());
  };

  const handleSignOut = () => {
    logout();
    navigate("/signin");
  };

  const handleGlobalSearchSubmit = (e) => {
    e.preventDefault();
    const q = globalQuery.trim();
    if (!q) return;
    if (q.toUpperCase().startsWith("TXN") || q.toUpperCase().startsWith("REV")) {
      navigate(`/admin-panel/transactions?search=${encodeURIComponent(q)}`);
    } else if (q.toUpperCase().startsWith("NB")) {
      navigate(`/admin-panel/accounts?search=${encodeURIComponent(q)}`);
    } else {
      navigate(`/admin-panel/customers?search=${encodeURIComponent(q)}`);
    }
    setMobileNavOpen(false);
  };

  return (
    <div className={styles.shell}>
      {/* Clean White Top Header */}
      <header className={styles.topbar}>
        <div className={styles.topbarInner}>
          <div className={styles.brandGroup}>
            <button
              type="button"
              className={styles.mobileMenuBtn}
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label="Toggle Admin Navigation"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>

            <button
              type="button"
              className={styles.brandLogo}
              onClick={() => navigate("/admin-panel/overview")}
            >
              <span className={styles.brandMark}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" width="18" height="18">
                  <path d="M12 2L2 7l10 5 10-5-10-5z" />
                  <path d="M2 17l10 5 10-5" />
                  <path d="M2 12l10 5 10-5" />
                </svg>
              </span>
              <span className={styles.brandName}>NexBank Admin</span>
            </button>

            <form className={styles.globalSearchWrap} onSubmit={handleGlobalSearchSubmit}>
              <span className={styles.globalSearchIcon}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="15" height="15">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              </span>
              <input
                type="search"
                className={styles.globalSearchInput}
                placeholder="Search users, NB accounts, or TXN IDs..."
                value={globalQuery}
                onChange={(e) => setGlobalQuery(e.target.value)}
              />
            </form>
          </div>

          <div className={styles.topbarRight}>
            <span className={styles.adminPillDark}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              Admin Panel
            </span>

            <div className={styles.userChip}>
              <span className={styles.userAvatar}>
                {(currentUser?.name || "A").charAt(0).toUpperCase()}
              </span>
              <span className={styles.userName}>{currentUser?.name || "Administrator"}</span>
            </div>

            <button type="button" className={styles.signOutBtn} onClick={handleSignOut}>
              Logout
            </button>
          </div>
        </div>
      </header>

      {/* Isolated Admin Sidebar + Main Content Shell */}
      <div className={styles.bodyShell}>
        {mobileNavOpen && (
          <div
            className={styles.sidebarBackdrop}
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
        )}

        <aside
          className={`${styles.sidebar} ${mobileNavOpen ? styles.sidebarOpen : ""}`}
          aria-label="Admin Panel Sidebar Navigation"
        >
          <div>
            <div className={styles.sidebarSectionLabel}>Administration</div>
            <nav className={styles.sidebarNav}>
              {SIDEBAR_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) =>
                    `${styles.sidebarLink} ${isActive ? styles.sidebarLinkActive : ""}`
                  }
                >
                  <span className={styles.sidebarIcon}>{item.icon}</span>
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>
          </div>

          <div className={styles.sidebarFooter}>
            <button
              type="button"
              className={`${styles.sidebarLink} ${styles.sidebarLogoutBtn}`}
              onClick={handleSignOut}
            >
              <span className={styles.sidebarIcon}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="17" height="17">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
              </span>
              <span>Logout</span>
            </button>
          </div>
        </aside>

        <main className={styles.mainArea}>
          {/* Portal Header */}
          <div className={styles.portalHeader}>
            <div>
              <div className={styles.rbacRow}>
                <span className={styles.portalBadge}>ADMIN PORTAL</span>
                <span className={styles.rbacText}>
                  Authorized as {currentUser?.email || "Administrator"}
                </span>
                <span className={styles.rbacText}>
                  • {currentTime.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                </span>
              </div>
              <h1 className={styles.portalTitle}>Banking Operations &amp; Administration</h1>
              <div className={styles.rbacText} style={{ marginTop: "0.2rem" }}>
                {currentUser?.lastLoginAt
                  ? `Session Login: ${new Date(currentUser.lastLoginAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} • `
                  : ""}
                Last Refreshed: {lastRefreshedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
              </div>
            </div>

            <div className={styles.portalActions}>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => setLiveSync((prev) => !prev)}
                title="Toggle 15-second automatic real-time database sync"
              >
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    backgroundColor: liveSync ? "#059669" : "#9ca3af",
                    display: "inline-block"
                  }}
                />
                {liveSync ? "Live Sync: ON" : "Live Sync: OFF"}
              </button>
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => navigate("/admin-panel/security")}
              >
                Security Audit
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={handleRefresh}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" width="14" height="14">
                  <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67" />
                </svg>
                Refresh Data
              </button>
            </div>
          </div>

          {/* Active Section View */}
          <Outlet context={{ refreshTick }} />
        </main>
      </div>
    </div>
  );
}

export default AdminPanelLayout;
