import { Router } from "express";
import { requireAuth } from "../middleware/authMiddleware.js";
import { isDbConnected } from "../config/db.js";
import NexAIMessage from "../models/NexAIMessage.js";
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
  calculateWhatIfScenario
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
    const { message, conversationId } = req.body;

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
          financialData = await calculateCategorySpending(userId, intent.dateRange, intent.limit || 5);
          sources = ["NexBank Simulated", "Statement Import", "Manual External Account"];
          break;

        case QUERY_TYPES.MONTH_OVER_MONTH_COMPARISON:
        case QUERY_TYPES.CATEGORY_INCREASE:
          financialData = await calculateMonthOverMonth(userId, intent.currentMonth, intent.priorMonth);
          sources = ["NexBank Simulated", "Statement Import", "Manual External Account"];
          break;

        case QUERY_TYPES.INCOME_SUMMARY:
          financialData = await calculateMonthlyCashflow(userId, intent.dateRange);
          sources = ["NexBank Simulated", "Statement Import", "Manual External Account"];
          break;

        case QUERY_TYPES.SAVINGS_RATE:
          financialData = await calculateMonthlyCashflow(userId, intent.dateRange);
          sources = ["NexBank Simulated", "Statement Import", "Manual External Account"];
          break;

        case QUERY_TYPES.RECURRING_COMMITMENTS:
          financialData = await calculateRecurringCommitments(userId);
          sources = ["Recurring Subscriptions"];
          break;

        case QUERY_TYPES.SAVINGS_GOAL_ADVICE:
          financialData = await calculateSavingsGoalAdvice(userId, intent.goalName);
          sources = ["Budgets & Goals"];
          break;

        case QUERY_TYPES.BUDGET_UTILIZATION:
          financialData = await calculateBudgetUtilization(userId, intent.month);
          sources = ["Budgets & Goals", "NexBank Simulated", "Statement Import"];
          break;

        case QUERY_TYPES.WHAT_IF_SCENARIO:
          financialData = await calculateWhatIfScenario(userId, intent.category, intent.reductionPercent);
          sources = ["NexBank Simulated", "Statement Import"];
          break;

        case QUERY_TYPES.FINANCIAL_HEALTH_SUMMARY:
          financialData = await calculateFinancialHealthSummary(userId);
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
              "Give me a summary of my financial health"
            ]
          };
          sources = ["NexBank Simulated"];
          break;
      }
    } else {
      // Offline fallback dummy verified data
      financialData = {
        period: "Current Month",
        totalExpenditure: 9718,
        totalIncome: 67000,
        netSavings: 57282,
        savingsRate: 85.5,
        topCategories: [{ category: "Shopping", amount: 4500, percentage: 46.3, transactionCount: 3 }]
      };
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
          role: "user",
          content: cleanPrompt,
          queryType
        },
        {
          user: userId,
          conversationId: activeConvId,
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

    if (isDbConnected()) {
      const messages = await NexAIMessage.find({ user: userId })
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

    if (isDbConnected()) {
      const del = await NexAIMessage.deleteMany({ user: userId });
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

    if (isDbConnected()) {
      const health = await calculateFinancialHealthSummary(userId);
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

    res.status(200).json({
      success: true,
      insights: [
        {
          type: "positive",
          title: "Strong Savings Velocity",
          message: "Your savings rate is in the top tier."
        }
      ],
      disclaimer: ACADEMIC_DISCLAIMER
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
