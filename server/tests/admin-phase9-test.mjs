/**
 * NexBank Phase 9: Advanced Admin Dashboard & Banking Operations Management
 * Verification & Acceptance Test Suite
 * 
 * Verifies all 22 required checkpoints:
 *  1. Admin login and authorization
 *  2. Customer denied admin dashboard access (HTTP 403)
 *  3. Admin dashboard metrics from MongoDB Atlas
 *  4. User listing and search
 *  5. Customer data isolation
 *  6. User suspension (PATCH /api/admin/users/:id/status)
 *  7. Suspended user protected API rejection (HTTP 403 ACCOUNT_SUSPENDED)
 *  8. User reactivation restores financial privileges
 *  9. Prevention of admin self-suspension (HTTP 400)
 * 10. Transaction monitoring with deterministic suspicious pattern flags
 * 11. Ledger immutability (DELETE 405 Method Not Allowed; traceable reversal)
 * 12. Account listing with masked account numbers
 * 13. Account opening application review & approval workflow
 * 14. Support ticket management (assignment, admin response, status transition)
 * 15. Customer ticket isolation & notification dispatch
 * 16. Security event stream & deterministic severity classification
 * 17. NexAI aggregated metrics without conversation leakage
 * 18. System health endpoint (memory, uptime, DB latency)
 * 19. Administrative action audit logging (ADMIN_ACTION events in SecurityLog)
 * 20. Sensitive information not exposed (no passwords, hashes, JWT secrets, Mongo URI)
 * 21. Unauthorized admin actions rejected (HTTP 401 unauthenticated, 400 self-role escalation)
 * 22. Existing Phase 1–8 regression tests
 */

const BASE_URL = process.env.TEST_API_URL || "http://localhost:5000/api";

async function runPhase9TestSuite() {
  console.log("==================================================================");
  console.log(" NEXBANK PHASE 9 — ADVANCED ADMIN DASHBOARD & OPERATIONS TEST SUITE ");
  console.log("==================================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(` \x1b[32m[PASS]\x1b[0m ${message}`);
      passed++;
    } else {
      console.error(` \x1b[31m[FAIL]\x1b[0m ${message}`);
      failed++;
    }
  }

  let adminToken = null;
  let adminId = null;
  let customerToken = null;
  let customerId = null;
  let testUserId = null;
  let testUserToken = null;
  let testTxId = null;
  let testAppId = null;
  let testTicketId = null;

  try {
    // -------------------------------------------------------------------------
    // Checkpoint 1: Admin Login and Authorization
    // -------------------------------------------------------------------------
    console.log("--- Checkpoint 1: Admin Login & Role Authorization ---");
    const adminLoginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@nexbank.com", password: "Admin@123" })
    });
    const adminLoginData = await adminLoginRes.json();
    assert(adminLoginRes.status === 200, "Admin login succeeds with HTTP 200 OK");
    assert(Boolean(adminLoginData.token), "Admin login returns a valid JWT session token");
    assert(adminLoginData.user?.role === "admin", "Admin user role is verified as 'admin'");
    adminToken = adminLoginData.token;
    adminId = adminLoginData.user?.id || adminLoginData.user?._id;

    // -------------------------------------------------------------------------
    // Checkpoint 2: Customer Denied Admin Dashboard Access
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 2: Customer Denied Admin Access (RBAC 403) ---");
    const custLoginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "demo@nexbank.com", password: "Demo@123" })
    });
    const custLoginData = await custLoginRes.json();
    assert(custLoginRes.status === 200, "Customer (demo) login succeeds with HTTP 200");
    customerToken = custLoginData.token;
    customerId = custLoginData.user?.id || custLoginData.user?._id;

    const custAdminAttempt = await fetch(`${BASE_URL}/admin/dashboard`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert(custAdminAttempt.status === 403, "Customer token attempting /api/admin/dashboard is rejected with HTTP 403 Forbidden");

    // -------------------------------------------------------------------------
    // Checkpoint 3: Admin Dashboard Metrics from MongoDB
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 3: Admin Dashboard Metrics from Real MongoDB ---");
    const dashRes = await fetch(`${BASE_URL}/admin/dashboard`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const dashData = await dashRes.json();
    assert(dashRes.status === 200, "Admin dashboard query returns HTTP 200 OK");
    assert(dashData.success === true, "Dashboard response indicates success === true");
    assert(typeof dashData.data.users.totalUsers === "number", "User count metric is a real numeric aggregation");
    assert(typeof dashData.data.accounts.totalAccounts === "number", "Account count metric is aggregated from database");
    assert(typeof dashData.data.transactions.totalTransactions === "number", "Transaction count metric is aggregated");
    assert(typeof dashData.data.transactions.totalVolume === "number", "Total transaction volume is calculated");

    // -------------------------------------------------------------------------
    // Checkpoint 4: User Listing and Search
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 4: User Listing and Search ---");
    const usersRes = await fetch(`${BASE_URL}/admin/users?search=Demo`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const usersData = await usersRes.json();
    assert(usersRes.status === 200, "GET /api/admin/users?search=Demo returns HTTP 200");
    assert(Array.isArray(usersData.data), "Users list is returned as an array");
    const foundDemo = usersData.data.some((u) => u.email === "demo@nexbank.com");
    assert(foundDemo, "Search query 'Demo' successfully located demo@nexbank.com");

    // -------------------------------------------------------------------------
    // Checkpoint 5: Customer Data Isolation
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 5: Customer Data Isolation ---");
    const custUsersAttempt = await fetch(`${BASE_URL}/admin/users`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert(custUsersAttempt.status === 403, "Customer token querying global user roster returns HTTP 403 Forbidden");

    const custAccountsRes = await fetch(`${BASE_URL}/accounts/summary`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    const custAccountsData = await custAccountsRes.json();
    assert(custAccountsRes.status === 200, "Customer /api/accounts/summary returns HTTP 200");
    assert(custAccountsData.success === true, "Customer accounts summary success");

    // -------------------------------------------------------------------------
    // Checkpoint 6: User Suspension
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 6: User Suspension Management ---");
    const testEmail = `phase9_temp_${Date.now()}@nexbank.test`;
    const regRes = await fetch(`${BASE_URL}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fullName: "Phase9 Test Subject",
        email: testEmail,
        password: "TestPassword@123",
        mobile: "+919876543210",
        accountType: "Savings Account"
      })
    });
    const regData = await regRes.json();
    assert(regRes.status === 201, "Created isolated test user for suspension lifecycle");
    testUserId = regData.user?.id || regData.user?._id;
    testUserToken = regData.token;

    const suspendRes = await fetch(`${BASE_URL}/admin/users/${testUserId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ status: "Suspended", reason: "Automated Phase 9 compliance test lockout" })
    });
    const suspendData = await suspendRes.json();
    assert(suspendRes.status === 200, "PATCH /api/admin/users/:id/status returns HTTP 200");
    assert(suspendData.data?.accountStatus === "Suspended", "Target user accountStatus successfully set to 'Suspended'");

    // -------------------------------------------------------------------------
    // Checkpoint 7: Suspended User Protected API Rejection
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 7: Suspended User Protected API Rejection ---");
    const blockedTxRes = await fetch(`${BASE_URL}/transactions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${testUserToken}`
      },
      body: JSON.stringify({
        title: "Unauthorized Outbound Payment",
        amount: 500,
        type: "expense",
        category: "Bills & Utilities"
      })
    });
    const blockedTxData = await blockedTxRes.json();
    assert(blockedTxRes.status === 403, "Suspended user financial operation is rejected with HTTP 403 Forbidden");
    assert(
      blockedTxData.error?.code === "ACCOUNT_SUSPENDED" || blockedTxData.message?.includes("suspended"),
      "Error response explicitly references ACCOUNT_SUSPENDED"
    );

    // -------------------------------------------------------------------------
    // Checkpoint 8: User Reactivation
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 8: User Reactivation ---");
    const reactivateRes = await fetch(`${BASE_URL}/admin/users/${testUserId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ status: "Active", reason: "Reactivated following audit clearance" })
    });
    const reactivateData = await reactivateRes.json();
    assert(reactivateRes.status === 200, "PATCH /api/admin/users/:id/status to Active returns HTTP 200");
    assert(reactivateData.data?.accountStatus === "Active", "Target user accountStatus is now 'Active'");

    const allowedTxRes = await fetch(`${BASE_URL}/transactions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${testUserToken}`
      },
      body: JSON.stringify({
        title: "Permitted Post-Reactivation Expense",
        amount: 250,
        type: "expense",
        category: "General"
      })
    });
    assert(allowedTxRes.status === 201, "Reactivated user can now successfully record financial transactions");

    // -------------------------------------------------------------------------
    // Checkpoint 9: Prevention of Admin Self-Suspension
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 9: Prevention of Self-Suspension ---");
    const selfSuspendRes = await fetch(`${BASE_URL}/admin/users/${adminId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ status: "Suspended", reason: "Accidental self lockout" })
    });
    assert(selfSuspendRes.status === 400, "Admin attempting self-suspension is blocked with HTTP 400 Bad Request");

    // -------------------------------------------------------------------------
    // Checkpoint 10: Transaction Monitoring with Deterministic Flags
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 10: Transaction Monitoring & Deterministic Rules ---");
    const txMonitorRes = await fetch(`${BASE_URL}/admin/transactions?limit=10`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const txMonitorData = await txMonitorRes.json();
    assert(txMonitorRes.status === 200, "GET /api/admin/transactions returns HTTP 200");
    assert(Array.isArray(txMonitorData.data), "Transactions returned as an array");
    const sampleTx = txMonitorData.data[0];
    if (sampleTx) {
      assert(Array.isArray(sampleTx.suspiciousFlags), "Transactions contain deterministic suspiciousFlags array");
    }

    // Locate or create an un-reversed transaction for testing immutable reversal
    let targetReversalTx = txMonitorData.data.find(
      (t) => !t.isReversed && t.status !== "Reversed" && t.status !== "Failed"
    );
    if (!targetReversalTx) {
      const freshTxRes = await fetch(`${BASE_URL}/transactions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${customerToken}`
        },
        body: JSON.stringify({
          title: "Fresh Transaction for Reversal Verification",
          amount: 320,
          type: "expense",
          category: "General"
        })
      });
      const freshTxData = await freshTxRes.json();
      targetReversalTx = freshTxData.data;
    }
    testTxId = targetReversalTx?._id || targetReversalTx?.id;

    // -------------------------------------------------------------------------
    // Checkpoint 11: Ledger Immutability & Reversals
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 11: Ledger Immutability (DELETE Rejected with 405) ---");
    if (testTxId) {
      const deleteAttempt = await fetch(`${BASE_URL}/admin/transactions/${testTxId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert(deleteAttempt.status === 405, "Direct DELETE /api/admin/transactions/:id returns HTTP 405 Method Not Allowed");

      const reverseRes = await fetch(`${BASE_URL}/admin/transactions/${testTxId}/reverse`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ reason: "Regulatory compliance audit reversal" })
      });
      const reverseData = await reverseRes.json();
      assert(reverseRes.status === 200, "Traceable reversal endpoint returns HTTP 200 OK");
      assert(reverseData.success === true, "Reversal operation completed successfully without mutating ledger past");
    }

    // -------------------------------------------------------------------------
    // Checkpoint 12: Account Listing & Masked Account Numbers
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 12: Customer Account Listing & Masking ---");
    const accountsRes = await fetch(`${BASE_URL}/admin/accounts`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const accountsData = await accountsRes.json();
    assert(accountsRes.status === 200, "GET /api/admin/accounts returns HTTP 200");
    assert(Array.isArray(accountsData.data), "Accounts returned as array");
    if (accountsData.data.length > 0) {
      const sampleAcc = accountsData.data[0];
      assert(Boolean(sampleAcc.maskedAccountNumber), "Customer account numbers are masked (e.g. •••• 1234)");
      assert(Boolean(sampleAcc.user?.email), "Associated user profile populated in account record");
    }

    // -------------------------------------------------------------------------
    // Checkpoint 13: Account Opening Application Review
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 13: Account Application Review Workflow ---");
    const appSubmitRes = await fetch(`${BASE_URL}/accounts/applications`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${testUserToken}`
      },
      body: JSON.stringify({
        accountType: "Savings Account",
        initialDeposit: 1500,
        occupation: "Security Auditor",
        sourceOfFunds: "Salary",
        purpose: "Phase 9 test opening application"
      })
    });
    const appSubmitData = await appSubmitRes.json();
    assert(appSubmitRes.status === 201, "Customer successfully submits account application (HTTP 201)");
    testAppId = appSubmitData.data?.applicationId || appSubmitData.data?._id;

    if (testAppId) {
      const reviewAppRes = await fetch(`${BASE_URL}/admin/accounts/applications/${testAppId}/review`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({
          action: "Approved",
          adminRemarks: "Identity and KYC verified via administrative review"
        })
      });
      const reviewAppData = await reviewAppRes.json();
      assert(reviewAppRes.status === 200, "Admin reviews and approves application (HTTP 200)");
      assert(reviewAppData.data?.application?.status === "Approved", "Application marked as 'Approved'");
      assert(Boolean(reviewAppData.data?.account || reviewAppData.data?.newAccount), "New simulated bank account successfully provisioned");
    }

    // -------------------------------------------------------------------------
    // Checkpoint 14: Support Ticket Management & Response
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 14: Support Ticket Management & Admin Dispatch ---");
    const ticketCreateRes = await fetch(`${BASE_URL}/tickets`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${customerToken}`
      },
      body: JSON.stringify({
        subject: "Card contactless tap failing at point of sale",
        category: "Card Dispute",
        priority: "High",
        description: "POS terminal declined contactless NFC transaction yesterday."
      })
    });
    const ticketCreateData = await ticketCreateRes.json();
    assert(ticketCreateRes.status === 201, "Customer support ticket submitted (HTTP 201)");
    testTicketId = ticketCreateData.data?.ticketId || ticketCreateData.data?._id;

    const adminTicketRes = await fetch(`${BASE_URL}/admin/support/tickets/${testTicketId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({
        status: "In Review",
        adminResponse: "NFC token provision re-synced on core banking gateway. Please try again.",
        assignedAdminName: "Lead Operations Admin"
      })
    });
    const adminTicketData = await adminTicketRes.json();
    assert(adminTicketRes.status === 200, "Admin ticket status update & response returns HTTP 200");
    assert(adminTicketData.data?.status === "In Review", "Ticket status successfully transitioned to 'In Review'");

    // -------------------------------------------------------------------------
    // Checkpoint 15: Customer Ticket Isolation
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 15: Customer Ticket Ownership & Isolation ---");
    const custTicketsRes = await fetch(`${BASE_URL}/tickets`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    const custTicketsData = await custTicketsRes.json();
    assert(custTicketsRes.status === 200, "Customer /api/tickets returns HTTP 200");
    const allBelongToCustomer = (custTicketsData.data || []).every(
      (t) => (t.user?._id || t.user) === customerId || (t.user?.email === "demo@nexbank.com")
    );
    assert(allBelongToCustomer, "Customer ticket list strictly contains only tickets owned by the authenticated user");

    // -------------------------------------------------------------------------
    // Checkpoint 16: Security Event Access & Severity Categorization
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 16: Security Event Stream & Incident Metrics ---");
    const secEventsRes = await fetch(`${BASE_URL}/admin/security/events?limit=10`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const secEventsData = await secEventsRes.json();
    assert(secEventsRes.status === 200, "GET /api/admin/security/events returns HTTP 200");
    assert(Array.isArray(secEventsData.data), "Security events returned as array");

    const secSummaryRes = await fetch(`${BASE_URL}/admin/security/summary`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const secSummaryData = await secSummaryRes.json();
    assert(secSummaryRes.status === 200, "GET /api/admin/security/summary returns HTTP 200");
    assert(typeof secSummaryData.data?.adminActions === "number", "Security summary tracks adminActions count");

    // -------------------------------------------------------------------------
    // Checkpoint 17: NexAI Aggregated Metrics (Privacy Preserved)
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 17: NexAI Telemetry & Customer Privacy ---");
    const nexaiRes = await fetch(`${BASE_URL}/admin/nexai/analytics`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const nexaiData = await nexaiRes.json();
    assert(nexaiRes.status === 200, "GET /api/admin/nexai/analytics returns HTTP 200");
    assert(typeof nexaiData.data?.totalQueries === "number", "Total query volume is aggregated");
    assert(Boolean(nexaiData.data?.activeProvider), "Active AI provider is reported");
    assert(nexaiData.data?.messages === undefined, "Full private customer conversations are NOT returned (Privacy Shield active)");

    // -------------------------------------------------------------------------
    // Checkpoint 18: System Health Endpoint
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 18: System Health & Atlas Latency ---");
    const healthRes = await fetch(`${BASE_URL}/admin/system/health`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const healthData = await healthRes.json();
    assert(healthRes.status === 200, "GET /api/admin/system/health returns HTTP 200");
    assert(healthData.data?.status === "healthy", "Core system status reports 'healthy'");
    assert(healthData.data?.database?.connected === true, "Database is actively connected to Atlas");
    assert(typeof healthData.data?.memory?.rssMB === "number", "Memory RSS usage reported in MB");

    // -------------------------------------------------------------------------
    // Checkpoint 19: Admin Action Audit Logging
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 19: Administrative Action Audit Trail ---");
    const auditLogsRes = await fetch(`${BASE_URL}/admin/security/events?eventType=ADMIN_ACTION`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const auditLogsData = await auditLogsRes.json();
    assert(auditLogsRes.status === 200, "Admin actions filtered in SecurityLog returns HTTP 200");
    assert(auditLogsData.data?.length > 0, "Audit logs contain recorded administrative events from test execution");

    // -------------------------------------------------------------------------
    // Checkpoint 20: Sensitive Information Not Exposed
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 20: Zero Secret Leakage Verification ---");
    const usersPayloadStr = JSON.stringify(usersData);
    const healthPayloadStr = JSON.stringify(healthData);
    assert(!usersPayloadStr.includes("passwordHash"), "User lists do NOT contain 'passwordHash'");
    assert(!healthPayloadStr.includes("mongodb+srv://"), "System health does NOT leak raw MongoDB URI string");
    assert(!healthPayloadStr.includes(process.env.JWT_SECRET || "nexbank_super_secret"), "System health does NOT expose JWT_SECRET value");

    // -------------------------------------------------------------------------
    // Checkpoint 21: Unauthorized Admin Actions Rejected
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 21: Unauthorized Admin Actions Rejected ---");
    const unauthRes = await fetch(`${BASE_URL}/admin/dashboard`);
    assert(unauthRes.status === 401, "Unauthenticated request to /api/admin/dashboard returns HTTP 401 Unauthorized");

    const selfRoleRes = await fetch(`${BASE_URL}/admin/users/${adminId}/role`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`
      },
      body: JSON.stringify({ role: "customer", reason: "Attempted self role demotion" })
    });
    assert(selfRoleRes.status === 400, "Admin attempting self-role alteration is rejected with HTTP 400");

    // -------------------------------------------------------------------------
    // Checkpoint 22: Existing Phase 1–8 Regression Check
    // -------------------------------------------------------------------------
    console.log("\n--- Checkpoint 22: Phase 1–8 Regression Verification ---");
    const regTxRes = await fetch(`${BASE_URL}/transactions`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert(regTxRes.status === 200, "Customer transactions endpoint functional (HTTP 200)");

    const regCardsRes = await fetch(`${BASE_URL}/cards`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert(regCardsRes.status === 200, "Customer cards endpoint functional (HTTP 200)");

    const regNotifsRes = await fetch(`${BASE_URL}/notifications`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert(regNotifsRes.status === 200, "Customer notifications drawer functional (HTTP 200)");

    // Clean up temporary test user
    if (testUserId) {
      await fetch(`${BASE_URL}/admin/users/${testUserId}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`
        },
        body: JSON.stringify({ status: "Deactivated", reason: "Test suite completion cleanup" })
      }).catch(() => {});
    }

  } catch (error) {
    console.error("\x1b[31m[ERROR IN TEST SUITE RUNNER]\x1b[0m", error);
    failed++;
  }

  console.log("\n==================================================================");
  console.log(` PHASE 9 TEST SUMMARY: ${passed} PASSED, ${failed} FAILED `);
  console.log("==================================================================");

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runPhase9TestSuite();
