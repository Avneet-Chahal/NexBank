import { Router } from "express";
import mongoose from "mongoose";
import { RiskAssessment } from "../models/RiskAssessment.js";
import { Transaction } from "../models/Transaction.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { isDbConnected } from "../config/db.js";
import {
  fetchEligibleUserTransactions,
  countEligibleUserTransactions,
  getMongoUserId,
  getNexShieldAssessmentQuery,
  getNexShieldMinimumHistory,
  NEXSHIELD_MODEL_VERSION,
  requestNexShieldAnalysis
} from "../services/nexShieldService.js";

const router = Router();
const RISK_LEVELS = new Set(["low", "medium", "high"]);

function getActiveAssessmentStages(userId) {
  return [
    {
      $lookup: {
        from: Transaction.collection.name,
        localField: "transaction",
        foreignField: "_id",
        as: "ledgerTransaction"
      }
    },
    { $unwind: "$ledgerTransaction" },
    {
      $match: {
        "ledgerTransaction.user": userId,
        "ledgerTransaction.status": "Completed",
        "ledgerTransaction.isReversed": { $ne: true }
      }
    }
  ];
}

function requireDatabase(res) {
  if (isDbConnected()) return false;
  res.status(503).json({
    success: false,
    error: { message: "NexShield requires the MongoDB ledger.", statusCode: 503 }
  });
  return true;
}

function parsePageValue(value, fallback, maximum) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, maximum);
}

router.post("/analyze", requireAuth, async (req, res, next) => {
  try {
    if (requireDatabase(res)) return;
    const userId = getMongoUserId(req.user);
    const transactions = await fetchEligibleUserTransactions(userId);
    const result = await requestNexShieldAnalysis(userId, transactions);

    if (result.status === "insufficient_history" || result.status === "insufficient_class_history") {
      return res.status(200).json({
        success: true,
        status: result.status,
        message: result.status === "insufficient_history"
          ? "There is not enough eligible transaction history to generate risk assessments."
          : "There is not enough comparable history in any transaction class to generate risk assessments.",
        data: {
          eligibleHistoryCount: result.eligibleHistoryCount,
          requiredHistoryCount: result.requiredHistoryCount,
          modelVersion: result.modelVersion,
          assessments: [],
          unscoredTransactions: result.unscoredTransactions
        }
      });
    }

    const transactionsById = new Map(
      transactions.map((transaction) => [transaction._id.toString(), transaction])
    );
    const storedAssessments = [];
    for (const assessment of result.assessments) {
      const sourceTransaction = transactionsById.get(assessment.transactionId);
      if (!sourceTransaction) {
        const error = new Error("NexShield returned an assessment without a matching owned transaction.");
        error.statusCode = 502;
        throw error;
      }

      const filter = {
        user: userId,
        transaction: new mongoose.Types.ObjectId(assessment.transactionId),
        modelVersion: result.modelVersion
      };
      const update = {
        transactionId: sourceTransaction.transactionId,
        riskScore: assessment.riskScore,
        riskLevel: assessment.riskLevel,
        reasons: assessment.reasons,
        assessedAt: new Date()
      };

      try {
        await RiskAssessment.updateOne(filter, { $set: update }, {
          upsert: true,
          runValidators: true
        });
      } catch (error) {
        if (error.code !== 11000) throw error;
        await RiskAssessment.updateOne(filter, { $set: update }, { runValidators: true });
      }

      const stored = await RiskAssessment.findOne(filter)
        .populate("transaction", "transactionId title date amount type category")
        .lean();
      if (stored) storedAssessments.push(stored);
    }

    return res.status(200).json({
      success: true,
      status: "scored",
      message: "Transaction risk analysis completed.",
      data: {
        eligibleHistoryCount: result.eligibleHistoryCount,
        requiredHistoryCount: result.requiredHistoryCount,
        modelVersion: result.modelVersion,
        assessments: storedAssessments,
        unscoredTransactions: result.unscoredTransactions
      }
    });
  } catch (error) {
    next(error);
  }
});

router.get("/assessments", requireAuth, async (req, res, next) => {
  try {
    if (requireDatabase(res)) return;
    const userId = getMongoUserId(req.user);
    const page = parsePageValue(req.query.page, 1, Number.MAX_SAFE_INTEGER);
    const limit = parsePageValue(req.query.limit, 50, 100);
    const riskLevel = typeof req.query.riskLevel === "string"
      ? req.query.riskLevel.toLowerCase()
      : "";
    if (riskLevel && !RISK_LEVELS.has(riskLevel)) {
      return res.status(400).json({
        success: false,
        error: { message: "riskLevel must be low, medium, or high.", statusCode: 400 }
      });
    }

    const query = getNexShieldAssessmentQuery(userId);
    if (riskLevel) query.riskLevel = riskLevel;
    const [result = { assessments: [], total: [] }] = await RiskAssessment.aggregate([
      { $match: query },
      ...getActiveAssessmentStages(userId),
      {
        $facet: {
          assessments: [
            { $sort: { assessedAt: -1 } },
            { $skip: (page - 1) * limit },
            { $limit: limit },
            {
              $project: {
                _id: 1,
                transactionId: 1,
                riskScore: 1,
                riskLevel: 1,
                reasons: 1,
                modelVersion: 1,
                assessedAt: 1,
                transaction: {
                  _id: "$ledgerTransaction._id",
                  transactionId: "$ledgerTransaction.transactionId",
                  title: "$ledgerTransaction.title",
                  date: "$ledgerTransaction.date",
                  amount: "$ledgerTransaction.amount",
                  type: "$ledgerTransaction.type",
                  category: "$ledgerTransaction.category",
                  status: "$ledgerTransaction.status",
                  isReversed: "$ledgerTransaction.isReversed"
                }
              }
            }
          ],
          total: [{ $count: "count" }]
        }
      }
    ]);
    const assessments = result.assessments;
    const count = result.total[0]?.count || 0;

    return res.status(200).json({
      success: true,
      count,
      page,
      limit,
      data: assessments
    });
  } catch (error) {
    next(error);
  }
});

router.get("/summary", requireAuth, async (req, res, next) => {
  try {
    if (requireDatabase(res)) return;
    const userId = getMongoUserId(req.user);
    const [groups, eligibleHistoryCount] = await Promise.all([
      RiskAssessment.aggregate([
        { $match: getNexShieldAssessmentQuery(userId) },
        ...getActiveAssessmentStages(userId),
        {
          $group: {
            _id: "$riskLevel",
            count: { $sum: 1 },
            averageRiskScore: { $avg: "$riskScore" },
            highestRiskScore: { $max: "$riskScore" }
          }
        }
      ]),
      countEligibleUserTransactions(userId)
    ]);
    const byLevel = Object.fromEntries(groups.map((group) => [group._id, group]));
    const total = groups.reduce((count, group) => count + group.count, 0);

    return res.status(200).json({
      success: true,
      data: {
        modelVersion: NEXSHIELD_MODEL_VERSION,
        eligibleHistoryCount,
        requiredHistoryCount: getNexShieldMinimumHistory(),
        totalAssessments: total,
        levels: {
          low: byLevel.low || { count: 0, averageRiskScore: null, highestRiskScore: null },
          medium: byLevel.medium || { count: 0, averageRiskScore: null, highestRiskScore: null },
          high: byLevel.high || { count: 0, averageRiskScore: null, highestRiskScore: null }
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

export default router;
