import React from "react";
import { Navigate, useLocation, Outlet } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

/**
 * NexBank – Protected Route & Role Guard Component
 * 
 * Demonstrates:
 * - React Router Protected Route pattern
 * - Authentication state verification
 * - Role-Based Access Control (RBAC) checking allowed roles (e.g. 'customer', 'admin')
 * - Preserving attempted target URL for post-login redirect via location state
 * 
 * @param {object} props
 * @param {Array<string>} [props.allowedRoles] - Roles permitted to view this route (default: ['customer', 'admin'])
 * @param {React.ReactNode} [props.children] - Optional direct child elements (fallback to Outlet)
 */
export function ProtectedRoute({ allowedRoles = ["customer", "admin"], allowedEmails = null, children }) {
  const { isAuthenticated, role, currentUser, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          minHeight: "60vh",
          gap: "1rem",
          color: "var(--navy-600)"
        }}
      >
        <div
          style={{
            width: "36px",
            height: "36px",
            border: "3px solid var(--navy-200)",
            borderTopColor: "var(--primary-500)",
            borderRadius: "50%",
            animation: "spin 0.8s linear infinite"
          }}
        />
        <p style={{ fontSize: "0.95rem", fontWeight: 500 }}>Verifying secure banking session...</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  // 1. Guard against unauthenticated visitors
  if (!isAuthenticated) {
    return <Navigate to="/signin" replace state={{ from: location }} />;
  }

  // 2. Guard against insufficient role permissions
  if (allowedRoles && Array.isArray(allowedRoles) && !allowedRoles.includes(role)) {
    console.warn(`[RBAC] Access denied: User role '${role}' does not match permitted roles:`, allowedRoles);
    return <Navigate to="/dashboard" replace />;
  }

  // 3. Guard against restricted email allowlist (e.g. designated admin email)
  if (allowedEmails && Array.isArray(allowedEmails) && allowedEmails.length > 0) {
    const userEmail = (currentUser?.email || "").trim().toLowerCase();
    if (!allowedEmails.map((e) => e.toLowerCase()).includes(userEmail)) {
      console.warn(`[RBAC] Access denied: Email '${userEmail}' is not authorized for this portal.`);
      return <Navigate to="/dashboard" replace />;
    }
  }

  return children ? children : <Outlet />;
}

export default ProtectedRoute;
