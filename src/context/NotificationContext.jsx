import React, { createContext, useCallback, useContext, useState } from "react";

const NotificationContext = createContext({ showToast: () => {} });

export function NotificationProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const showToast = useCallback(({ type = "info", title = "NexBank", message = "" }) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((items) => [...items.slice(-2), { id, type, title, message }]);
    window.setTimeout(() => setToasts((items) => items.filter((item) => item.id !== id)), 4200);
  }, []);
  return (
    <NotificationContext.Provider value={{ showToast }}>
      {children}
      <div aria-live="polite" style={{ position: "fixed", right: 20, bottom: 20, zIndex: 9999, display: "grid", gap: 8, maxWidth: 360 }}>
        {toasts.map((toast) => (
          <div key={toast.id} role="status" style={{ padding: "12px 16px", borderRadius: 12, color: "#fff", background: toast.type === "error" ? "#991b1b" : "#14532d", boxShadow: "0 8px 24px #0003" }}>
            <strong>{toast.title}</strong><div>{toast.message}</div>
          </div>
        ))}
      </div>
    </NotificationContext.Provider>
  );
}

export function useNotification() { return useContext(NotificationContext); }
