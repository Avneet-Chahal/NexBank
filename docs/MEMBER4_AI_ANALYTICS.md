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

---

## 2. NexShield – AI-Powered Fraud and Anomaly Detection

### 2.1 Overview

NexShield is the fraud and anomaly detection component of NexBank. It analyzes a user's completed financial transactions and identifies unusual activity by comparing transactions with the user's historical behavior.

The system generates a risk score, assigns a risk level, and provides explanations for detected anomalies. It uses a Python-based machine learning service integrated with the Node.js backend.

### 2.2 Technology Stack

- Python for machine learning and data analysis.
- FastAPI for exposing the ML analysis service.
- Scikit-learn for the Isolation Forest algorithm.
- NumPy for numerical feature processing.
- MongoDB for transaction records and risk assessment storage.
- Node.js and Express for backend integration.
- React for presenting risk assessments and analytics.

### 2.3 Machine Learning Model – Isolation Forest

NexShield uses the Isolation Forest algorithm from Scikit-learn to identify anomalous financial transactions.

Isolation Forest is an unsupervised anomaly detection algorithm. It identifies observations that behave differently from the majority of the data without requiring manually labelled fraud examples.

The implementation trains separate models for different transaction classes, such as:

- Consumer expenses
- Consumer income
- Transfers
- Savings goal allocations

This allows transactions to be compared with similar financial activities rather than treating every transaction as identical.

The model uses 200 estimators, automatic contamination selection, and a fixed random state of 42.

### 2.4 Feature Engineering

Before applying the machine learning model, NexShield extracts numerical features from transaction history.

The major features include:

1. Transaction amount: The transaction amount is transformed using a logarithmic scale and compared against a robust historical baseline.
2. Transaction frequency: The number of comparable transactions within the previous 24 hours and 7 days is calculated.
3. Frequency deviation: The system measures how unusual the transaction frequency is compared with historical activity.
4. Transaction timing: Weekday and hour information is used to identify unusual transaction timings when sufficient timing history is available.

Robust statistical measures, including the median and median absolute deviation, are used to establish baselines.

### 2.5 Risk Scoring and Classification

The Isolation Forest model produces anomaly decision scores. These are calibrated into a relative anomaly severity score between 0 and 100.

The default risk thresholds are:

- Low Risk: Below 70
- Medium Risk: 70 to below 90
- High Risk: 90 and above

These thresholds can be configured through environment variables.

The risk score represents relative anomaly severity, not the probability that a transaction is fraudulent.

For medium- and high-risk transactions, NexShield generates explanations based on the strongest detected deviations, such as unusual amounts, transaction frequency, or transaction timing.

### 2.6 Minimum Transaction History

NexShield requires at least 10 eligible transactions overall before performing an analysis.

It also requires at least 5 comparable transactions within a transaction class. If a class does not have sufficient history, the transactions in that class remain unscored rather than receiving an unreliable risk score.

This helps avoid producing misleading assessments from insufficient historical data.

### 2.7 Backend and ML Service Integration

The integration follows this process:

1. The user requests transaction analysis through the NexShield interface.
2. The Node.js backend verifies authentication.
3. It retrieves eligible completed transactions belonging to the authenticated user.
4. The backend prepares a structured payload containing transaction details and the required history count.
5. The payload is sent to the Python FastAPI service through the `/v1/analyze` endpoint when the internal service is configured.
6. The Python service validates the request and verifies the internal service token.
7. The Isolation Forest model analyzes transaction history and generates risk assessments.
8. The Node.js backend validates the returned results and stores assessments in MongoDB.
9. The frontend retrieves assessments and summary statistics for presentation.

### 2.8 Fallback and Error Handling

NexShield includes a local statistical fallback. When the internal ML service token is not configured, the Node.js backend uses a simpler statistical method based on transaction amount deviations.

When the external Python service is configured but unavailable, times out, or returns an invalid response, the backend reports an appropriate service error instead of silently treating the analysis as successful.

The implementation also validates transaction ownership, model version, assessment scores, risk levels, and returned transaction identifiers.

### 2.9 Security and Data Protection

- Analysis endpoints require authenticated users.
- Transactions are retrieved using the authenticated user's database identifier.
- Only eligible completed transactions are considered.
- Reversed and inactive transactions are excluded.
- The internal ML service uses a dedicated service token.
- The service compares tokens securely using constant-time comparison.
- Returned assessments are checked against the expected transaction identifiers before storage.

### 2.10 Important Implementation Files

| File | Responsibility |
|---|---|
| `server/src/routes/nexShieldRoutes.js` | Analysis, assessment history, and summary API endpoints |
| `server/src/services/nexShieldService.js` | Transaction preparation, service communication, validation, and fallback |
| `nexshield-ml/app/analyzer.py` | Feature extraction, Isolation Forest training, scoring, and explanations |
| `nexshield-ml/app/main.py` | FastAPI application, request validation, and internal authentication |
| `src/pages/NexShield/NexShieldPage.jsx` | NexShield user interface |
| `server/tests/nexshield-service-test.mjs` | NexShield service testing |

### 2.11 Conclusion

NexShield combines transaction history analysis, feature engineering, unsupervised machine learning, and backend validation to identify unusual financial behavior. Its risk scoring and explanatory output help users understand potentially suspicious activity while accounting for individual transaction patterns.


---

## 3. AI Security and Financial Query Processing

### 3.1 AI Security Architecture

NexBank implements security mechanisms to protect financial information during AI-powered interactions.

The AI security utilities process user input, sanitize transaction narration, mask sensitive information, and minimize the financial context provided to the language model.

### 3.2 Input Sanitization

Before processing a user prompt, NexAI applies input sanitization through the AI security utility.

This helps prevent unsafe or malicious input from being passed directly into the AI processing pipeline. The chat route also checks the sanitized input and blocks requests identified as unsafe.

Security events can be recorded when the database is available.

### 3.3 Sensitive Data Masking

The `maskSensitiveData` utility identifies and masks sensitive information in text.

The implementation includes masking for:

- 16-digit card numbers while preserving the last four digits.
- Account numbers while preserving the last four digits.
- CVV and CVC security codes.
- Passwords, JWT values, tokens, and secrets.

This reduces the exposure of confidential information during AI processing.

### 3.4 Minimized Prompt Context

NexBank uses a context minimization mechanism through `buildMinimizedPromptContext`.

Instead of sending raw transaction ledger records or unnecessary personally identifiable information to the language model, the utility prepares a concise context containing:

- Customer's first name.
- Recognized financial query type.
- Authoritative financial calculations.

This allows the AI model to explain verified financial results without independently calculating or inventing financial figures.

### 3.5 Financial Query Engine

The Financial Query Engine is responsible for interpreting natural-language financial questions and retrieving accurate financial information from MongoDB.

It uses deterministic query classification and database-backed calculation functions.

The engine does not execute arbitrary LLM-generated code to calculate financial values.

### 3.6 Natural Language Intent Classification

The `classifyFinancialIntent` function analyzes the user's question and identifies the corresponding query category.

The implementation supports the following query types:

1. Top Spending Categories
2. Month-over-Month Comparison
3. Income Summary
4. Savings Rate
5. Category Increase
6. Recurring Commitments
7. Savings Goal Advice
8. Budget Utilization
9. Financial Health Summary
10. What-If Scenario
11. Account Balance Summary
12. Recent Transactions
13. Website Guidance
14. General Financial Help
15. Unknown Query

For example, a question such as "Where did I spend the most last month?" can be classified as a spending-category query with a corresponding date range.

### 3.7 Natural Language Date Interpretation

The `parseNaturalDateRange` function interprets date expressions provided by users.

It supports expressions such as:

- Last month or previous month.
- Specific months and years.
- Past 30 days.
- Past 90 days or 3 months.
- Previous year.
- Year to date.
- Annual and yearly periods.
- Explicit calendar years.

When no date range is specified, the current month is used as the default.

### 3.8 Database-Backed Financial Calculations

The financial query service provides dedicated calculation functions for different financial requirements.

**Category Spending:** Calculates total expenditure, category-wise spending, transaction counts, percentages, and the highest spending category.

**Monthly Cashflow:** Calculates total income, total expenses, net savings, and savings rate.

**Month-over-Month Comparison:** Compares current and previous periods, calculates expense and income changes, and identifies categories with increased spending.

**Recurring Commitments:** Calculates active recurring payments and normalizes daily, weekly, monthly, quarterly, and yearly payments into monthly commitments.

**Budget Utilization:** Compares actual category spending against budget limits and identifies healthy, warning, and exceeded budgets.

**Savings Goal Advice:** Calculates remaining savings requirements, monthly contributions, and progress toward financial goals.

**Financial Health Summary:** Combines cashflow, spending, recurring payments, accounts, savings goals, and budgets to generate a financial overview and proactive insights.

**Account Balance Summary:** Retrieves internal and external account balances and calculates the combined tracked balance.

**Recent Transactions:** Retrieves the latest active transactions with a maximum result limit of 10.

**What-If Scenario:** Simulates potential savings when a user reduces spending in a selected category by a specified percentage.

### 3.9 User and Card-Specific Financial Data

Financial calculations use the authenticated user's database identifier to retrieve the appropriate financial records.

The query service also supports optional card filtering. When a primary card is selected, transactions associated with that card and transactions without a card association can be included.

For a non-primary card, calculations are scoped to the selected card where supported.

This allows NexAI to answer questions using the relevant financial context rather than combining unrelated user or card data.

### 3.10 Financial Query Processing Workflow

The overall financial query workflow is:

1. The user submits a natural-language question through NexAI.
2. The backend validates and sanitizes the input.
3. The financial intent classifier identifies the query type.
4. The date interpreter extracts the relevant time period when required.
5. The appropriate calculation function retrieves data from MongoDB.
6. Financial transaction rules determine eligible income and expense records.
7. The calculation engine generates verified financial results.
8. Sensitive information is masked and unnecessary context is excluded.
9. The AI provider generates a natural-language explanation using the verified results.
10. The response is returned to the frontend with its query type and supporting financial data.

### 3.11 Important Implementation Files

| File | Responsibility |
|---|---|
| `server/src/utils/aiSecurity.js` | Input sanitization, sensitive-data masking, and prompt context minimization |
| `server/src/services/financialQueryService.js` | Intent classification and financial calculation functions |
| `server/src/services/financialInsightsCalculations.js` | Shared financial insight calculations |
| `server/src/services/aiProvider.js` | AI provider integration and explanation generation |
| `server/src/routes/nexAiRoutes.js` | NexAI chat API and request processing |

### 3.12 Conclusion

The AI security and financial query processing components make NexAI more reliable by separating financial calculations from natural-language explanation generation.

Database-backed calculations provide the authoritative financial figures, while security utilities minimize sensitive information shared with the AI provider. Together, these components support secure and context-aware financial assistance.

