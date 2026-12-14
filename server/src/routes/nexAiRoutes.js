import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { isDbConnected } from "../config/db.js";
import NexAIMessage from "../models/NexAIMessage.js";
import { Card } from "../models/Card.js";
import { sanitizeUserInput, maskSensitiveData } from "../utils/aiSecurity.js";
import { recordSecurityEvent } from "../utils/securityUtils.js";
import {
  QUERY_TYPES,
  classifyFinancialIntent,
  calculateCategorySpending,
  calculateMonthlyCashflow,
  calculateMonthOverMonth,
  calculateRecurringCommitments,
  calculateBudgetUtilization,
  calculateSavingsGoalAdvice,
  calculateFinancialHealthSummary,
  calculateWhatIfScenario,
  calculateAccountBalanceSummary,
  calculateRecentTransactions
} from "../services/financialQueryService.js";
import {
  getActiveAiProvider,
  generateAiExplanation
} from "../services/aiProvider.js";

const router = Router();

const ACADEMIC_DISCLAIMER =
  "NexAI provides informational insights based on verified database calculations. Projections and simulations are estimates and do not constitute certified tax, legal, or investment advice.";

/**
 * @route   POST /api/nexai/chat
 * @desc    Submit a natural-language financial question and receive an authoritative, verified answer
 * @access  Private
 */
router.post("/chat", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { message, conversationId, cardId } = req.body;
    let selectedCard = null;
    let isPrimaryCard = false;
    if (cardId) {
      selectedCard = await Card.findOne({ _id: cardId, user: userId });
      if (!selectedCard) {
        return res.status(404).json({
          success: false,
          error: { message: "Selected card not found or access denied.", statusCode: 404 }
        });
      }
      isPrimaryCard = Boolean(selectedCard.isPrimary);
    }

    if (!message || typeof message !== "string" || !message.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "Please provide a valid question for NexAI.", statusCode: 400 }
      });
    }

    // 1. Prompt Injection & Adversarial Defense Check
    const securityCheck = sanitizeUserInput(message);
    if (!securityCheck.isSafe) {
      if (isDbConnected()) {
        await recordSecurityEvent({
          user: req.user,
          eventType: "PROMPT_INJECTION_BLOCKED",
          status: "WARNING",
          req,
          metadata: { reason: securityCheck.reason, rawSnippet: message.slice(0, 80) }
        }).catch(() => {});
      }

      return res.status(200).json({
        success: true,
        message:
          "⚠️ **Security Notice:** Your query contained blocked syntax or prompt injection patterns. NexAI only answers direct, natural language questions regarding your personal banking ledger, savings goals, and budgets.",
        queryType: "SECURITY_BLOCKED",
        financialData: null,
        sources: [],
        followUps: [
          "Where did I spend the most this month?",
          "What is my savings rate?",
          "Give me a summary of my financial health"
        ],
        provider: "security-guard",
        providerLabel: "NexBank Security Guardrail",
        isLiveLLM: false,
        disclaimer: ACADEMIC_DISCLAIMER
      });
    }

    const cleanPrompt = securityCheck.text;

    // 2. Classify intent deterministically
    const intent = classifyFinancialIntent(cleanPrompt);
    const queryType = intent.queryType;

    // 3. Compute Authoritative Financial Data (MongoDB Aggregation Pipelines)
    let financialData = null;
    let sources = ["NexBank Simulated"];

    if (isDbConnected()) {
      switch (queryType) {
        case QUERY_TYPES.TOP_SPENDING_CATEGORIES:
          financialData = await calculateCategorySpending(userId, intent.dateRange, intent.limit || 5, cardId, isPrimaryCard);
          sources = ["NexBank Simulated", "Statement Import", "Manual External Account"];
          break;

        case QUERY_TYPES.MONTH_OVER_MONTH_COMPARISON:
        case QUERY_TYPES.CATEGORY_INCREASE:
          financialData = await calculateMonthOverMonth(userId, intent.currentMonth, intent.priorMonth, cardId, isPrimaryCard);
          sources = ["NexBank Simulated", "Statement Import", "Manual External Account"];
          break;

        case QUERY_TYPES.INCOME_SUMMARY:
          financialData = await calculateMonthlyCashflow(userId, intent.dateRange, cardId, isPrimaryCard);
          sources = ["NexBank Simulated", "Statement Import", "Manual External Account"];
          break;

        case QUERY_TYPES.SAVINGS_RATE:
          financialData = await calculateMonthlyCashflow(userId, intent.dateRange, cardId, isPrimaryCard);
          sources = ["NexBank Simulated", "Statement Import", "Manual External Account"];
          break;

        case QUERY_TYPES.RECURRING_COMMITMENTS:
          financialData = await calculateRecurringCommitments(userId, cardId, isPrimaryCard);
          sources = ["Recurring Subscriptions"];
          break;

        case QUERY_TYPES.SAVINGS_GOAL_ADVICE:
          financialData = await calculateSavingsGoalAdvice(userId, intent.goalName, cardId, isPrimaryCard);
          sources = ["Budgets & Goals"];
          break;

        case QUERY_TYPES.BUDGET_UTILIZATION:
          financialData = await calculateBudgetUtilization(userId, intent.month, cardId, isPrimaryCard);
          sources = ["Budgets & Goals", "NexBank Simulated", "Statement Import"];
          break;

        case QUERY_TYPES.WHAT_IF_SCENARIO:
          financialData = await calculateWhatIfScenario(userId, intent.category, intent.reductionPercent, null, cardId, isPrimaryCard);
          sources = ["NexBank Simulated", "Statement Import"];
          break;

        case QUERY_TYPES.ACCOUNT_BALANCE_SUMMARY:
          financialData = await calculateAccountBalanceSummary(userId, cardId, isPrimaryCard);
          sources = ["NexBank Simulated", "Manual External Account"];
          break;

        case QUERY_TYPES.RECENT_TRANSACTIONS:
          financialData = await calculateRecentTransactions(userId, 5, cardId, isPrimaryCard);
          sources = ["NexBank Simulated", "Statement Import", "Manual External Account"];
          break;

        case QUERY_TYPES.WEBSITE_GUIDANCE:
          financialData = {
            status: "ready",
            guidanceType: "NEXBANK_WEBSITE"
          };
          sources = ["NexBank Website Navigation"];
          break;

        case QUERY_TYPES.FINANCIAL_HEALTH_SUMMARY:
          financialData = await calculateFinancialHealthSummary(userId, cardId, isPrimaryCard);
          sources = financialData.sources;
          break;

        default:
          financialData = {
            status: "ready",
            availableCommands: [
              "Where did I spend the most this month?",
              "Compare my expenses across two months",
              "How much income did I receive?",
              "What is my savings rate?",
              "Which category has increased the most?",
              "How much do my recurring payments cost?",
              "How much should I save every month to reach my goal?",
              "What is my current NexBank account balance?",
              "Show my latest transactions",
              "How do I add an external account?",
              "Give me a summary of my financial health"
            ]
          };
          sources = ["NexBank Simulated"];
          break;
      }
    } else {
      return res.status(503).json({
        success: false,
        error: {
          message: "NexAI financial calculations are unavailable while the ledger database is disconnected."
        }
      });
    }

    // 4. Generate Explanation via Provider Abstraction (Live LLM or Deterministic Engine)
    const aiResponse = await generateAiExplanation({
      user: req.user,
      userPrompt: cleanPrompt,
      queryType,
      financialData
    });

    // 5. Persist Conversation Messages in Database
    if (isDbConnected()) {
      const activeConvId = conversationId || `CONV-${Date.now().toString(36)}`;

      await NexAIMessage.create([
        {
          user: userId,
          conversationId: activeConvId,
          card: selectedCard?._id || null,
          role: "user",
          content: cleanPrompt,
          queryType
        },
        {
          user: userId,
          conversationId: activeConvId,
          card: selectedCard?._id || null,
          role: "assistant",
          content: aiResponse.explanation,
          queryType,
          financialData,
          sources,
          followUps: aiResponse.followUps,
          provider: aiResponse.provider,
          isLiveLLM: aiResponse.isLiveLLM
        }
      ]).catch((err) => console.warn("Failed to persist NexAI messages:", err.message));
    }

    return res.status(200).json({
      success: true,
      message: aiResponse.explanation,
      queryType,
      financialData,
      sources,
      followUps: aiResponse.followUps,
      provider: aiResponse.provider,
      providerLabel: aiResponse.providerLabel,
      isLiveLLM: aiResponse.isLiveLLM,
      disclaimer: ACADEMIC_DISCLAIMER,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/nexai/history
 * @desc    Retrieve conversation history for authenticated customer
 * @access  Private
 */
router.get("/history", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const requestedCardId = String(req.query.cardId || "").trim();
    let historyQuery = { user: userId };

    if (requestedCardId) {
      const selectedCard = await Card.findOne({ _id: requestedCardId, user: userId });
      if (!selectedCard) {
        return res.status(404).json({
          success: false,
          error: { message: "Selected card not found or access denied.", statusCode: 404 }
        });
      }
      historyQuery = selectedCard.isPrimary
        ? { user: userId, $or: [{ card: selectedCard._id }, { card: null }] }
        : { user: userId, card: selectedCard._id };
    }

    if (isDbConnected()) {
      const messages = await NexAIMessage.find(historyQuery)
        .sort({ createdAt: 1 })
        .limit(50);

      return res.status(200).json({
        success: true,
        count: messages.length,
        messages,
        data: messages,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      count: 0,
      messages: [],
      data: []
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/nexai/history
 * @desc    Clear conversation history for authenticated customer
 * @access  Private
 */
router.delete("/history", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const requestedCardId = String(req.query.cardId || "").trim();
    let deleteQuery = { user: userId };

    if (requestedCardId) {
      const selectedCard = await Card.findOne({ _id: requestedCardId, user: userId });
      if (!selectedCard) {
        return res.status(404).json({
          success: false,
          error: { message: "Selected card not found or access denied.", statusCode: 404 }
        });
      }
      deleteQuery = selectedCard.isPrimary
        ? { user: userId, $or: [{ card: selectedCard._id }, { card: null }] }
        : { user: userId, card: selectedCard._id };
    }

    if (isDbConnected()) {
      const del = await NexAIMessage.deleteMany(deleteQuery);
      return res.status(200).json({
        success: true,
        message: `Cleared ${del.deletedCount} message(s) from your NexAI conversation history.`,
        deletedCount: del.deletedCount
      });
    }

    res.status(200).json({
      success: true,
      message: "Conversation history cleared (demo mode)."
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/nexai/insights
 * @desc    Retrieve proactive financial intelligence cards for customer dashboard
 * @access  Private
 */
router.get("/insights", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const requestedCardId = String(req.query.cardId || "").trim();
    let selectedCard = null;
    let isPrimaryCard = false;
    if (requestedCardId) {
      selectedCard = await Card.findOne({ _id: requestedCardId, user: userId });
      if (!selectedCard) {
        return res.status(404).json({
          success: false,
          error: { message: "Selected card not found or access denied." }
        });
      }
      isPrimaryCard = Boolean(selectedCard.isPrimary);
    }

    if (isDbConnected()) {
      const health = await calculateFinancialHealthSummary(userId, requestedCardId, isPrimaryCard);
      return res.status(200).json({
        success: true,
        insights: health.insights,
        healthSnapshot: {
          netTrackedWealth: health.netTrackedWealth,
          savingsRate: health.savingsRate,
          monthlyExpenditure: health.monthlyExpenditure,
          monthlyIncome: health.monthlyIncome
        },
        disclaimer: ACADEMIC_DISCLAIMER
      });
    }

    res.status(503).json({
      success: false,
      error: {
        message: "NexAI insights are unavailable while the ledger database is disconnected."
      }
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/nexai/status
 * @desc    Check active AI engine and configured capabilities
 * @access  Private
 */
router.get("/status", requireAuth, (req, res) => {
  const providerInfo = getActiveAiProvider();
  res.status(200).json({
    success: true,
    status: "online",
    ...providerInfo,
    supportedQueries: Object.keys(QUERY_TYPES),
    disclaimer: ACADEMIC_DISCLAIMER
  });
});

export default router;
