import { Router } from "express";
import mongoose from "mongoose";
import { Notification } from "../models/Notification.js";
import { isDbConnected } from "../config/db.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import {
  getUserNotifications,
  markAsRead,
  markAllAsRead,
  deleteNotification
} from "../data/notificationStore.js";

const router = Router();

function getActiveUserId(req) {
  return req.user?._id ? req.user._id.toString() : req.user?.id;
}

function encodeCursor(notification) {
  return Buffer.from(JSON.stringify({
    createdAt: new Date(notification.createdAt).toISOString(),
    id: String(notification._id || notification.id)
  })).toString("base64url");
}

function decodeCursor(value) {
  try {
    const cursor = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
    const createdAt = new Date(cursor.createdAt);
    if (!cursor.id || Number.isNaN(createdAt.getTime())) return null;
    return { id: String(cursor.id), createdAt };
  } catch {
    return null;
  }
}

/**
 * @route   GET /api/notifications
 * @desc    Retrieve notifications for authenticated customer
 * @access  Private
 */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const currentUserId = getActiveUserId(req);
    const limit = Math.max(1, Math.min(50, Number.parseInt(req.query.limit, 10) || 20));
    const before = req.query.before ? String(req.query.before) : null;
    const cursor = before ? decodeCursor(before) : null;
    if (before && !cursor) {
      return res.status(400).json({
        success: false,
        error: { message: "Invalid notification pagination cursor.", statusCode: 400 }
      });
    }

    if (isDbConnected()) {
      const filter = { user: currentUserId };
      if (cursor) {
        if (!mongoose.Types.ObjectId.isValid(cursor.id)) {
          return res.status(400).json({
            success: false,
            error: { message: "Invalid notification pagination cursor.", statusCode: 400 }
          });
        }
        filter.$or = [
          { createdAt: { $lt: cursor.createdAt } },
          { createdAt: cursor.createdAt, _id: { $lt: cursor.id } }
        ];
      }

      const [items, unreadCount, count] = await Promise.all([
        Notification.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit + 1),
        Notification.countDocuments({ user: currentUserId, isRead: false }),
        Notification.countDocuments({ user: currentUserId })
      ]);
      const hasMore = items.length > limit;
      const data = hasMore ? items.slice(0, limit) : items;

      return res.status(200).json({
        success: true,
        count,
        unreadCount,
        source: "MongoDB Atlas",
        data,
        hasMore,
        nextCursor: hasMore ? encodeCursor(data[data.length - 1]) : null,
        timestamp: new Date().toISOString()
      });
    }

    const allItems = getUserNotifications(currentUserId);
    const beforeIndex = cursor
      ? allItems.findIndex((item) => item.id === cursor.id || item._id === cursor.id)
      : -1;
    const offset = !cursor
      ? 0
      : beforeIndex >= 0
        ? beforeIndex + 1
        : allItems.findIndex((item) => {
          const itemDate = new Date(item.createdAt).getTime();
          const cursorDate = cursor.createdAt.getTime();
          return itemDate < cursorDate || (itemDate === cursorDate && String(item.id) < cursor.id);
        });
    const safeOffset = offset < 0 ? allItems.length : offset;
    const items = allItems.slice(safeOffset, safeOffset + limit + 1);
    const hasMore = items.length > limit;
    const data = hasMore ? items.slice(0, limit) : items;
    const unreadCount = allItems.filter((n) => !n.isRead).length;

    return res.status(200).json({
      success: true,
      count: allItems.length,
      unreadCount,
      source: "Development In-Memory Store",
      data,
      hasMore,
      nextCursor: hasMore ? encodeCursor(data[data.length - 1]) : null,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/notifications/:id/read
 * @desc    Mark single notification as read
 * @access  Private
 */
router.patch("/:id/read", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const currentUserId = getActiveUserId(req);

    // MongoDB Atlas
    const userId = req.user ? (req.user._id ? req.user._id.toString() : req.user.id) : null;
    if (isDbConnected() && userId) {
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const query = isObjectId ? { _id: id, user: userId } : { id, user: userId };

      const updated = await Notification.findOneAndUpdate(
        query,
        { isRead: true },
        { new: true }
      );
      if (!updated) {
        return res.status(404).json({
          success: false,
          error: { message: "Notification not found.", statusCode: 404 }
        });
      }

      return res.status(200).json({
        success: true,
        message: "Notification marked as read.",
        data: updated,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const item = markAsRead(id, currentUserId);
    if (!item) {
      return res.status(404).json({
        success: false,
        error: { message: "Notification not found.", statusCode: 404 }
      });
    }
    res.status(200).json({
      success: true,
      message: "Notification marked as read.",
      data: item,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   PATCH /api/notifications/mark-all-read
 * @desc    Mark all customer notifications as read
 * @access  Private
 */
router.patch("/mark-all-read", requireAuth, async (req, res, next) => {
  try {
    const currentUserId = getActiveUserId(req);

    // MongoDB Atlas
    const userId = req.user ? (req.user._id ? req.user._id.toString() : req.user.id) : null;
    if (isDbConnected() && userId) {
      await Notification.updateMany({ user: userId, isRead: false }, { isRead: true });

      return res.status(200).json({
        success: true,
        message: "All notifications marked as read.",
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    markAllAsRead(currentUserId);
    res.status(200).json({
      success: true,
      message: "All notifications marked as read.",
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/notifications/:id
 * @desc    Dismiss / delete a notification
 * @access  Private
 */
router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const currentUserId = getActiveUserId(req);

    // MongoDB Atlas
    const userId = req.user ? (req.user._id ? req.user._id.toString() : req.user.id) : null;
    if (isDbConnected() && userId) {
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const query = isObjectId ? { _id: id, user: userId } : { id, user: userId };

      const deleted = await Notification.findOneAndDelete(query);
      if (!deleted) {
        return res.status(404).json({
          success: false,
          error: { message: "Notification not found.", statusCode: 404 }
        });
      }
      return res.status(200).json({
        success: true,
        message: "Notification dismissed successfully.",
        deletedId: id,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const deleted = deleteNotification(id, currentUserId);
    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: { message: "Notification not found.", statusCode: 404 }
      });
    }
    res.status(200).json({
      success: true,
      message: "Notification dismissed successfully.",
      deletedId: id,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

export default router;
