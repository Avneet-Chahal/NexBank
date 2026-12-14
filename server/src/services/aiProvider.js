import { maskSensitiveData, buildMinimizedPromptContext } from "../utils/aiSecurity.js";

/**
 * NexBank Phase 8 – AI Provider Abstraction
 *
 * Pluggable support for:
 * 1. Google Gemini (via GEMINI_API_KEY)
 * 2. OpenAI (via OPENAI_API_KEY)
 * 3. NexAI Deterministic Rule Engine (when no external LLM is configured or on timeout/fallback)
 *
 * Enforces:
 * - Strict context minimization.
 * - Prompt injection barriers.
 * - No hallucination of financial numbers: LLMs only explain verified MongoDB data.
 * - Transparent status labeling: Never pretends an LLM is running when using rule-based engine.
 */

const SYSTEM_INSTRUCTION = `
You are NexAI, an intelligent financial assistant for NexBank digital banking.
You are helping an authenticated customer understand their personal finances.

CRITICAL RULES:
1. ONLY reference and explain the verified numbers provided in the AUTHORITATIVE_FINANCIAL_CALCULATIONS section.
2. NEVER calculate or invent numbers on your own. Do not hallucinate transactions, percentages, or balances.
3. Be professional, supportive, concise, and mathematically accurate.
4. Use Indian Rupee formatting (₹) for monetary amounts.
5. Provide actionable insights and highlight areas of attention.
6. Clearly state that NexBank records are educational simulations and do not constitute certified tax, legal, or investment advice.
`.trim();

/**
 * Determine the active AI Provider based on server environment
 */
export function getActiveAiProvider() {
  const geminiKey = process.env.GEMINI_API_KEY;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (geminiKey && geminiKey.trim().length > 10) {
    return {
      provider: "gemini",
      providerLabel: "Google Gemini 1.5 Flash",
      modelName: "gemini-1.5-flash",
      isLiveLLM: true
    };
  }

  if (openaiKey && openaiKey.trim().length > 10) {
    return {
      provider: "openai",
      providerLabel: "OpenAI GPT-4o-mini",
      modelName: "gpt-4o-mini",
      isLiveLLM: true
    };
  }

  return {
    provider: "rule-based",
    providerLabel: "NexAI Deterministic Rule Engine",
    modelName: "nexai-rule-engine-v1",
    isLiveLLM: false
  };
}

/**
 * Central interface to generate financial explanations and insights
 */
export async function generateAiExplanation({
  user,
  userPrompt,
  queryType,
  financialData,
  conversationHistory = []
}) {
  const providerInfo = getActiveAiProvider();

  // Website navigation guidance is deterministic and must not depend on an external LLM.
  if (queryType === "WEBSITE_GUIDANCE") {
    return generateDeterministicRuleExplanation({
      user,
      userPrompt,
      queryType,
      financialData
    });
  }

  // If live LLM is configured, attempt call with graceful fallback
  if (providerInfo.isLiveLLM) {
    try {
      if (providerInfo.provider === "gemini") {
        return await callGeminiProvider({ user, userPrompt, queryType, financialData, providerInfo });
      } else if (providerInfo.provider === "openai") {
        return await callOpenAiProvider({ user, userPrompt, queryType, financialData, providerInfo });
      }
    } catch (llmError) {
      console.warn(`[NexAI] ${providerInfo.providerLabel} failed or timed out: ${llmError.message}. Falling back to Rule-Based Engine.`);
      // Graceful fallback to deterministic rule engine
    }
  }

  // Fallback / Default: Deterministic Rule Engine
  return generateDeterministicRuleExplanation({
    user,
    userPrompt,
    queryType,
    financialData
  });
}

/**
 * Google Gemini Provider Call
 */
async function callGeminiProvider({ user, userPrompt, queryType, financialData, providerInfo }) {
  const apiKey = process.env.GEMINI_API_KEY;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${providerInfo.modelName}:generateContent?key=${apiKey}`;

  const promptContext = buildMinimizedPromptContext({ user, verifiedData: financialData, queryType });
  const fullPrompt = `${SYSTEM_INSTRUCTION}\n\n${promptContext}\n\nUSER QUESTION: "${userPrompt}"\n\nExplain the verified calculations and answer the question:`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000); // 8s timeout

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: controller.signal,
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: fullPrompt }] }],
      generationConfig: {
        temperature: 0.2, // Low temperature for factual precision
        maxOutputTokens: 600
      }
    })
  });
  clearTimeout(timeoutId);

  if (!response.ok) {
    throw new Error(`Gemini API HTTP Error ${response.status}`);
  }

  const json = await response.json();
  const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const cleanExplanation = maskSensitiveData(rawText.trim());

  return {
    explanation: cleanExplanation,
    followUps: generateFollowUpSuggestions(queryType, financialData),
    provider: providerInfo.provider,
    providerLabel: providerInfo.providerLabel,
    isLiveLLM: true
  };
}

/**
 * OpenAI Provider Call
 */
async function callOpenAiProvider({ user, userPrompt, queryType, financialData, providerInfo }) {
  const apiKey = process.env.OPENAI_API_KEY;
  const url = "https://api.openai.com/v1/chat/completions";

  const promptContext = buildMinimizedPromptContext({ user, verifiedData: financialData, queryType });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`
    },
    signal: controller.signal,
    body: JSON.stringify({
      model: providerInfo.modelName,
      temperature: 0.2,
      max_tokens: 600,
      messages: [
        { role: "system", content: SYSTEM_INSTRUCTION },
        { role: "user", content: `${promptContext}\n\nUSER QUESTION: "${userPrompt}"` }
      ]
    })
  });
  clearTimeout(timeoutId);

  if (!response.ok) {
    throw new Error(`OpenAI API HTTP Error ${response.status}`);
  }

  const json = await response.json();
  const rawText = json.choices?.[0]?.message?.content || "";
  const cleanExplanation = maskSensitiveData(rawText.trim());

  return {
    explanation: cleanExplanation,
    followUps: generateFollowUpSuggestions(queryType, financialData),
    provider: providerInfo.provider,
    providerLabel: providerInfo.providerLabel,
    isLiveLLM: true
  };
}

/**
 * Deterministic Rule-Based Assistant
 * Computes exact, richly formatted explanations when no live external LLM is configured.
 */
export function generateDeterministicRuleExplanation({ user, userPrompt, queryType, financialData }) {
  const name = user?.name ? user.name.split(" ")[0] : "Customer";
  let explanation = "";

  switch (queryType) {
    case "ACCOUNT_BALANCE_SUMMARY": {
      const {
        accountCount,
        internalBalance,
        externalBalance,
        totalBalance,
        primaryAccount,
        accounts
      } = financialData;

      explanation = `### 🏦 NexBank Account Balance Summary\n\n` +
        `You currently have **${accountCount} active account record(s)** tracked in NexBank.\n\n` +
        `- **Total Available Balance:** **₹${formatInr(totalBalance)}**\n` +
        `- **NexBank Accounts:** ₹${formatInr(internalBalance)}\n` +
        `- **External / Manual Accounts:** ₹${formatInr(externalBalance)}\n\n` +
        (primaryAccount
          ? `**Primary Account:** ${primaryAccount.name} (${primaryAccount.accountType}) — ₹${formatInr(primaryAccount.balance)}\n\n`
          : "") +
        `**Tracked Accounts:**\n` +
        accounts
          .map((account) => `- **${account.name}** (${account.isExternal ? "External" : "NexBank"}): ₹${formatInr(account.balance)}${account.isPrimary ? " — Primary" : ""}`)
          .join("\n");
      break;
    }

    case "RECENT_TRANSACTIONS": {
      const { count, transactions } = financialData;
      if (count === 0) {
        explanation = `You have **no recent active transactions** recorded in NexBank yet. Transactions will appear here after you make a transfer, pay a bill, or import a statement.`;
      } else {
        explanation = `### 🧾 Your Latest NexBank Transactions\n\n` +
          `Here are your **${count} most recent active transaction(s)**:\n\n` +
          transactions
            .map((transaction) => {
              const direction = ["income", "credit"].includes(String(transaction.type).toLowerCase()) ? "+" : "-";
              const date = transaction.date ? new Date(transaction.date).toLocaleDateString("en-IN") : "Date unavailable";
              return `- **${date}** — ${transaction.title}: ${direction}₹${formatInr(transaction.amount)} (${transaction.category})`;
            })
            .join("\n") +
          `\n\nYou can inspect full details and filters in the Transactions page.`;
      }
      break;
    }

    case "WEBSITE_GUIDANCE": {
      const prompt = String(userPrompt || "").toLowerCase();
      let guidance = "";

      if (/external account|external bank|track account|connect account/.test(prompt)) {
        guidance = `### 🏦 Add an External Account\n\n` +
          `Open **Nex Finance** from the customer navigation, then select **Add External Account**. Enter the bank/institution name, account nickname, account type, masked account number, and current balance.\n\n` +
          `External accounts are manual records for tracking and are clearly marked as **Unverified**. NexBank does not connect to or move money through external banks.`;
      } else if (/import statement|statement import|csv/.test(prompt)) {
        guidance = `### 📥 Import a Bank Statement\n\n` +
          `Open **Statement Imports** from the customer navigation. Upload a supported statement file, map the columns, review the parsed rows, and confirm the import.\n\n` +
          `Imported lines are shown in Nex Finance and can be used by NexAI for spending, income, and financial-health calculations.`;
      } else if (/budget|spending limit/.test(prompt)) {
        guidance = `### 📑 Create a Category Budget\n\n` +
          `Open **Budgets** from the customer navigation, choose **Create Budget**, select a category, enter a monthly limit, and save it.\n\n` +
          `NexBank will compare your tracked spending against that limit and show utilization warnings.`;
      } else if (/saving goal|savings goal|goal/.test(prompt)) {
        guidance = `### 🎯 Create a Savings Goal\n\n` +
          `Open **Savings Goals**, select **Create Goal**, and enter your target name, amount, and deadline. NexAI can then calculate the monthly contribution needed to reach it.`;
      } else if (/recurring|subscription|bill/.test(prompt)) {
        guidance = `### 🔄 Track a Recurring Payment\n\n` +
          `Open **Recurring Payments**, select **Add Subscription**, and enter the merchant, amount, billing frequency, next due date, payment account, and reminder schedule.\n\n` +
          `This creates reminders and a NexBank expense record; it does not charge an external card.`;
      } else {
        guidance = `### 🧭 NexBank Website Guide\n\n` +
          `Use **Nex Finance** for balances and a unified ledger, **Transactions** for activity, **Budgets** for category limits, **Savings Goals** for targets, **Recurring Payments** for subscriptions, and **Statement Imports** for external statement files.\n\n` +
          `Ask NexAI for a balance, latest transactions, spending summary, savings rate, recurring cost, budget status, or a financial-health overview.`;
      }

      explanation = guidance;
      break;
    }

    case "TOP_SPENDING_CATEGORIES": {
      const { period, totalExpenditure, topCategories, primarySpendingCategory } = financialData;
      if (!topCategories || topCategories.length === 0) {
        explanation = `Hello ${name}, you have no recorded expenditures for ${period}. Your accounts and ledger show ₹0 in outflows.`;
      } else {
        const topCat = topCategories[0];
        explanation = `### 📊 Top Spending for ${period}\n\n` +
          `Your total expenditure was **₹${formatInr(totalExpenditure)}**. Your highest single spending category was **${primarySpendingCategory}** at **₹${formatInr(topCat.amount)}** (${topCat.percentage}% of all expenses).\n\n` +
          `**Top Category Breakdown:**\n` +
          topCategories
            .map((c, i) => `${i + 1}. **${c.category}**: ₹${formatInr(c.amount)} (${c.percentage}%) — ${c.transactionCount} transaction(s)`)
            .join("\n") +
          `\n\n💡 *Actionable Insight:* Discretionary spending in **${primarySpendingCategory}** forms a significant portion of your outflows. Reviewing this category could free up capital for your savings targets.`;
      }
      break;
    }

    case "MONTH_OVER_MONTH_COMPARISON": {
      const { currentPeriod, priorPeriod, currentExpenses, priorExpenses, expenseDelta, expensePercentChange, isSpendingHigher, highestIncreaseCategory } = financialData;
      const direction = isSpendingHigher ? "increased" : "decreased";
      const trendSign = isSpendingHigher ? "+" : "-";

      explanation = `### ⚖️ Month-over-Month Spending Comparison\n\n` +
        `Comparing **${currentPeriod}** against **${priorPeriod}**:\n\n` +
        `- **${currentPeriod} Expenses:** ₹${formatInr(currentExpenses)}\n` +
        `- **${priorPeriod} Expenses:** ₹${formatInr(priorExpenses)}\n` +
        `- **Net Change:** ${trendSign}₹${formatInr(Math.abs(expenseDelta))} (${expensePercentChange}%)\n\n` +
        `Your overall spending has **${direction}** by **${Math.abs(expensePercentChange)}%** compared to last month.\n\n` +
        (highestIncreaseCategory && highestIncreaseCategory.absoluteChange > 0
          ? `📈 **Highest Category Surge:** **${highestIncreaseCategory.category}** saw the biggest increase (+₹${formatInr(highestIncreaseCategory.absoluteChange)}, +${highestIncreaseCategory.percentChange}%).`
          : `🎉 No single expense category experienced an unusual surge this month.`);
      break;
    }

    case "CATEGORY_INCREASE": {
      const { currentPeriod, priorPeriod, highestIncreaseCategory, categoryChanges } = financialData;
      if (highestIncreaseCategory && highestIncreaseCategory.absoluteChange > 0) {
        explanation = `### 📈 Category Expenditure Surge\n\n` +
          `Between **${priorPeriod}** and **${currentPeriod}**, the category that increased the most is **${highestIncreaseCategory.category}**.\n\n` +
          `- **Prior Month:** ₹${formatInr(highestIncreaseCategory.priorAmount)}\n` +
          `- **Current Month:** ₹${formatInr(highestIncreaseCategory.currentAmount)}\n` +
          `- **Increase:** +₹${formatInr(highestIncreaseCategory.absoluteChange)} (+${highestIncreaseCategory.percentChange}%)\n\n` +
          `💡 *Recommendation:* Consider setting a category ceiling in your Budgets section to automatically alert you when ${highestIncreaseCategory.category} reaches 80% capacity.`;
      } else {
        explanation = `### 📉 Category Expense Trend\n\n` +
          `None of your spending categories increased between **${priorPeriod}** and **${currentPeriod}**. Your overall expenditure remained steady or trended downward.`;
      }
      break;
    }

    case "INCOME_SUMMARY": {
      const { period, totalIncome, totalExpenses, netSavings } = financialData;
      explanation = `### 💰 Inflows & Earnings Summary (${period})\n\n` +
        `- **Total Income Received:** ₹${formatInr(totalIncome)}\n` +
        `- **Total Expenses Incurred:** ₹${formatInr(totalExpenses)}\n` +
        `- **Net Retained Cashflow:** ₹${formatInr(netSavings)}\n\n` +
        (netSavings >= 0
          ? `🎉 You achieved a positive net cash position of **+₹${formatInr(netSavings)}** for ${period}.`
          : `⚠️ Outflows exceeded inflows by **-₹${formatInr(Math.abs(netSavings))}** for this period.`);
      break;
    }

    case "SAVINGS_RATE": {
      const { period, totalIncome, totalExpenses, savingsRate, netSavings } = financialData;
      let assessment = "Needs Attention";
      let tip = "Aim to save at least 20% of your earnings according to standard financial planning principles.";
      if (savingsRate >= 30) {
        assessment = "Outstanding";
        tip = "Your savings rate is in the top tier! Consider moving excess liquid capital to higher-yield fixed deposits or investments.";
      } else if (savingsRate >= 20) {
        assessment = "Healthy";
        tip = "You are consistently hitting the recommended 20% savings threshold.";
      }

      explanation = `### 🎯 Savings Rate Analysis (${period})\n\n` +
        `Your personal savings rate is **${savingsRate}%**.\n\n` +
        `- **Gross Inflows:** ₹${formatInr(totalIncome)}\n` +
        `- **Total Outflows:** ₹${formatInr(totalExpenses)}\n` +
        `- **Retained Balance:** ₹${formatInr(netSavings)}\n` +
        `- **Performance Tier:** **${assessment}**\n\n` +
        `💡 *Guidance:* ${tip}`;
      break;
    }

    case "RECURRING_COMMITMENTS": {
      const { activeSubscriptionsCount, totalMonthlyCommitment, annualizedCommitment, items } = financialData;
      if (activeSubscriptionsCount === 0) {
        explanation = `You currently have **0 active recurring subscriptions** recorded. You can add recurring bills and subscriptions in the Subscriptions tab.`;
      } else {
        explanation = `### 🔄 Active Recurring Commitments\n\n` +
          `You have **${activeSubscriptionsCount} active recurring commitments** totaling **₹${formatInr(totalMonthlyCommitment)}/month** (~₹${formatInr(annualizedCommitment)} annually).\n\n` +
          `**Commitments Breakdown:**\n` +
          items.map((it) => `- **${it.name}**: ₹${formatInr(it.amount)} (${it.frequency}) — Monthly impact: ₹${formatInr(it.monthlyNormalizedCost)}`).join("\n") +
          `\n\n💡 *Tip:* Auditing unused subscriptions every quarter can help you reclaim monthly savings.`;
      }
      break;
    }

    case "SAVINGS_GOAL_ADVICE": {
      const { activeGoalsCount, recommendations } = financialData;
      if (activeGoalsCount === 0) {
        explanation = `You have no active savings goals configured. Navigate to **Savings Goals** to define a target (e.g. Emergency Fund, Vacation, Down Payment).`;
      } else {
        explanation = `### 🎯 Savings Goal Roadmap\n\n` +
          recommendations
            .map((g) => {
              const statusPill = g.isBehindSchedule ? "⚠️ Behind Schedule" : "✓ On Track";
              return `**${g.name}** (${statusPill})\n` +
                `- Target: ₹${formatInr(g.targetAmount)} | Saved: ₹${formatInr(g.savedAmount)} (${g.currentProgressPercent}%)\n` +
                `- Remaining: ₹${formatInr(g.remainingToSave)} over **${g.monthsRemaining} month(s)** (${g.daysRemaining} days)\n` +
                `- **Required Monthly Contribution: ₹${formatInr(g.requiredMonthlyContribution)}/month**\n`;
            })
            .join("\n") +
          `\n*Estimates are calculated to meet your deadline based on your current progress.*`;
      }
      break;
    }

    case "BUDGET_UTILIZATION": {
      const { month, totalBudgeted, totalSpentAcrossBudgets, overallBudgetUtilization, budgetsCount, overBudgetCount, budgets } = financialData;
      if (budgetsCount === 0) {
        explanation = `You have not set any category budgets for **${month}**. Create budgets in the Budgets section to activate automatic threshold alerts.`;
      } else {
        explanation = `### 📑 Budget Health Overview (${month})\n\n` +
          `- **Total Budgeted:** ₹${formatInr(totalBudgeted)}\n` +
          `- **Total Spent:** ₹${formatInr(totalSpentAcrossBudgets)} (${overallBudgetUtilization}%)\n` +
          `- **Status:** ${overBudgetCount > 0 ? `⚠️ ${overBudgetCount} budget(s) exceeded` : "✓ All budgets within safe limits"}\n\n` +
          `**Category Utilization:**\n` +
          budgets
            .map((b) => `- **${b.category}**: ₹${formatInr(b.actualSpent)} / ₹${formatInr(b.budgetedAmount)} (${b.utilizationRate}%) — [${b.status}]`)
            .join("\n");
      }
      break;
    }

    case "WHAT_IF_SCENARIO": {
      const {
        scenarioCategory,
        currentMonthlySpending,
        reductionPercent,
        projectedMonthlySavings,
        newProjectedMonthlySpending,
        annualProjectedSavings,
        hasRecordedSpending,
        period
      } = financialData;
      if (hasRecordedSpending === false) {
        explanation = `### 🔮 What-If Budget Simulation\n\n` +
          `There is no recorded consumer spending in **${scenarioCategory}** for **${period}**, so there is no actual spending amount to reduce. No savings estimate can be calculated.`;
      } else {
        explanation = `### 🔮 What-If Budget Simulation\n\n` +
          `**Scenario:** What if you reduce **${scenarioCategory}** spending by **${reductionPercent}%**?\n\n` +
          `- **Current Monthly Spending:** ₹${formatInr(currentMonthlySpending)}\n` +
          `- **Projected Monthly Savings:** **+₹${formatInr(projectedMonthlySavings)}**\n` +
          `- **New Monthly Spending Target:** ₹${formatInr(newProjectedMonthlySpending)}\n` +
          `- **Annual Cumulative Savings:** **₹${formatInr(annualProjectedSavings)}**\n\n` +
          `💡 *Impact:* Redirecting this amount into your primary savings goal would accelerate your completion timeline significantly.`;
      }
      break;
    }

    case "FINANCIAL_HEALTH_SUMMARY": {
      const { netTrackedWealth, internalWealth, externalWealth, monthlyIncome, monthlyExpenditure, netCashflow, savingsRate, recurringMonthlyCost, insights } = financialData;
      explanation = `### 🛡️ NexBank Comprehensive Financial Health Snapshot\n\n` +
        `- **Total Tracked Net Worth:** **₹${formatInr(netTrackedWealth)}** (Internal: ₹${formatInr(internalWealth)} | External: ₹${formatInr(externalWealth)})\n` +
        `- **Monthly Inflows:** ₹${formatInr(monthlyIncome)}\n` +
        `- **Monthly Outflows:** ₹${formatInr(monthlyExpenditure)}\n` +
        `- **Net Retained Cashflow:** ₹${formatInr(netCashflow)}\n` +
        `- **Savings Rate:** **${savingsRate}%**\n` +
        `- **Recurring Commitments:** ₹${formatInr(recurringMonthlyCost)}/month\n\n` +
        `**Key Observations:**\n` +
        insights.map((ins) => `- **${ins.title}**: ${ins.message}`).join("\n");
      break;
    }

    default: {
      explanation = `Hello ${name}! I am **NexAI**, your personal financial intelligence assistant at NexBank.\n\n` +
        `I analyze your authoritative banking transactions, statement imports, external accounts, budgets, and savings goals to give you verified answers.\n\n` +
        `**Here are some questions you can ask me:**\n` +
        `- *"Where did I spend the most this month?"*\n` +
        `- *"Compare my expenses across two months"*\n` +
        `- *"How much income did I receive?"*\n` +
        `- *"What is my current savings rate?"*\n` +
        `- *"Which category has increased the most?"*\n` +
        `- *"How much do my recurring subscriptions cost?"*\n` +
        `- *"How much should I save every month to reach my goal?"*\n` +
        `- *"What if I cut food spending by 20%?"*\n` +
        `- *"Give me a summary of my financial health"*`;
      break;
    }
  }

  return {
    explanation,
    followUps: generateFollowUpSuggestions(queryType, financialData),
    provider: "rule-based",
    providerLabel: "NexAI Deterministic Rule Engine",
    isLiveLLM: false
  };
}

/**
 * Intelligent follow-up suggestions generator
 */
export function generateFollowUpSuggestions(queryType, financialData = {}) {
  switch (queryType) {
    case "ACCOUNT_BALANCE_SUMMARY":
      return [
        "Show my latest transactions",
        "Give me a summary of my financial health",
        "How do I add an external account?"
      ];
    case "RECENT_TRANSACTIONS":
      return [
        "Where did I spend the most this month?",
        "How much income did I receive?",
        "Give me a summary of my financial health"
      ];
    case "WEBSITE_GUIDANCE":
      return [
        "How do I import a statement?",
        "How do I create a budget?",
        "What is my current NexBank account balance?"
      ];
    case "TOP_SPENDING_CATEGORIES":
      return [
        "Compare my expenses with last month",
        "What if I cut food spending by 20%?",
        "How are my category budgets doing?"
      ];
    case "MONTH_OVER_MONTH_COMPARISON":
      return [
        "Which category has increased the most?",
        "What is my current savings rate?",
        "Show my top five spending categories"
      ];
    case "INCOME_SUMMARY":
      return [
        "What is my savings rate this month?",
        "How much do my recurring subscriptions cost?",
        "Give me a summary of my financial health"
      ];
    case "SAVINGS_RATE":
      return [
        "How much should I save every month to reach my goal?",
        "Where did I spend the most this month?",
        "Give me a summary of my financial health"
      ];
    case "CATEGORY_INCREASE":
      return [
        "What if I reduce this category by 15%?",
        "Where did I spend the most this month?",
        "How are my budgets doing?"
      ];
    case "RECURRING_COMMITMENTS":
      return [
        "How much income did I receive?",
        "What is my savings rate?",
        "Give me a summary of my financial health"
      ];
    case "SAVINGS_GOAL_ADVICE":
      return [
        "What is my current savings rate?",
        "What if I cut dining expenses by 25%?",
        "Give me a summary of my financial health"
      ];
    case "BUDGET_UTILIZATION":
      return [
        "Where did I spend the most this month?",
        "Compare my expenses across two months",
        "How much should I save for my goals?"
      ];
    default:
      return [
        "Where did I spend the most this month?",
        "What is my savings rate?",
        "Give me a summary of my financial health"
      ];
  }
}

function formatInr(num = 0) {
  const n = Number(num) || 0;
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default {
  getActiveAiProvider,
  generateAiExplanation,
  generateDeterministicRuleExplanation,
  generateFollowUpSuggestions
};
