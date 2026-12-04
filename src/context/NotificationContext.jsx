import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import {
  fetchNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  dismissNotification
} from "../services/notificationService";

/**
 * NexBank – Global Notifications Context
 * 
 * Provides:
 * - Real-time unread count and notification list
 * - Global Drawer toggle / open / close handlers
 * - Synchronization via custom events and periodic refresh
 */
export const NotificationContext = createContext(null);

export function NotificationProvider({ children }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [dataSource, setDataSource] = useState("Loading...");
  const [isLoading, setIsLoading] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const refreshNotifications = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetchNotifications();
      if (res) {
        setNotifications(res.notifications || []);
        setUnreadCount(typeof res.unreadCount === "number" ? res.unreadCount : 0);
        setDataSource(res.source || "Backend");
      }
    } catch (err) {
      console.warn("[NOTIFICATIONS] Refresh error:", err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshNotifications();

    const handleUpdate = () => refreshNotifications();
    window.addEventListener("nexbank_notification_updated", handleUpdate);
    return () => {
      window.removeEventListener("nexbank_notification_updated", handleUpdate);
    };
  }, [refreshNotifications]);

  const markAsRead = useCallback(async (id) => {
    await markNotificationRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id || n._id === id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));
  }, []);

  const markAllAsRead = useCallback(async () => {
    await markAllNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  }, []);

  const removeNotification = useCallback(async (id) => {
    await dismissNotification(id);
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id || n._id === id);
      if (target && !target.isRead) {
        setUnreadCount((c) => Math.max(0, c - 1));
      }
      return prev.filter((n) => n.id !== id && n._id !== id);
    });
  }, []);

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);
  const toggleDrawer = useCallback(() => setIsDrawerOpen((prev) => !prev), []);

  const value = {
    notifications,
    unreadCount,
    dataSource,
    isLoading,
    isDrawerOpen,
    openDrawer,
    closeDrawer,
    toggleDrawer,
    refreshNotifications,
    markAsRead,
    markAllAsRead,
    removeNotification
  };

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotification() {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error("useNotification must be used within a NotificationProvider");
  }
  return context;
}

export default NotificationContext;
