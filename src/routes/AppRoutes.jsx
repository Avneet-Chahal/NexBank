import React from "react";
import { Routes, Route, Navigate, useNavigate, useLocation, useOutletContext } from "react-router-dom";
import ProtectedRoute from "../components/auth/ProtectedRoute";
import { useAuth } from "../context/AuthContext";
const CustomerLayout = React.lazy(() => import("../layouts/CustomerLayout"));

// Code-split Lazy-loaded Pages
const LandingPage = React.lazy(() => import("../pages/Landing/LandingPage"));
const SignInPage = React.lazy(() => import("../pages/SignIn/SignInPage"));
const RegisterPage = React.lazy(() => import("../pages/Register/RegisterPage"));
const DashboardPage = React.lazy(() => import("../pages/Dashboard/DashboardPage"));
const ProfilePage = React.lazy(() => import("../pages/Profile/ProfilePage"));
const BudgetsPage = React.lazy(() => import("../pages/Budgets/BudgetsPage"));
const SavingsGoalsPage = React.lazy(() => import("../pages/Savings/SavingsGoalsPage"));
const CardsPage = React.lazy(() => import("../pages/Cards/CardsPage"));
const StatementsPage = React.lazy(() => import("../pages/Statements/StatementsPage"));
const SupportTicketsPage = React.lazy(() => import("../pages/Support/SupportTicketsPage"));
const TransfersPage = React.lazy(() => import("../pages/Transfers/TransfersPage"));
const BillPaymentsPage = React.lazy(() => import("../pages/Payments/BillPaymentsPage"));
const AccountsDashboardPage = React.lazy(() => import("../pages/Accounts/AccountsDashboardPage"));
const AccountDetailsPage = React.lazy(() => import("../pages/Accounts/AccountDetailsPage"));
const AccountOpeningPage = React.lazy(() => import("../pages/Accounts/AccountOpeningPage"));
const AccountRequestsPage = React.lazy(() => import("../pages/Accounts/AccountRequestsPage"));
const FinancialInsightsPage = React.lazy(() => import("../pages/FinancialInsights/FinancialInsightsPage"));
const RecurringPaymentsPage = React.lazy(() => import("../pages/Recurring/RecurringPaymentsPage"));
const FinancialReportsPage = React.lazy(() => import("../pages/Reports/FinancialReportsPage"));
const CustomerSecurityPage = React.lazy(() => import("../pages/Security/SecurityPage"));
const UnifiedFinancesPage = React.lazy(() => import("../pages/Finances/UnifiedFinancesPage"));
const ImportManagementPage = React.lazy(() => import("../pages/Imports/ImportManagementPage"));
const NexAIPage = React.lazy(() => import("../pages/NexAI/NexAIPage"));
const NexShieldPage = React.lazy(() => import("../pages/NexShield/NexShieldPage"));

// Phase 9 Dedicated Admin Management Portal (Lazy Loaded)
const AdminLayout = React.lazy(() => import("../layouts/AdminLayout"));
const AdminDashboardPage = React.lazy(() => import("../pages/Admin/AdminDashboardPage"));
const AdminUsersPage = React.lazy(() => import("../pages/Admin/AdminUsersPage"));
const AdminAccountsPage = React.lazy(() => import("../pages/Admin/AdminAccountsPage"));
const AdminTransactionsPage = React.lazy(() => import("../pages/Admin/AdminTransactionsPage"));
const AdminSupportPage = React.lazy(() => import("../pages/Admin/AdminSupportPage"));
const AdminSecurityPage = React.lazy(() => import("../pages/Admin/AdminSecurityPage"));
const AdminNexAIPage = React.lazy(() => import("../pages/Admin/AdminNexAIPage"));
const AdminSystemPage = React.lazy(() => import("../pages/Admin/AdminSystemPage"));

// Isolated SmartCart-Inspired Admin Panel (Lazy Loaded)
const AdminPanelLayout = React.lazy(() => import("../pages/AdminPanel/AdminPanelLayout"));
const AdminPanelOverview = React.lazy(() => import("../pages/AdminPanel/sections/OverviewSection"));
const AdminPanelCustomers = React.lazy(() => import("../pages/AdminPanel/sections/CustomersSection"));
const AdminPanelAccounts = React.lazy(() => import("../pages/AdminPanel/sections/AccountsSection"));
const AdminPanelTransactions = React.lazy(() => import("../pages/AdminPanel/sections/TransactionsSection"));
const AdminPanelSupport = React.lazy(() => import("../pages/AdminPanel/sections/SupportSection"));
const AdminPanelSecurity = React.lazy(() => import("../pages/AdminPanel/sections/SecuritySection"));
const AdminPanelAnalytics = React.lazy(() => import("../pages/AdminPanel/sections/AnalyticsSection"));
const AdminPanelSystemHealth = React.lazy(() => import("../pages/AdminPanel/sections/SystemHealthSection"));

// Dedicated Public Pages (Lazy Loaded)
const ProductsPage = React.lazy(() => import("../pages/Public/ProductsPage"));
const ServicesPage = React.lazy(() => import("../pages/Public/ServicesPage"));
const PublicSecurityPage = React.lazy(() => import("../pages/Public/SecurityPage"));
const AboutPage = React.lazy(() => import("../pages/Public/AboutPage"));
const ContactPage = React.lazy(() => import("../pages/Public/ContactPage"));
const HelpPage = React.lazy(() => import("../pages/Public/HelpPage"));
const TermsPage = React.lazy(() => import("../pages/Public/TermsPage"));

function PageFallbackLoader() {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "50vh",
        gap: "1rem",
        color: "var(--primary-600)"
      }}
    >
      <div
        style={{
          width: "36px",
          height: "36px",
          border: "3px solid rgba(37, 99, 235, 0.2)",
          borderTopColor: "var(--primary-500)",
          borderRadius: "50%",
          animation: "nexbankSpin 0.8s linear infinite"
        }}
      />
      <style>{`@keyframes nexbankSpin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

/**
 * Helper wrapper for customer portal pages.
 * Injects legacy onNavigate, onLogout, onUserUpdate, and user props
 * while bridging them into modern React Router URL navigation.
 */
function CustomerRouteWrapper({ Component, activePageKey }) {
  const { currentUser, logout, updateProfile } = useAuth();
  const navigate = useNavigate();
  const { dashboardSearchQuery, onDashboardSearchChange } = useOutletContext();

  const handleNavigate = (page) => {
    const target = page === "home" || page === "landing" ? "/" : `/${page}`;
    navigate(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleLogout = () => {
    logout();
    navigate("/signin");
  };

  return (
    <Component
      user={currentUser}
      activePage={activePageKey}
      onNavigate={handleNavigate}
      onLogout={handleLogout}
      onUserUpdate={updateProfile}
      dashboardSearchQuery={dashboardSearchQuery}
      onDashboardSearchChange={onDashboardSearchChange}
    />
  );
}

/**
 * Helper wrapper for public website pages (Home, About, Features, Security, Support).
 */
function PublicRouteWrapper({ activePublicPage = "home" }) {
  const navigate = useNavigate();

  const handleNavigate = (page) => {
    const target = page === "home" || page === "landing" ? "/" : `/${page}`;
    navigate(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return <LandingPage activePublicPage={activePublicPage} onNavigate={handleNavigate} />;
}

/**
 * Route Dispatcher for /security:
 * Serves customer Security Centre if authenticated, or public security showcase if guest.
 */
function SecurityRouteDispatcher() {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return <Navigate to="/security-center" replace />;
  }
  return <PublicSecurityPage />;
}

/**
 * Helper wrapper for SignIn page with destination redirect support.
 */
function SignInWrapper() {
  const { login, verifyOtp, resendOtp, isAuthenticated, currentUser } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [isLoginPendingNavigation, setIsLoginPendingNavigation] = React.useState(false);

  const isAdminUser = (u) => u?.role === "admin";

  // If already authenticated, redirect immediately to the appropriate portal
  if (isAuthenticated && !isLoginPendingNavigation) {
    return <Navigate to={isAdminUser(currentUser) ? "/admin-panel/overview" : "/dashboard"} replace />;
  }

  const handleLogin = async (email, password, rememberMe) => {
    setIsLoginPendingNavigation(true);
    try {
      const result = await login(email, password, rememberMe);
      if (!result.success) setIsLoginPendingNavigation(false);
      return result;
    } catch (error) {
      setIsLoginPendingNavigation(false);
      throw error;
    }
  };

  const handleLoginSuccess = (loggedInUser) => {
    const defaultHome = isAdminUser(loggedInUser) ? "/admin-panel/overview" : "/dashboard";
    const destination = location.state?.from?.pathname || defaultHome;
    navigate(destination, { replace: true });
  };

  const handleNavigate = (page) => {
    const target = page === "home" || page === "landing" ? "/" : `/${page}`;
    navigate(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <SignInPage
      onNavigate={handleNavigate}
      onLogin={handleLogin}
      onVerifyOtp={verifyOtp}
      onResendOtp={resendOtp}
      onLoginSuccess={handleLoginSuccess}
    />
  );
}

/**
 * Helper wrapper for Register page.
 */
function RegisterWrapper() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleNavigate = (page) => {
    const target = page === "home" || page === "landing" ? "/" : `/${page}`;
    navigate(target);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return <RegisterPage onNavigate={handleNavigate} />;
}

/**
 * NexBank – Central Application Routes Definition
 * 
 * Demonstrates:
 * - BrowserRouter, Routes, and Route definitions
 * - Public routes (/ , /about, /features, /security, /support)
 * - Authentication routes (/signin, /register)
 * - Protected customer routes (/dashboard, /budgets, /savings, /cards, /statements, /support-tickets, /profile)
 * - Protected admin routes (/admin/*)
 * - Fallback catch-all route (redirects to /)
 */
export function AppRoutes() {
  return (
    <React.Suspense fallback={<PageFallbackLoader />}>
      <Routes>
      {/* 
        ========================================================================
        1. PUBLIC WEBSITE ROUTES
        ========================================================================
      */}
      <Route path="/" element={<PublicRouteWrapper activePublicPage="home" />} />
      <Route path="/home" element={<Navigate to="/" replace />} />
      <Route path="/landing" element={<Navigate to="/" replace />} />
      <Route path="/features" element={<Navigate to="/products" replace />} />
      <Route path="/products" element={<ProductsPage />} />
      <Route path="/services" element={<ServicesPage />} />
      <Route path="/security" element={<SecurityRouteDispatcher />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/help" element={<HelpPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/support" element={<Navigate to="/help" replace />} />

      {/* 
        ========================================================================
        2. AUTHENTICATION ROUTES
        ========================================================================
      */}
      <Route path="/signin" element={<SignInWrapper />} />
      <Route path="/login" element={<Navigate to="/signin" replace />} />
      <Route path="/register" element={<RegisterWrapper />} />

      {/* 
        ========================================================================
        3. PROTECTED CUSTOMER PORTAL ROUTES
        ========================================================================
      */}
      <Route element={<ProtectedRoute allowedRoles={["customer", "admin"]} />}>
        <Route element={<CustomerLayout />}>
        <Route
          path="/dashboard"
          element={<CustomerRouteWrapper Component={DashboardPage} activePageKey="dashboard" />}
        />
        <Route
          path="/accounts"
          element={<CustomerRouteWrapper Component={AccountsDashboardPage} activePageKey="accounts" />}
        />
        <Route
          path="/accounts/:accountId"
          element={<CustomerRouteWrapper Component={AccountDetailsPage} activePageKey="accounts" />}
        />
        <Route
          path="/account-opening"
          element={<CustomerRouteWrapper Component={AccountOpeningPage} activePageKey="account-opening" />}
        />
        <Route
          path="/apply-account"
          element={<Navigate to="/account-opening" replace />}
        />
        <Route
          path="/account-requests"
          element={<CustomerRouteWrapper Component={AccountRequestsPage} activePageKey="account-requests" />}
        />
        <Route
          path="/budgets"
          element={<CustomerRouteWrapper Component={BudgetsPage} activePageKey="budgets" />}
        />
        <Route
          path="/savings"
          element={<CustomerRouteWrapper Component={SavingsGoalsPage} activePageKey="savings" />}
        />
        <Route
          path="/cards"
          element={<CustomerRouteWrapper Component={CardsPage} activePageKey="cards" />}
        />
        <Route
          path="/financial-insights"
          element={<CustomerRouteWrapper Component={FinancialInsightsPage} activePageKey="financial-insights" />}
        />
        <Route
          path="/insights"
          element={<Navigate to="/financial-insights" replace />}
        />
        <Route
          path="/recurring-payments"
          element={<CustomerRouteWrapper Component={RecurringPaymentsPage} activePageKey="recurring-payments" />}
        />
        <Route
          path="/subscriptions"
          element={<Navigate to="/recurring-payments" replace />}
        />
        <Route
          path="/financial-reports"
          element={<CustomerRouteWrapper Component={FinancialReportsPage} activePageKey="financial-reports" />}
        />
        <Route
          path="/reports"
          element={<Navigate to="/financial-reports" replace />}
        />
        <Route
          path="/statements"
          element={<CustomerRouteWrapper Component={StatementsPage} activePageKey="statements" />}
        />
        <Route
          path="/support-tickets"
          element={<CustomerRouteWrapper Component={SupportTicketsPage} activePageKey="support-tickets" />}
        />
        <Route
          path="/transfers"
          element={<CustomerRouteWrapper Component={TransfersPage} activePageKey="transfers" />}
        />
        <Route
          path="/bills"
          element={<CustomerRouteWrapper Component={BillPaymentsPage} activePageKey="bills" />}
        />
        <Route
          path="/payments"
          element={<Navigate to="/bills" replace />}
        />
        <Route
          path="/profile"
          element={<CustomerRouteWrapper Component={ProfilePage} activePageKey="profile" />}
        />
        <Route
          path="/security-center"
          element={<CustomerRouteWrapper Component={CustomerSecurityPage} activePageKey="security" />}
        />
        <Route
          path="/my-finances"
          element={<CustomerRouteWrapper Component={UnifiedFinancesPage} activePageKey="my-finances" />}
        />
        <Route
          path="/finances"
          element={<Navigate to="/my-finances" replace />}
        />
        <Route
          path="/imports"
          element={<CustomerRouteWrapper Component={ImportManagementPage} activePageKey="imports" />}
        />
        <Route
          path="/statement-import"
          element={<Navigate to="/imports" replace />}
        />
        <Route
          path="/nexai"
          element={<CustomerRouteWrapper Component={NexAIPage} activePageKey="nexai" />}
        />
        <Route
          path="/nexshield"
          element={<CustomerRouteWrapper Component={NexShieldPage} activePageKey="nexshield" />}
        />
        <Route
          path="/assistant"
          element={<Navigate to="/nexai" replace />}
        />
        </Route>
      </Route>

      {/* 
        ========================================================================
        4. DEDICATED ADMIN MANAGEMENT PORTAL (Strictly Admin Role Only)
        ========================================================================
      */}
      <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
        <Route path="/admin" element={<Navigate to="/admin-panel/overview" replace />} />
        <Route element={<AdminLayout />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/admin/accounts" element={<AdminAccountsPage />} />
          <Route path="/admin/transactions" element={<AdminTransactionsPage />} />
          <Route path="/admin/support" element={<AdminSupportPage />} />
          <Route path="/admin/security" element={<AdminSecurityPage />} />
          <Route path="/admin/nexai" element={<AdminNexAIPage />} />
          <Route path="/admin/system" element={<AdminSystemPage />} />
        </Route>
      </Route>

      {/*
        ========================================================================
        4B. NEW ISOLATED ADMIN PANEL (/admin-panel/*) (Strictly Admin Role Only)
        ========================================================================
      */}
      <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
        <Route path="/admin-panel" element={<Navigate to="/admin-panel/overview" replace />} />
        <Route element={<AdminPanelLayout />}>
          <Route path="/admin-panel/overview" element={<AdminPanelOverview />} />
          <Route path="/admin-panel/users" element={<AdminPanelCustomers />} />
          <Route path="/admin-panel/customers" element={<AdminPanelCustomers />} />
          <Route path="/admin-panel/accounts" element={<AdminPanelAccounts />} />
          <Route path="/admin-panel/transactions" element={<AdminPanelTransactions />} />
          <Route path="/admin-panel/support" element={<AdminPanelSupport />} />
          <Route path="/admin-panel/security" element={<AdminPanelSecurity />} />
          <Route path="/admin-panel/analytics" element={<AdminPanelAnalytics />} />
          <Route path="/admin-panel/system-health" element={<AdminPanelSystemHealth />} />
        </Route>
      </Route>

      {/* 
        ========================================================================
        5. CATCH-ALL ROUTE (404 Fallback)
        ========================================================================
      */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </React.Suspense>
  );
}

export default AppRoutes;
