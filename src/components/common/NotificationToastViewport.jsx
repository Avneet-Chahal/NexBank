import React from "react";
import "./NotificationToastViewport.css";

const TOAST_ICON = {
  success: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="m5 12 4 4L19 6" />
    </svg>
  ),
  info: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8h.01" />
    </svg>
  ),
  warning: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 3 2.8 20h18.4L12 3Z" />
      <path d="M12 9v4m0 3h.01" />
    </svg>
  ),
  error: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="m9 9 6 6m0-6-6 6" />
    </svg>
  )
};

export function NotificationToastViewport({ toasts, onDismiss }) {
  return (
    <div className="nex-toast-viewport" aria-live="polite" aria-relevant="additions">
      {toasts.map((toast) => (
        <article
          key={toast.id}
          className={`nex-toast nex-toast--${toast.type}${toast.exiting ? " nex-toast--exiting" : ""}`}
          role={toast.type === "error" ? "alert" : "status"}
        >
          <span className="nex-toast__icon">{TOAST_ICON[toast.type] || TOAST_ICON.info}</span>
          <div className="nex-toast__copy">
            <strong>{toast.title}</strong>
            <p>{toast.message}</p>
          </div>
          <button type="button" className="nex-toast__close" onClick={() => onDismiss(toast.id)} aria-label="Dismiss notification">
            ×
          </button>
        </article>
      ))}
    </div>
  );
}

export default NotificationToastViewport;
