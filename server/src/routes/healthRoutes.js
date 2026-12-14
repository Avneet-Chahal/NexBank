import { Router } from "express";
import { isDbConnected } from "../config/db.js";
import { verifyEmailConfig } from "../utils/emailService.js";

const router = Router();

/**
 * @route   GET /api/health
 * @desc    System health-check endpoint including MongoDB Atlas and Email SMTP status
 * @access  Public
 */
router.get("/", async (req, res) => {
  const emailStatus = await verifyEmailConfig();
  const databaseConnected = isDbConnected();
  const productionReady = process.env.NODE_ENV !== "production" || (databaseConnected && emailStatus.configured);
  res.status(productionReady ? 200 : 503).json({
    success: productionReady,
    message: productionReady ? "NexBank Core API is operational" : "NexBank production dependencies are not ready",
    data: {
      service: "nexbank-server",
      status: productionReady ? "HEALTHY" : "NOT_READY",
      database: databaseConnected ? "Connected (MongoDB Atlas)" : "Unavailable",
      emailService: emailStatus,
      uptimeSeconds: Math.floor(process.uptime()),
      nodeVersion: process.version,
      environment: process.env.NODE_ENV || "development",
      clientIp: req.ip || req.socket.remoteAddress
    },
    timestamp: new Date().toISOString()
  });
});

export default router;
