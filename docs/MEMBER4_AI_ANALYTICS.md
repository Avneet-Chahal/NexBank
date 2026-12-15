# Member 4 – AI and Analytics Documentation

## 1. NexAI – AI-Powered Financial Assistant

### 1.1 Overview

NexAI is an intelligent financial assistant integrated into the NexBank platform. It allows authenticated users to ask natural-language questions about their financial activities and receive explanations based on their banking data.

The assistant supports questions about account balances, recent transactions, spending categories, monthly income, savings rates, recurring payments, budgets, savings goals, and overall financial health.

### 1.2 Architecture and Request Processing

The NexAI chat functionality is implemented through the Express route in `server/src/routes/nexAiRoutes.js`.

The request-processing workflow consists of the following stages:

1. Authentication: The `/chat` endpoint uses authentication middleware to identify the customer.
2. Input validation: The submitted message is checked for valid content.
3. Security validation: User input passes through `sanitizeUserInput()` to detect unsafe or prompt-injection patterns.
4. Intent classification: `classifyFinancialIntent()` identifies the type of financial question.
5. Financial data retrieval: The appropriate calculation function retrieves customer-specific information from MongoDB.
6. AI explanation: The provider abstraction generates a natural-language explanation using verified financial results.
7. Conversation persistence: User and assistant messages, financial data, sources, and provider information can be stored in the NexAI message collection.
8. Response delivery: The API returns the explanation, query type, financial data, sources, follow-up suggestions, and provider information.

### 1.3 Financial Query Engine

The financial query engine is implemented in `server/src/services/financialQueryService.js`.

It uses deterministic intent classification and database-backed calculations to answer financial questions. Supported query categories include:

- Top spending categories.
- Month-over-month financial comparison.
- Income and savings-rate summaries.
- Category-wise spending increases.
- Recurring commitments and subscriptions.
- Savings-goal recommendations.
- Budget utilization.
- Comprehensive financial health summaries.
- Account balance summaries.
- Recent transactions.
- What-if financial simulations.

The engine also interprets natural-language date ranges, including previous months, specific months, the past 30 or 90 days, and year-based periods.

For example, a user asking, "What if I reduce food spending by 20%?" can receive an estimated monthly and annual savings projection based on recorded category spending.

### 1.4 AI Provider Integration

The provider abstraction is implemented in `server/src/services/aiProvider.js`.

NexAI supports the following explanation providers:

- Google Gemini 1.5 Flash, configured using `GEMINI_API_KEY`.
- OpenAI GPT-4o-mini, configured using `OPENAI_API_KEY`.
- NexAI Deterministic Rule Engine, used when no live provider is configured or when a live provider fails.

The provider-selection function checks the configured environment variables. Gemini is selected first when its API key is available; otherwise, OpenAI is selected when its API key is configured. If neither is available, the deterministic rule engine is selected.

### 1.5 Rule-Based Fallback Mechanism

NexAI includes a deterministic rule-based engine to maintain basic assistant functionality without depending entirely on external AI services.

When a live provider request fails or times out, the system catches the error and invokes `generateDeterministicRuleExplanation()`.

The live provider requests use an eight-second timeout. The fallback generates predefined explanations based on the classified query type and verified financial data.

Provider information is returned transparently through fields such as `provider`, `providerLabel`, and `isLiveLLM`. This ensures that the application does not incorrectly report a live language model as active when the rule-based engine is responding.

### 1.6 Financial Accuracy and Data Security

NexAI follows a verified-data-first approach. Financial values are calculated by the backend rather than generated independently by the language model.

The provider abstraction uses a system instruction that restricts explanations to verified financial calculations. It also uses minimized prompt context and sensitive-data masking.

The chat route validates user input before processing and blocks detected prompt-injection patterns. Security events can be recorded for blocked requests.

### 1.7 Conversation History and Financial Insights

The NexAI API provides additional endpoints for:

- Retrieving authenticated users' conversation history.
- Clearing conversation history.
- Retrieving proactive financial insights.
- Checking the currently active AI provider and supported query capabilities.

The financial insights functionality combines cash flow, spending categories, recurring commitments, account balances, savings goals, and budgets to generate useful financial indicators and alerts.

### 1.8 Important Implementation Files

| File | Responsibility |
|---|---|
| `server/src/routes/nexAiRoutes.js` | NexAI API endpoints and request orchestration |
| `server/src/services/aiProvider.js` | AI provider selection, API calls, and fallback |
| `server/src/services/financialQueryService.js` | Intent classification and financial calculations |
| `server/src/utils/aiSecurity.js` | Input security and sensitive-data protection |
| `server/src/models/NexAIMessage.js` | Conversation message persistence |

---
