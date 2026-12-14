import { Router } from "express";
import mongoose from "mongoose";
import { SupportTicket } from "../models/SupportTicket.js";
import { isDbConnected } from "../config/db.js";
import { requireAuth, optionalAuth } from "../middleware/authMiddleware.js";
import {
  getUserTickets,
  getTicketById,
  createTicket
} from "../data/ticketStore.js";
import { createNotification } from "../data/notificationStore.js";
import { createNotificationEventId, createNotificationOnce } from "../services/notificationService.js";
import { getDesignatedAdminEmail } from "../middleware/authMiddleware.js";
import { sendSupportTicketAdminEmail } from "../utils/emailService.js";

const router = Router();
const DEFAULT_CUSTOMER_ID = "NX-8801";

async function notifyAdminAboutTicket({ ticket, user }) {
  const adminEmail = getDesignatedAdminEmail();
  const emailResult = await sendSupportTicketAdminEmail({
    to: adminEmail,
    customerName: user?.name,
    customerEmail: user?.email,
    accountNumber: user?.accountNumber,
    ticketId: ticket.ticketId || ticket.id,
    category: ticket.category,
    subject: ticket.subject,
    description: ticket.description,
    transactionReference: ticket.transactionReference,
    priority: ticket.priority
  });

  if (!emailResult.sent) {
    console.error(
      `[TICKETS] Admin email notification failed for ${ticket.ticketId || ticket.id}: ${emailResult.reason}`
    );
  }

  return emailResult;
}

function getActiveUserId(req) {
  if (req.user) {
    return req.user._id ? req.user._id.toString() : req.user.id;
  }
  return DEFAULT_CUSTOMER_ID;
}

/**
 * @route   GET /api/tickets
 * @desc    Retrieve customer's support tickets
 * @access  Public / Authenticated
 */
router.get("/", optionalAuth, async (req, res, next) => {
  try {
    const currentUserId = getActiveUserId(req);

    // MongoDB Atlas
    if (isDbConnected() && req.user && req.user._id) {
      const dbTickets = await SupportTicket.find({ user: req.user._id }).sort({ createdAt: -1 });
      return res.status(200).json({
        success: true,
        count: dbTickets.length,
        source: "MongoDB Atlas",
        data: dbTickets,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const items = getUserTickets(currentUserId);
    res.status(200).json({
      success: true,
      count: items.length,
      source: "Development In-Memory Store",
      data: items,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/tickets
 * @desc    Submit a new customer support ticket
 * @access  Private
 */
router.post("/", requireAuth, async (req, res, next) => {
  try {
    const { category, subject, description, transactionReference, priority } = req.body;
    const currentUserId = getActiveUserId(req);

    if (!category || typeof category !== "string") {
      return res.status(400).json({
        success: false,
        error: { message: "Please select an issue category.", statusCode: 400 }
      });
    }

    if (!subject || typeof subject !== "string" || !subject.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Subject line is required.", statusCode: 400 }
      });
    }

    if (!description || typeof description !== "string" || !description.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Detailed issue description is required.", statusCode: 400 }
      });
    }

    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const ticketId = `TKT-2026-${randomSuffix}`;
    const submissionKey = String(req.get("Idempotency-Key") || "").trim();
    if (submissionKey.length > 128) {
      return res.status(400).json({
        success: false,
        error: { message: "Ticket submission reference is invalid.", statusCode: 400 }
      });
    }

    // MongoDB Atlas
    if (isDbConnected() && req.user && req.user._id) {
      let created = submissionKey
        ? await SupportTicket.findOne({ user: req.user._id, submissionKey })
        : null;
      let alreadyExists = Boolean(created);
      if (!created) {
        try {
          created = await SupportTicket.create({
            user: req.user._id,
            ticketId,
            ...(submissionKey ? { submissionKey } : {}),
            category: category.trim(),
            subject: subject.trim(),
            description: description.trim(),
            transactionReference: transactionReference ? transactionReference.trim() : null,
            priority: priority || "Normal",
            status: "Open"
          });
        } catch (createError) {
          if (createError?.code !== 11000 || !submissionKey) throw createError;
          created = await SupportTicket.findOne({ user: req.user._id, submissionKey });
          if (!created) throw createError;
          alreadyExists = true;
        }
      }

      if (created) {
        try {
          const ticketRef = created.ticketId ? ` (ID: ${created.ticketId})` : "";
          await createNotificationOnce({
            user: req.user._id,
            title: "Support Ticket Submitted",
            message: `Your support ticket '${created.subject}' has been submitted successfully${ticketRef}. Our team will review it.`,
            type: "activity",
            eventId: createNotificationEventId("support-ticket-submitted", created._id)
          });
        } catch (notifErr) {
          console.error("[TICKETS] Failed to create in-app notification (handled gracefully):", notifErr.message);
        }

        if (!alreadyExists) {
          await notifyAdminAboutTicket({ ticket: created, user: req.user });
        }
      }

      return res.status(201).json({
        success: true,
        message: "Support ticket registered successfully.",
        data: created,
        idempotent: alreadyExists,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const newTicket = createTicket(
      {
        category,
        subject,
        description,
        transactionReference,
        priority
      },
      currentUserId
    );

    try {
      const ticketRef = newTicket.id ? ` (ID: ${newTicket.id})` : "";
      createNotification(
        {
          title: "Support Ticket Submitted",
          message: `Your support ticket '${newTicket.subject}' has been submitted successfully${ticketRef}. Our team will review it.`,
          type: "activity",
          eventId: `support-ticket-submitted:${newTicket.id}`
        },
        currentUserId
      );
    } catch (notifErr) {
      console.error("[TICKETS] In-memory notification creation error (handled gracefully):", notifErr.message);
    }

    await notifyAdminAboutTicket({ ticket: newTicket, user: req.user });

    res.status(201).json({
      success: true,
      message: "Support ticket registered successfully.",
      data: newTicket,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/tickets/:id
 * @desc    Retrieve single support ticket details
 * @access  Private
 */
router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const { id } = req.params;
    const currentUserId = getActiveUserId(req);

    // MongoDB Atlas
    if (isDbConnected() && req.user && req.user._id) {
      const isObjectId = mongoose.Types.ObjectId.isValid(id);
      const query = isObjectId ? { _id: id, user: req.user._id } : { ticketId: id.toUpperCase(), user: req.user._id };

      const ticket = await SupportTicket.findOne(query);
      if (!ticket) {
        return res.status(404).json({
          success: false,
          error: { message: `Support ticket '${id}' not found.`, statusCode: 404 }
        });
      }

      return res.status(200).json({
        success: true,
        data: ticket,
        timestamp: new Date().toISOString()
      });
    }

    // In-memory fallback
    const item = getTicketById(id, currentUserId);
    if (!item) {
      return res.status(404).json({
        success: false,
        error: { message: `Support ticket '${id}' not found.`, statusCode: 404 }
      });
    }

    res.status(200).json({
      success: true,
      data: item,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/tickets/inquiry
 * @desc    Submit a public contact/helpdesk inquiry with validation
 * @access  Public (Authenticated or Guest)
 */
router.post("/inquiry", optionalAuth, async (req, res, next) => {
  try {
    const { name, email, subject, message, category, phone } = req.body;
    const currentUserId = getActiveUserId(req);

    // 1. Input Validation
    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: { message: "Please provide your full name (at least 2 characters).", statusCode: 400, field: "name" }
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || typeof email !== "string" || !emailRegex.test(email.trim())) {
      return res.status(400).json({
        success: false,
        error: { message: "Please provide a valid email address.", statusCode: 400, field: "email" }
      });
    }

    if (!subject || typeof subject !== "string" || subject.trim().length < 3) {
      return res.status(400).json({
        success: false,
        error: { message: "Subject line must be at least 3 characters.", statusCode: 400, field: "subject" }
      });
    }

    if (!message || typeof message !== "string" || message.trim().length < 10) {
      return res.status(400).json({
        success: false,
        error: { message: "Inquiry message must be at least 10 characters long.", statusCode: 400, field: "message" }
      });
    }

    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const inquiryId = `INQ-2026-${randomSuffix}`;
    const validCategory = [
      "Card Dispute",
      "Transaction Query",
      "Technical Bug",
      "Account Verification",
      "General Inquiry"
    ].includes(category)
      ? category
      : "General Inquiry";
    const fullDescription = `[Contact Form Inquiry from: ${name.trim()} <${email.trim()}>${phone ? ` | Phone: ${phone.trim()}` : ""}]\n\n${message.trim()}`;

    // 2. MongoDB Persistence
    if (isDbConnected()) {
      let targetUserId = req.user ? (req.user._id || req.user.id) : null;

      if (!targetUserId) {
        // If unauthenticated, check if email matches a customer, else attach to default demo user
        const { User } = await import("../models/User.js");
        const matched = await User.findOne({ email: email.trim().toLowerCase() });
        if (matched) {
          targetUserId = matched._id;
        } else {
          const demoUser = await User.findOne({ email: "demo@nexbank.com" });
          if (demoUser) {
            targetUserId = demoUser._id;
          }
        }
      }

      if (targetUserId) {
        const created = await SupportTicket.create({
          user: targetUserId,
          ticketId: inquiryId,
          category: validCategory,
          subject: subject.trim(),
          description: fullDescription,
          priority: "Normal",
          status: "Open"
        });

        return res.status(201).json({
          success: true,
          message: "Thank you for reaching out! Your inquiry has been registered with NexBank Support.",
          data: {
            inquiryId: created.ticketId,
            referenceNumber: created.ticketId,
            ticketId: created.ticketId,
            status: created.status,
            name: name.trim(),
            email: email.trim(),
            subject: created.subject,
            createdAt: created.createdAt
          },
          timestamp: new Date().toISOString()
        });
      }
    }

    // 3. Development fallback stored in the support-ticket data store
    const created = createTicket(
      {
        category: validCategory,
        subject: subject.trim(),
        description: fullDescription,
        priority: "Normal"
      },
      currentUserId
    );

    res.status(201).json({
      success: true,
      message: "Thank you for reaching out! Your inquiry has been registered with NexBank Support.",
      data: {
        inquiryId: created.id,
        referenceNumber: created.id,
        ticketId: created.id,
        status: created.status,
        name: name.trim(),
        email: email.trim(),
        subject: created.subject,
        createdAt: created.createdAt
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

export default router;
