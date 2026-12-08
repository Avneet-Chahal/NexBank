import React, { useState } from "react";
import { Outlet, NavLink, useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import BrandLogo from "../components/common/BrandLogo";
import "./AdminLayout.css";

const ADMIN_NAV_LINKS = [
  {
    to: "/admin/dashboard",
    label: "Overview",
    badge: null,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
      </svg>
    )
  },
  {
    to: "/admin/users",
    label: "Customers & Staff",
    badge: null,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    )
  },
  {
    to: "/admin/accounts",
    label: "Accounts & Apps",
    badge: null,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <line x1="2" y1="10" x2="22" y2="10" />
        <circle cx="7" cy="15" r="1.5" />
      </svg>
    )
  },
  {
    to: "/admin/transactions",
    label: "Ledger Monitoring",
    badge: null,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
        <line x1="12" y1="1" x2="12" y2="23" />
        <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
      </svg>
    )
  },
  {
    to: "/admin/support",
    label: "Support Desk",
    badge: null,
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    )
  },
  {
    to: "/admin/security",
    label: "Security Operations",
    badge: "SOC",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    )
  },
  {
    to: "/admin/nexai",
    label: "NexAI Analytics",
    badge: "AI",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
        <path d="M12 2a10 10 0 0 1 10 10c0 5.523-4.477 10-10 10a9.96 9.96 0 0 1-4.587-1.11L3 22l1.11-4.413A9.96 9.96 0 0 1 2 12C2 6.477 6.477 2 12 2z" />
      </svg>
    )
  },
  {
    to: "/admin/system",
    label: "System Health",
    badge: "Atlas",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    )
  }
];

export function AdminLayout() {
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/signin");
  };

  const handleGoToCustomerDashboard = () => {
    navigate("/dashboard");
  };

  return (
    <div className="nex-admin-wrapper">
      {/* Sidebar Navigation */}
      <aside className={`nex-admin-sidebar ${isSidebarOpen ? "nex-admin-sidebar--open" : ""}`}>
        <div className="nex-admin-sidebar__header">
          <BrandLogo size="medium" light showTagline={false} onClick={() => navigate("/admin/dashboard")} />
          <div className="nex-admin-badge-pill">
            <span className="nex-admin-badge-dot" />
            ADMIN CONSOLE
          </div>
        </div>

        <nav className="nex-admin-nav">
          <div className="nex-admin-nav__label">OPERATIONS & CONTROL</div>
          {ADMIN_NAV_LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              onClick={() => setIsSidebarOpen(false)}
              className={({ isActive }) =>
                `nex-admin-nav__link ${isActive ? "nex-admin-nav__link--active" : ""}`
              }
            >
              <span className="nex-admin-nav__icon">{link.icon}</span>
              <span className="nex-admin-nav__text">{link.label}</span>
              {link.badge && <span className="nex-admin-nav__tag">{link.badge}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="nex-admin-sidebar__footer">
          <button
            type="button"
            className="nex-admin-customer-switch-btn"
            onClick={handleGoToCustomerDashboard}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            <span>Customer Portal</span>
          </button>

          <button
            type="button"
            className="nex-admin-logout-btn"
            onClick={handleLogout}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="nex-admin-content-area">
        {/* Top Header Bar */}
        <header className="nex-admin-topbar">
          <button
            type="button"
            className="nex-admin-hamburger-btn"
            onClick={() => setIsSidebarOpen((prev) => !prev)}
            aria-label="Toggle navigation drawer"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="22" height="22">
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          <div className="nex-admin-topbar__title">
            <span className="nex-admin-topbar__shield">🛡️</span>
            <span>NexBank Operations Command</span>
          </div>

          <div className="nex-admin-topbar__actions">
            <div className="nex-admin-status-indicator" title="MongoDB Atlas Cluster Connected">
              <span className="nex-admin-pulse-dot" />
              <span className="nex-admin-status-text">Atlas Live</span>
            </div>

            <div className="nex-admin-user-badge">
              <div className="nex-admin-user-avatar">
                {currentUser?.name?.charAt(0) || "A"}
              </div>
              <div className="nex-admin-user-details">
                <span className="nex-admin-user-name">{currentUser?.name || "Administrator"}</span>
                <span className="nex-admin-user-role">System Admin</span>
              </div>
            </div>
          </div>
        </header>

        {/* Page Container */}
        <main className="nex-admin-main-container">
          <Outlet />
        </main>
      </div>

      {/* Mobile Backdrop */}
      {isSidebarOpen && (
        <div className="nex-admin-backdrop" onClick={() => setIsSidebarOpen(false)} />
      )}
    </div>
  );
}

export default AdminLayout;
