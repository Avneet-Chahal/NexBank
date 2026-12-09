import React, { useEffect, useState } from "react";
import {
  getNotificationPreferences,
  saveNotificationPreferences
} from "../../services/notificationService";
import { useNotification } from "../../context/NotificationContext";
import "./NotificationDrawer.css";

function NotificationIcon({ type }) {
  const common = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, width: 18, height: 18, "aria-hidden": true };
  if (type === "budget_warning") {
    return <svg {...common}><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" /><path d="M12 9v4m0 4h.01" /></svg>;
  }
  if (type === "bill_reminder") {
    return <svg {...common}><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></svg>;
  }
  if (type === "security") {
    return <svg {...common}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /></svg>;
  }
  if (type === "goal_reminder") {
    return <svg {...common}><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></svg>;
  }
  return <svg {...common}><path d="M12 1v22M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" /></svg>;
}

function formatCreatedAt(value) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })
    : "Recently";
}

export function NotificationDrawer({ isOpen, onClose }) {
  const {
    notifications,
    unreadCount,
    isLoading,
    notificationError,
    hasMore,
    loadMoreNotifications,
    markAsRead,
    markAllAsRead,
    removeNotification,
    showToast
  } = useNotification();
  const [preferences, setPreferences] = useState(() => getNotificationPreferences());
  const [showPreferences, setShowPreferences] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    if (isOpen) setActionError("");
  }, [isOpen]);

  const handleMarkItemRead = async (id) => {
    setActionError("");
    try {
      await markAsRead(id);
    } catch (error) {
      setActionError(error.message || "Unable to update this notification.");
    }
  };

  const handleMarkAllRead = async () => {
    setActionError("");
    try {
      await markAllAsRead();
    } catch (error) {
      setActionError(error.message || "Unable to mark notifications as read.");
    }
  };

  const handleDismiss = async (id) => {
    setActionError("");
    try {
      await removeNotification(id);
    } catch (error) {
      setActionError(error.message || "Unable to dismiss this notification.");
    }
  };

  const handleTogglePref = (key) => {
    const updated = { ...preferences, [key]: !preferences[key] };
    setPreferences(updated);
    saveNotificationPreferences(updated);
    showToast({
      type: "success",
      title: "Notification Preferences Updated",
      message: "Your notification preferences were saved on this device."
    });
  };

  if (!isOpen) return null;

  const unreadNotifications = notifications.filter((item) => !item.isRead);
  const readNotifications = notifications.filter((item) => item.isRead);
  const renderNotification = (notification) => {
    const id = notification.id || notification._id;
    const type = notification.type || "activity";
    return (
      <article
        key={id}
        className={`notif-item ${!notification.isRead ? "notif-item--unread" : ""}`}
        onClick={() => !notification.isRead && handleMarkItemRead(id)}
      >
        <div className={`notif-item__icon notif-item__icon--${type}`}>
          <NotificationIcon type={type} />
        </div>
        <div className="notif-item__content">
          <h4 className="notif-item__title">{notification.title}</h4>
          <p className="notif-item__message">{notification.message}</p>
          <time className="notif-item__time" dateTime={notification.createdAt || undefined}>
            {formatCreatedAt(notification.createdAt)}
          </time>
        </div>
        {!notification.isRead && <span className="notif-item__unread-dot" title="Unread" />}
        <button
          type="button"
          className="notif-item__dismiss"
          onClick={(event) => {
            event.stopPropagation();
            handleDismiss(id);
          }}
          title="Dismiss notification"
          aria-label={`Dismiss ${notification.title}`}
        >
          &times;
        </button>
      </article>
    );
  };

  return (
    <>
      <div className="notif-backdrop" onClick={onClose} />
      <aside className="notif-drawer" role="dialog" aria-modal="true" aria-label="Notifications">
        <div className="notif-header">
          <div className="notif-header__title-wrap">
            <h3 className="notif-header__title">Notifications</h3>
            {unreadCount > 0 && <span className="notif-unread-badge">{unreadCount} unread</span>}
          </div>
          <button type="button" className="notif-close-btn" onClick={onClose} aria-label="Close notifications">
            &times;
          </button>
        </div>

        <div className="notif-toolbar">
          <button type="button" className="notif-mark-read-btn" onClick={handleMarkAllRead} disabled={unreadCount === 0 || isLoading}>
            Mark all as read
          </button>
          <button type="button" className="notif-prefs-toggle-btn" onClick={() => setShowPreferences((show) => !show)}>
            {showPreferences ? "Close Settings" : "Preferences"}
          </button>
        </div>

        {showPreferences && (
          <div className="notif-preferences-panel">
            <div className="notif-prefs-title">Notification Channels &amp; Alerts</div>
            {[
              ["budgetAlerts", "Budget Threshold Warnings (80% / 100%)"],
              ["billReminders", "Upcoming Bill Reminders"],
              ["securityNotices", "Security & Device Notices"]
            ].map(([key, label]) => (
              <div className="notif-toggle-row" key={key}>
                <span className="notif-toggle-label">{label}</span>
                <label className="notif-switch" aria-label={`Toggle ${label}`}>
                  <input type="checkbox" checked={Boolean(preferences[key])} onChange={() => handleTogglePref(key)} />
                  <span className="notif-slider" />
                </label>
              </div>
            ))}
          </div>
        )}

        <div className="notif-list" aria-live="polite">
          {(notificationError || actionError) && (
            <div className="notif-error" role="alert">{actionError || notificationError}</div>
          )}
          {isLoading && notifications.length === 0 && <p className="notif-loading">Loading notifications…</p>}
          {!isLoading && notifications.length === 0 && !notificationError ? (
            <div className="chart-empty-state">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="36" height="36" aria-hidden="true">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              <p>No notifications yet.</p>
            </div>
          ) : (
            <>
              {unreadNotifications.length > 0 && (
                <section className="notif-group" aria-labelledby="notif-unread-heading">
                  <h4 id="notif-unread-heading" className="notif-group__heading">Unread</h4>
                  {unreadNotifications.map(renderNotification)}
                </section>
              )}
              {readNotifications.length > 0 && (
                <section className="notif-group" aria-labelledby="notif-read-heading">
                  <h4 id="notif-read-heading" className="notif-group__heading">Earlier</h4>
                  {readNotifications.map(renderNotification)}
                </section>
              )}
            </>
          )}
          {hasMore && (
            <button type="button" className="notif-load-more" onClick={loadMoreNotifications} disabled={isLoading}>
              {isLoading ? "Loading…" : "Load more"}
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

export default NotificationDrawer;
