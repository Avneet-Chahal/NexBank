# NexBank — Academic Digital Banking Simulation

> **ACADEMIC SIMULATION DISCLAIMER**  
> NexBank is an educational digital banking simulation platform developed strictly for academic evaluation, software engineering demonstrations, and coursework. Real financial transactions, actual monetary deposits, or genuine payment cards are **never processed or stored**. All currency figures (INR / ₹), account numbers, and virtual card details are simulated.

---

## 📌 Project Overview & Problem Statement

Modern retail and commercial banking architectures demand robust double-entry ledger integrity, stringent role-based access control, resilient transaction auditing, real-time fraud monitoring, and seamless natural-language financial intelligence. Traditional monolithic banking solutions often struggle with operational transparency, ledger immutability, and cross-channel data fragmentation.

**NexBank** addresses these challenges by delivering a state-of-the-art full-stack digital banking ecosystem comprising:
1. **Customer Web Portal**: A responsive, secure personal finance platform featuring double-entry simulated fund transfers, multi-account management, virtual card intelligence with channel controls, bank statement CSV ingestion with fingerprint deduplication, and natural-language AI insights powered by NexAI.
2. **Operations & Admin Management Console**: An enterprise-grade back-office cockpit featuring automated transaction surveillance, traceable transaction reversals without ledger mutation, customer account freeze/suspension lifecycle, account application underwriting, support ticket dispatching, security event telemetry, and privacy-shielded AI analytics.

---

## 🎯 Project Objectives

- **Financial Integrity**: Guarantee atomic double-entry ledger bookkeeping where debit and credit records reconcile with mathematical precision and zero ledger mutation.
- **Idempotency & Anti-Duplication**: Prevent duplicate transfers via deterministic idempotency keys and prevent duplicate statement ingestion through cryptographic hash fingerprinting.
- **Role-Based Access Control (RBAC)**: Maintain strict cryptographic isolation between authenticated customers and administrative operators.
- **Surveillance & Traceability**: Detect suspicious transaction patterns (velocity, structuring, off-hours, high value) while preserving an immutable historical audit trail.
- **Frontend Performance**: Maximize rendering performance via React lazy loading and dynamic chunking, achieving a 76.7% reduction in initial bundle size.
- **Privacy & Security**: Zero secret leakage across all API payloads, automatic account locking upon consecutive failed attempts, session management, and NexAI customer privacy shielding.

---

## 🛠️ Technology Stack

| Layer | Technologies & Libraries |
| :--- | :--- |
| **Frontend Framework** | React 18, React Router v6, Vite Build Tool |
| **Styling & Design System** | Pure Vanilla CSS (CSS3 custom properties, glassmorphism, responsive grid/flexbox) |
| **Backend Runtime** | Node.js (ES Modules), Express.js |
| **Database & ODM** | MongoDB Atlas (Cloud Cluster), Mongoose ODM |
| **Authentication & Security**| JSON Web Tokens (`jsonwebtoken`), Bcrypt password hashing (`bcryptjs`), Device Session Tracking |
| **File Processing & PDF** | Multer (in-memory buffer parsing), PDFKit (streamed PDF account statements & reports) |
| **Testing** | Node.js native assert, custom end-to-end regression suites |

---

## 🏗️ System Architecture

```mermaid
graph TD
    Client[Customer Web Client (React 18 + Vite)] -->|HTTPS / REST + JWT| Gateway[Express.js REST API Gateway]
    Admin[Admin Console (React 18 + Vite)] -->|HTTPS / REST + Admin JWT| Gateway
    
    subgraph Middleware Pipeline
        Gateway --> Auth[Auth & Session Verification]
        Auth --> RBAC[Role-Based Authorization]
        RBAC --> Suspension[Account Suspension Shield]
        Suspension --> RateLimit[Sanitization & Input Validation]
    end

    subgraph Service Layer
        RateLimit --> TransferService[Double-Entry Transfer Engine]
        RateLimit --> AccountService[Multi-Account & Statement Service]
        RateLimit --> CardService[Card Intelligence & Channel Controls]
        RateLimit --> ImportService[CSV Import & Deduplication Engine]
        RateLimit --> NexAIService[NexAI Analytics & Privacy Shield]
        RateLimit --> AdminService[Surveillance & Traceable Reversals]
    end

    subgraph Persistence Layer (MongoDB Atlas)
        TransferService --> Mongo[(MongoDB Atlas Cluster)]
        AccountService --> Mongo
        CardService --> Mongo
        ImportService --> Mongo
        NexAIService --> Mongo
        AdminService --> Mongo
    end
```

---

## 🗄️ Database Schemas (MongoDB Atlas)

| Collection | Model File | Purpose & Key Schema Fields |
| :--- | :--- | :--- |
| **`users`** | `server/src/models/User.js` | User identity, credentials (`passwordHash`), role (`customer`/`admin`), status (`Active`/`Suspended`), lockouts, failed login counters. |
| **`accounts`** | `server/src/models/Account.js` | Internal & external accounts, account numbers (`NBxxxxxxx`), balances, limits (per-tx, daily), preferences. |
| **`transactions`** | `server/src/models/Transaction.js` | Authoritative double-entry ledger records, compound indexes (`user_1_date_-1`, `date_-1`, `status_1`), hash fingerprints. |
| **`transfers`** | `server/src/models/Transfer.js` | Simulated internal/external fund transfers, UTR, idempotency key, double-entry linkage (`debitTx`, `creditTx`). |
| **`cards`** | `server/src/models/Card.js` | Virtual debit cards, channel toggles (online, contactless, ATM, international), monthly limits, freeze states. |
| **`goals`** | `server/src/models/Goal.js` | Target savings goals, current saved balance, category, automated 10-day milestone notifications. |
| **`budgets`** | `server/src/models/Budget.js` | Monthly categorical spending limits, dynamic spent aggregations from live ledger transactions. |
| **`beneficiaries`**| `server/src/models/Beneficiary.js` | Saved transfer recipients, verified IFSC codes, account masking. |
| **`supporttickets`**| `server/src/models/SupportTicket.js` | Customer inquiries, admin responses, status workflow (`Open`, `In Progress`, `Resolved`, `Closed`). |
| **`notifications`**| `server/src/models/Notification.js` | Real-time in-app alerts for transfers, security events, goals, and support responses. |
| **`securitylogs`** | `server/src/models/SecurityLog.js` | Immutable security audit trail, IP address, severity levels (`LOW`, `MEDIUM`, `HIGH`), admin action tracking. |
| **`sessions`** | `server/src/models/Session.js` | Active device sessions, IP addresses, user agents, revocation status. |
| **`importbatches`** | `server/src/models/ImportBatch.js` | CSV statement batch uploads, row counts, debit/credit totals, column mapping configurations. |
| **`nexaimessages`** | `server/src/models/NexAIMessage.js` | Natural language chat history, synthesized financial calculations, privacy-shielded telemetry. |
| **`accountapplications`**| `server/src/models/AccountApplication.js` | Customer account opening requests under admin compliance review. |

---

## ⚡ Performance Optimization & Code Splitting

During Phase 10 optimization, the frontend build underwent comprehensive route-based code splitting using `React.lazy()` and `React.Suspense`.

### Bundle Size Comparison
- **Before Optimization (Monolithic Chunk)**:
  - `dist/assets/index.js`: **937.85 kB** (Triggered Vite `> 500 kB` chunk warning)
- **After Optimization (Modular Chunks)**:
  - `dist/assets/index.js` (Main Entry): **218.67 kB** (gzip: **70.81 kB**) — **76.7% Reduction**!
  - Vite `> 500 kB` warning: **Completely eliminated**.
  - Route chunks loaded asynchronously on demand (`AdminDashboardPage.js`, `DashboardPage.js`, `CardsPage.js`, etc.).

### Database Indexing
- Added compound indexes:
  - `TransactionSchema.index({ user: 1, date: -1 })`: High-speed transaction history pagination.
  - `TransactionSchema.index({ date: -1 })`: Global administrative transaction surveillance.
  - `TransactionSchema.index({ status: 1 })`: Fast filtering of completed/reversed operations.
  - `SupportTicketSchema.index({ status: 1 })` and `index({ priority: 1 })`: Optimized ticketing queue management.

---

## 🛡️ Security Audit & Defenses

1. **Role-Based Access Control (RBAC)**: Customer tokens attempting administrative endpoints (`/api/admin/*`) receive an immediate `403 Forbidden`. Non-authenticated requests receive `401 Unauthorized`.
2. **Account Suspension Guard**: Suspended customer tokens are blocked at the middleware level with `403 ACCOUNT_SUSPENDED` on all protected financial writes.
3. **Idempotency Protection**: Duplicate transfer submissions containing the same `idempotencyKey` return the existing transaction record with `isDuplicatePrevented: true` without double-debiting funds.
4. **Ledger Immutability**: HTTP `DELETE /api/admin/transactions/:id` is strictly rejected with `405 Method Not Allowed`. Corrections are performed via traceable reversal documents that leave the original record intact.
5. **Zero Secret Leakage**: Raw MongoDB Atlas connection URIs and `JWT_SECRET` strings are strictly excluded from diagnostics, user rosters, and error payloads.
6. **Privacy Shield**: Administrative NexAI analytics endpoints return operational query telemetry without exposing private customer financial conversations.

---

## 🚀 Installation & Local Setup

### Prerequisites
- Node.js (v18.0.0 or higher)
- npm (v9.0.0 or higher)
- Active MongoDB Atlas Cluster URI or local MongoDB instance

### 1. Repository Setup
```bash
git clone https://github.com/Avneet-Chahal/NexBank.git
cd NexBank
```

### 2. Environment Configuration

#### Backend Configuration:
Create `server/.env` based on `server/.env.example`:
```env
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/test?retryWrites=true&w=majority
JWT_SECRET=nexbank_production_secure_jwt_secret_key_2026
JWT_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:5173
```

#### Frontend Configuration:
Create `.env` in the project root:
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

### 3. Install Dependencies
```bash
# Install frontend dependencies
npm install

# Install backend dependencies
cd server
npm install
cd ..
```

### 4. Running the Application
```bash
# Terminal 1: Start Backend API (Port 5000)
cd server
npm run dev

# Terminal 2: Start Frontend Application (Port 5173)
npm run dev
```

Visit `http://localhost:5173` in your browser.

---

## 🧪 Comprehensive Test Execution

All test suites verify live MongoDB Atlas persistence and end-to-end functionality.

```bash
# 1. Run Master Phase 10 E2E & Financial Integrity Suite (35 Checkpoints)
cd server
node tests/phase10-e2e-final-test.mjs

# 2. Run Admin Operations & Surveillance Suite (Phase 9)
node tests/admin-phase9-test.mjs

# 3. Run NexAI Financial Assistant Suite (Phase 8)
node tests/nexai-phase8-test.mjs

# 4. Run Financial Data Management & Statement Imports (Phase 7)
node tests/financial-data-phase7-test.mjs

# 5. Run Security & Session Revocation Suite (Phase 6)
node tests/security-phase6-test.mjs

# 6. Run Card Intelligence & Limits Suite (Phase 5)
node tests/card-intelligence-phase5-test.mjs

# 7. Run Customer Accounts & PDF Streaming Suite (Phase 4)
node tests/customer-accounts-phase4-test.mjs

# 8. Run Core Banking Transfers & Ledger Suite (Phase 3)
node tests/core-banking-phase3-test.mjs

# 9. Run Targeted Improvements Suite
node tests/targeted-improvements-test.mjs

# 10. Run Full Unit & Stream Test Suite
npm test

# 11. Run Production Bundle Verification
cd ..
npm run build
```

---

## 📋 Demonstration Workflow for Academic Evaluation

### Default Demonstration Credentials
- **Customer Account**: `demo@nexbank.com` / `Demo@123`
- **Admin Console**: `admin@nexbank.com` / `Admin@123`

### Step-by-Step Evaluation Script

#### Act 1: Customer Banking Experience
1. **Sign In**: Navigate to `/signin` and log in as `demo@nexbank.com`.
2. **Dashboard Overview**: Inspect the authoritative balance, recent activity, and quick transfer shortcuts.
3. **Accounts & Statement Export**: Navigate to `/accounts` to view account details, show/hide full numbers, and stream an official PDF statement.
4. **Fund Transfer**: Navigate to `/transfers`. Select an existing beneficiary or add a new one (`NB1854320`). Execute a transfer of ₹2,500 using simulation OTP `123456`. Observe instant balance synchronization and double-entry notification.
5. **Virtual Cards**: Navigate to `/cards`. Toggle card freeze/unfreeze and adjust contactless or ATM limits.
6. **Statement Import & Deduplication**: Navigate to `/imports`. Upload a sample CSV statement (`server/src/data/sample_statement.csv`). Observe column auto-detection and deduplication preview before confirming import.
7. **NexAI Financial Assistant**: Navigate to `/nexai`. Ask: *"What is my top spending category this month?"* or *"How much can I save by cutting dining by 15%?"*.
8. **Security Centre**: Navigate to `/security`. Review active login sessions and verify password change capability.

#### Act 2: Administrative Cockpit & Surveillance
1. **Admin Sign In**: Sign out and log in with `admin@nexbank.com`.
2. **Global Dashboard**: Inspect aggregate liquidity, active users, transaction volume, and system health status.
3. **User Management**: Navigate to `/admin/users`. Locate a customer account, inspect their details, and observe status controls.
4. **Transaction Surveillance**: Navigate to `/admin/transactions`. Inspect automated suspicious pattern flags (e.g., Velocity, High Value, Structuring).
5. **Traceable Reversal**: Locate an eligible transaction and click **Reverse Transaction**. Verify that a traceable reversal record is generated while the original ledger entry remains immutable.
6. **Account Applications**: Navigate to `/admin/accounts`. Review pending account applications and approve/reject with administrative remarks.
7. **Support Management**: Navigate to `/admin/support`. View open customer tickets and post an administrative response.
8. **System Health & Atlas Ping**: Navigate to `/admin/system`. Verify active MongoDB Atlas connectivity, round-trip ping latency, and node runtime diagnostics.

---

## ⚠️ Known Limitations & Scope Boundaries

1. **Simulation Scope**: NexBank does not integrate with real banking networks (RBI, NPCI, SWIFT, Visa, Mastercard). All clearing and settlement operations are simulated in MongoDB Atlas.
2. **In-Memory Fallbacks**: If MongoDB Atlas connectivity is interrupted, certain endpoints utilize in-memory simulation stores to prevent UI disruption during educational presentations.
3. **SMS & Email Sandbox**: OTP verification uses sandbox credentials (`123456`) and simulated transport logging when live SMTP configurations are not provided.

---

## 👥 Contributors & Academic Attribution

Developed as a capstone digital banking simulation project for academic software engineering evaluation. Designed, implemented, and stabilized across Phases 1 through 10.
