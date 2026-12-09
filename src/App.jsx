import React from "react";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import { NotificationProvider } from "./context/NotificationContext";
import { LedgerProvider } from "./context/LedgerContext";
import UIErrorBoundary from "./components/common/UIErrorBoundary";
import AppRoutes from "./routes/AppRoutes";
import "./App.css";

/**
 * NexBank – Root Application Component
 * 
 * Sets up core application architecture:
 * 1. BrowserRouter: Declarative routing for all public, auth, customer, and admin pages
 * 2. AuthProvider: Global session and role-based access control (RBAC)
 * 3. NotificationProvider: Global notification alerts and drawer management
 * 4. LedgerProvider: Unified authoritative balance and transaction engine
 * 5. AppRoutes: Centralized route tree with protected customer guards
 */
export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <NotificationProvider>
          <LedgerProvider>
            <div className="nex-app">
              <UIErrorBoundary
                name="Application"
                fallback={
                  <main role="alert" style={{ maxWidth: 560, margin: "10vh auto", padding: 32, textAlign: "center" }}>
                    <h1>We couldn't display NexBank</h1>
                    <p>Please reload the page. The error has been logged for investigation.</p>
                    <button type="button" onClick={() => window.location.reload()}>Reload NexBank</button>
                  </main>
                }
              >
                <AppRoutes />
              </UIErrorBoundary>
            </div>
          </LedgerProvider>
        </NotificationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
