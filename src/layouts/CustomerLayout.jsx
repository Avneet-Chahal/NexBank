import React, { useState } from "react";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import TopNavbar from "../components/common/TopNavbar";
import CustomerSidebar from "../components/common/CustomerSidebar";
import { useAuth } from "../context/AuthContext";
import "./CustomerLayout.css";

/**
 * NexBank – Authenticated Customer Banking Layout
 * 
 * Provides:
 * - Collapsible left sidebar with all customer navigation
 * - Slim top navbar with notification bell, profile, and logout
 * - React Router nested Outlet for page switching
 * - Backward compatibility with legacy onNavigate callbacks
 */
export function CustomerLayout() {
  const { currentUser, logout, updateProfile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [dashboardSearchQuery, setDashboardSearchQuery] = useState("");

  // Determine active page identifier from current pathname (e.g. "/budgets" -> "budgets")
  const path = location.pathname.replace(/^\//, "") || "dashboard";
  const currentPath =
    path.startsWith("accounts/") ||
    ["account-opening", "account-requests"].includes(path)
      ? "accounts"
      : path === "security-center"
        ? "security"
        : path;

  const handleNavigate = (page) => {
    const target = page === "home" ? "/" : `/${page}`;
    navigate(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLogout = () => {
    logout();
    navigate("/signin");
  };

  return (
    <div className="nex-customer-layout">
      {/* Left Sidebar Navigation */}
      <CustomerSidebar
        activePage={currentPath}
        onNavigate={handleNavigate}
        isMobileOpen={isMobileSidebarOpen}
        onMobileClose={() => setIsMobileSidebarOpen(false)}
      />

      {/* Right Content Area */}
      <div className="nex-customer-body">
        {/* Top Navbar (no nav links — sidebar handles those) */}
        <TopNavbar
          user={currentUser}
          activePage={currentPath}
          onNavigate={handleNavigate}
          onLogout={handleLogout}
          compact
          onMobileMenuToggle={() => setIsMobileSidebarOpen((prev) => !prev)}
          isMobileSidebarOpen={isMobileSidebarOpen}
          dashboardSearchQuery={dashboardSearchQuery}
          onDashboardSearchChange={setDashboardSearchQuery}
        />
        <main className="nex-customer-main">
          <Outlet context={{
            user: currentUser,
            onNavigate: handleNavigate,
            onLogout: handleLogout,
            onUserUpdate: updateProfile,
            dashboardSearchQuery,
            onDashboardSearchChange: setDashboardSearchQuery
          }} />
        </main>
      </div>
    </div>
  );
}

export default CustomerLayout;
