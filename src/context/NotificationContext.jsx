import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  dismissNotification
} from "../services/notificationService";
import { useAuth } from "./AuthContext";
import NotificationToastViewport from "../components/common/NotificationToastViewport";
import UIErrorBoundary from "../components/common/UIErrorBoundary";

const PAGE_SIZE = 20;
const TOAST_DURATION_MS = 4500;
const TOAST_EXIT_MS = 190;

export const NotificationContext = createContext(null);

function getNotificationId(notification) {
  return String(notification?.id || notification?._id || "");
}

export function NotificationProvider({ children }) {
  const { currentUser, isAuthenticated } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dataSource, setDataSource] = useState("Loading...");
  const [isLoading, setIsLoading] = useState(false);
  const [notificationError, setNotificationError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const toastTimers = useRef(new Map());
  const toastSequence = useRef(0);
  const currentUserId = currentUser?.id || currentUser?._id || null;
  const activeUserId = useRef(currentUserId);

  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([]);
      setUnreadCount(0);
      setHasMore(false);
      setNextCursor(null);
      setDataSource("Signed out");
      setNotificationError("");
      return;
    }

    const requestUserId = currentUserId;
    setIsLoading(true);
    setNotificationError("");
    try {
      const result = await fetchNotifications({ limit: PAGE_SIZE });
      if (activeUserId.current !== requestUserId) return;
      setNotifications(result.notifications);
      setUnreadCount(result.unreadCount);
      setDataSource(result.source);
      setHasMore(result.hasMore);
      setNextCursor(result.nextCursor);
    } catch (error) {
      if (activeUserId.current === requestUserId) {
        setNotificationError(error.message || "Unable to load notifications.");
      }
    } finally {
      if (activeUserId.current === requestUserId) setIsLoading(false);
    }
  }, [currentUserId, isAuthenticated]);

  const loadMoreNotifications = useCallback(async () => {
    if (!isAuthenticated || !hasMore || !nextCursor || isLoading) return;
    const requestUserId = currentUserId;
    setIsLoading(true);
    setNotificationError("");
    try {
      const result = await fetchNotifications({ before: nextCursor, limit: PAGE_SIZE });
      if (activeUserId.current !== requestUserId) return;
      setNotifications((current) => {
        const ids = new Set(current.map(getNotificationId));
        return [...current, ...result.notifications.filter((item) => !ids.has(getNotificationId(item)))];
      });
      setUnreadCount(result.unreadCount);
      setDataSource(result.source);
      setHasMore(result.hasMore);
      setNextCursor(result.nextCursor);
    } catch (error) {
      if (activeUserId.current === requestUserId) {
        setNotificationError(error.message || "Unable to load more notifications.");
      }
    } finally {
      if (activeUserId.current === requestUserId) setIsLoading(false);
    }
  }, [currentUserId, hasMore, isAuthenticated, isLoading, nextCursor]);

  const dismissToast = useCallback((id) => {
    const timer = toastTimers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      clearTimeout(timer.exitTimer);
    }
    setToasts((current) => current.map((toast) =>
      toast.id === id ? { ...toast, exiting: true } : toast
    ));
    const exitTimer = setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
      toastTimers.current.delete(id);
    }, TOAST_EXIT_MS);
    toastTimers.current.set(id, { exitTimer });
  }, []);

  const showToast = useCallback(({ type = "info", title, message, duration = TOAST_DURATION_MS }) => {
    if (!title || !message) return;
    const id = `toast-${Date.now()}-${toastSequence.current++}`;
    setToasts((current) => [...current.slice(-3), { id, type, title, message }]);
    const autoTimer = setTimeout(() => dismissToast(id), duration);
    toastTimers.current.set(id, autoTimer);

    if (type === "success") {
      window.dispatchEvent(new CustomEvent("nexbank_notification_updated"));
    }
  }, [dismissToast]);

  useEffect(() => {
    activeUserId.current = currentUserId;
    setNotifications([]);
    setUnreadCount(0);
    setHasMore(false);
    setNextCursor(null);
    setNotificationError("");
    setIsDrawerOpen(false);
    setToasts([]);
    toastTimers.current.forEach((timer) => {
      clearTimeout(timer);
      if (timer?.exitTimer) clearTimeout(timer.exitTimer);
    });
    toastTimers.current.clear();
    if (!isAuthenticated) return undefined;

    refreshNotifications();
    const handleNotificationUpdate = () => refreshNotifications();
    window.addEventListener("nexbank_notification_updated", handleNotificationUpdate);
    const refreshTimer = window.setInterval(refreshNotifications, 60000);
    return () => {
      window.removeEventListener("nexbank_notification_updated", handleNotificationUpdate);
      window.clearInterval(refreshTimer);
    };
  }, [currentUserId, isAuthenticated, refreshNotifications]);

  useEffect(() => () => {
    toastTimers.current.forEach((timer) => {
      clearTimeout(timer);
      if (timer?.exitTimer) clearTimeout(timer.exitTimer);
    });
    toastTimers.current.clear();
  }, []);

  const markAsRead = useCallback(async (id) => {
    const target = notifications.find((item) => getNotificationId(item) === String(id));
    if (!target || target.isRead) return;
    await markNotificationRead(id);
    setNotifications((current) => current.map((item) =>
      getNotificationId(item) === String(id) ? { ...item, isRead: true } : item
    ));
    setUnreadCount((count) => Math.max(0, count - 1));
  }, [notifications]);

  const markAllAsRead = useCallback(async () => {
    if (unreadCount === 0) return;
    await markAllNotificationsRead();
    setNotifications((current) => current.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);
  }, [unreadCount]);

  const removeNotification = useCallback(async (id) => {
    const target = notifications.find((item) => getNotificationId(item) === String(id));
    if (!target) return;
    await dismissNotification(id);
    setNotifications((current) => current.filter((item) => getNotificationId(item) !== String(id)));
    if (!target.isRead) setUnreadCount((count) => Math.max(0, count - 1));
  }, [notifications]);

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const toggleDrawer = useCallback(() => setIsDrawerOpen((previous) => !previous), []);

  const value = {
    notifications,
    unreadCount,
    dataSource,
    isLoading,
    notificationError,
    hasMore,
    isDrawerOpen,
    openDrawer,
    closeDrawer,
    toggleDrawer,
    refreshNotifications,
    loadMoreNotifications,
    markAsRead,
    markAllAsRead,
    removeNotification,
    toasts,
    showToast,
    dismissToast
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <UIErrorBoundary
        name="Notification toast"
        fallback={
          <div role="status" style={{ position: "fixed", right: 16, bottom: 16, zIndex: 1200, padding: 12, background: "#fff", border: "1px solid #dbe3ef", borderRadius: 10 }}>
            Notifications are temporarily unavailable.
          </div>
        }
      >
        <NotificationToastViewport toasts={toasts} onDismiss={dismissToast} />
      </UIErrorBoundary>
    </NotificationContext.Provider>
  );
}

export function useNotification() {
  const context = useContext(NotificationContext);
  if (!context) throw new Error("useNotification must be used within a NotificationProvider");
  return context;
}

export default NotificationContext;
