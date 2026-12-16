# NexBank – AI-Powered Digital Banking Platform

NexBank is a full-stack digital banking application designed to provide users with a secure, interactive, and intelligent banking experience. It combines essential banking operations with financial management tools, account security, administrative capabilities, and an AI-powered fraud detection system.

The platform enables users to manage their accounts, monitor transactions, transfer money, track budgets, create savings goals, and receive financial insights through a modern web interface.

A dedicated machine learning service, **NexShield AI**, analyzes transaction patterns to identify potentially suspicious financial activity and provide risk assessments.

---

## Key Features

### 1. User Authentication & Security
- User registration and login.
- Secure password handling.
- JWT-based authentication and authorization.
- Email OTP-based two-factor authentication.
- Role-based access control.
- Protected application routes.

### 2. Banking Dashboard
- Personalized financial dashboard.
- Account balance and financial overview.
- Recent transaction activity.
- Income and expense summaries.
- Financial statistics and visual insights.

### 3. Account & Transaction Management
- View account information and balances.
- Track income and expenses.
- Perform supported money transfer operations.
- View transaction history.
- Filter and search transactions.
- Download and manage account statements.

### 4. Financial Management Tools
- Budget creation and monitoring.
- Expense tracking and categorization.
- Savings goal creation and progress tracking.
- Financial insights and spending analysis.
- Daily money management tools.

### 5. NexShield AI – Intelligent Fraud Detection

NexShield AI is the machine learning component of NexBank. It analyzes transaction patterns and identifies potentially anomalous transactions.

**Key capabilities:**
- Machine learning-based anomaly detection.
- Isolation Forest algorithm.
- Transaction risk assessment.
- Risk classification into Low, Medium, and High categories.
- Analysis of eligible transaction patterns.
- Separate handling of transactions with insufficient data.

NexShield AI is designed as a decision-support system. It flags suspicious activity for review rather than automatically blocking transactions.

### 6. Notifications & Support
- In-app notifications.
- User support functionality.
- Support ticket management.
- Email-based security notifications.

### 7. Admin Console
- Dedicated administrative interface.
- User and account management.
- Administrative monitoring.
- Support ticket management.
- Access to administrative operations through protected routes.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, JavaScript, HTML, CSS |
| Frontend Tooling | Vite |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas |
| Authentication | JWT, OTP-based verification |
| Machine Learning | Python, Scikit-learn |
| Fraud Detection | Isolation Forest |
| AI Service | FastAPI |
| Testing | Jest |
| Email Services | Brevo |
| Version Control | Git, GitHub |

---

## System Architecture

NexBank follows a modular architecture in which the frontend, backend, database, and machine learning service work together.

```text
                 USER
                   |
                   v
          REACT FRONTEND
             (Vite)
                   |
                   v
          NODE.JS + EXPRESS
             BACKEND
                   |
          +--------+---------+
          |        |         |
          v        v         v
       AUTH     BANKING    ADMIN &
       & OTP    SERVICES   SUPPORT
          |        |         |
          +--------+---------+
                   |
                   v
             MONGODB ATLAS
                   |
                   |
          Transaction Analysis
                   |
                   v
             NEXSHIELD AI
             FASTAPI SERVICE
                   |
                   v
           ISOLATION FOREST
                   |
                   v
          TRANSACTION RISK
              ASSESSMENT
                   |
                   v
             BACKEND/API
                   |
                   v
             REACT UI
```

---

## NexShield AI – Fraud Detection Workflow

1. The user performs banking activities and transactions are recorded.
2. Eligible transaction data is provided to the NexShield AI service.
3. The Python service processes transaction features.
4. The Isolation Forest model identifies anomalous patterns.
5. The system assigns risk categories based on the configured thresholds.
6. The results are made available to the banking application for monitoring and review.

**Important:** NexShield AI provides risk indicators and does not independently authorize or block financial transactions.

---

## Project Modules

| Module | Responsibility |
|---|---|
| Authentication | Registration, login, OTP and access security |
| Dashboard | Financial overview and activity |
| Account Management | Account information and balance |
| Transactions | Transaction history and operations |
| Money Transfers | Supported fund transfer operations |
| Budget Management | Budget tracking and monitoring |
| Savings Goals | Goal creation and progress tracking |
| Statements | Financial statement management |
| NexShield AI | ML-based anomaly detection |
| Notifications | User alerts and updates |
| Support | Customer support functionality |
| Admin Console | Administrative operations |

---

## Installation & Setup

### Prerequisites

Install the following before running the project:

- Node.js and npm
- Python 3
- MongoDB Atlas account or compatible MongoDB instance
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/Avneet-Chahal/NexBank.git
cd NexBank
```

### 2. Backend Setup

```bash
cd server
npm install
```

Configure the backend environment variables in the server's `.env` file according to the application's configuration.

These may include database connection details, JWT configuration, email service credentials, and other required API settings.

For Brevo email delivery, set `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY`, and `BREVO_SENDER_EMAIL` in `server/.env`. The sender address must be verified in the Brevo account that owns the API key. Keep real credentials only in `server/.env` or your hosting provider's secret environment settings; never commit them or paste them into issues or chat. The repository ignores `.env` files.

For the Render deployment, add or update `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` under the service's **Environment** settings. Render reads these values at runtime; changing a local `.env` file does not update the deployed service. Save the Render environment changes and deploy the service to apply them. Use Brevo's transactional email logs to check the delivery status of OTP messages.

Start the backend:

```bash
npm start
```

The backend is configured to run on:

`http://localhost:5000`

### 3. Frontend Setup

Open another terminal:

```bash
cd client
npm install
npm run dev
```

The frontend is available at:

`http://localhost:5173`

### 4. NexShield AI Setup

Navigate to the NexShield ML service directory:

```bash
cd nexshield-ml
```

Install its Python dependencies:

```bash
pip install -r requirements.txt
```

Start the FastAPI service:

```bash
uvicorn app.main:app --reload
```

Use the configured service URL in the backend application.

---

## Testing

NexBank uses Jest for automated testing of selected backend modules.

Run the Jest test suite:

```bash
npm run test:jest
```

Run an individual test file:

```bash
npm run test:jest -- tests/jest/authentication.jest.test.js
```

The project includes tests for areas such as:

- Authentication helper functions.
- User lookup and password verification.
- User data sanitization.
- Savings goal calculations.

Tests should be run according to their scope. Database-connected integration tests may require a separately configured test database.

---

## Security Considerations

- Passwords are handled using secure password verification mechanisms.
- JWT authentication protects authorized application operations.
- OTP verification provides an additional authentication layer.
- Role-based access control separates user and administrator permissions.
- Sensitive configuration and API credentials must be stored in environment variables.
- Use a separate, restricted Brevo API key for this application and rotate it if it was shared or exposed. Never store the key in source code, `render.yaml`, or committed environment files.
- Database access should be restricted to authorized application services.


---

## Project Documentation

The `Documentation/` directory contains the project presentation and supporting documentation.

```text
Documentation/
    NexBank.pptx
```

---

## Future Scope

- Advanced fraud detection using additional machine learning models.
- Real-time transaction anomaly monitoring.
- Personalized AI-driven financial recommendations.
- Improved financial forecasting and spending predictions.
- Enhanced reporting and analytics.
- Additional banking integrations.
- More comprehensive automated testing and security monitoring.

---

## Contributors

Developed as a collaborative academic project by a team of four members.

Avneet Kaur - 2410998521
Aman Arora - 2410998511
Aaryan Verma - 2410998506
Mitansh Kaushal - 2410998551

Each team member contributes to different areas of the application, including frontend development, backend services, authentication and security, financial management, AI integration, and administrative functionality.

---

## Repository

**GitHub:** https://github.com/Avneet-Chahal/NexBank

**Project:** NexBank – AI-Powered Digital Banking Platform

