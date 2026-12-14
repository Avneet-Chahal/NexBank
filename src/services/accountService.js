import apiClient from "./apiClient.js";
import { getAuthToken } from "./authService.js";
import { getStorageItem, setStorageItem } from "../utils/storage.js";

const LOCAL_ACCOUNTS_KEY = "nexbank_local_accounts";
const LOCAL_APPS_KEY = "nexbank_local_account_apps";
const LOCAL_CLOSURES_KEY = "nexbank_local_closure_requests";

const INITIAL_DEMO_ACCOUNTS = [
  {
    _id: "ACC-001",
    accountNumber: "NB8577145",
    maskedAccountNumber: "•••• 7145",
    accountType: "Premier Checking Account",
    nickname: "Primary Everyday Account",
    accountStatus: "Active",
    isPrimary: true,
    balance: 84250.75,
    availableBalance: 84250.75,
    ledgerBalance: 84250.75,
    currency: "INR",
    ifsc: "NXBK0001001",
    branchName: "Connaught Place Flagship Branch, New Delhi [SIMULATED]",
    branchCode: "NXBK-DEL-01",
    createdAt: "2026-01-15T10:00:00.000Z",
    limits: {
      perTransactionLimit: 50000,
      dailyTransferLimit: 100000,
      dailyTransactionCount: 20
    },
    preferences: {
      statementFrequency: "Monthly",
      emailAlerts: true,
      smsAlerts: true,
      internationalTransfers: false
    }
  }
];

function getLocalAccounts() {
  const saved = getStorageItem(LOCAL_ACCOUNTS_KEY);
  if (saved && Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  setStorageItem(LOCAL_ACCOUNTS_KEY, INITIAL_DEMO_ACCOUNTS);
  return INITIAL_DEMO_ACCOUNTS;
}

function saveLocalAccounts(accs) {
  setStorageItem(LOCAL_ACCOUNTS_KEY, accs);
}

/**
 * Fetch all accounts belonging to the authenticated customer
 * @returns {Promise<{ accounts: Array<object>, source: string }>}
 */
export async function fetchAccounts({ requireBackend = false } = {}) {
  const token = getAuthToken();
  if (token) {
    try {
      const res = await apiClient.get("/accounts");
      if (
        res.data?.success &&
        Array.isArray(res.data.data) &&
        (!requireBackend || res.data.source === "MongoDB Atlas")
      ) {
        saveLocalAccounts(res.data.data);
        return {
          accounts: res.data.data,
          source: res.data.source || "MongoDB Atlas"
        };
      }
      if (requireBackend) {
        throw new Error("The Accounts API did not return authoritative account data.");
      }
    } catch (err) {
      if (requireBackend) throw err;
      console.warn("[ACCOUNT_SERVICE] Backend fetch accounts error, falling back to local storage:", err.message);
    }
  }

  if (requireBackend) {
    throw new Error("Sign in and connect to NexBank to load authoritative account balances.");
  }

  return {
    accounts: getLocalAccounts(),
    source: "Local Demo Fallback"
  };
}

/**
 * Fetch account details with show/hide unmasked number support
 * @param {string} accountId
 * @param {boolean} unmask
 * @returns {Promise<object>}
 */
export async function fetchAccountDetails(accountId, unmask = false, cardId = null) {
  const token = getAuthToken();
  if (token) {
    try {
      const params = { unmask, ...(cardId ? { cardId } : {}) };
      const res = await apiClient.get(`/accounts/${accountId}`, { params });
      if (res.data?.success && res.data.data) {
        return res.data.data;
      }
    } catch (err) {
      console.warn("[ACCOUNT_SERVICE] Backend fetch account details error:", err.message);
    }
  }

  const local = getLocalAccounts().find((a) => a._id === accountId || a.id === accountId || a.accountNumber === accountId);
  if (local) {
    return {
      ...local,
      accountNumber: unmask ? (local.accountNumber || "NB8577145") : (local.maskedAccountNumber || "•••• 7145")
    };
  }

  return INITIAL_DEMO_ACCOUNTS[0];
}

/**
 * Update account preferences (nickname, isPrimary, notifications)
 * @param {string} accountId
 * @param {object} preferences
 */
export async function updateAccountPreferences(accountId, preferences) {
  const token = getAuthToken();
  if (token) {
    try {
      const res = await apiClient.patch(`/accounts/${accountId}/preferences`, preferences);
      if (res.data?.success) {
        return res.data.data;
      }
    } catch (err) {
      console.warn("[ACCOUNT_SERVICE] Backend update preferences error:", err.message);
    }
  }

  const local = getLocalAccounts().map((a) => {
    if (a._id === accountId || a.accountNumber === accountId) {
      return {
        ...a,
        nickname: preferences.nickname !== undefined ? preferences.nickname : a.nickname,
        isPrimary: preferences.isPrimary !== undefined ? preferences.isPrimary : a.isPrimary,
        preferences: {
          ...a.preferences,
          ...preferences
        }
      };
    }
    if (preferences.isPrimary) {
      return { ...a, isPrimary: false };
    }
    return a;
  });

  saveLocalAccounts(local);
  return local.find((a) => a._id === accountId || a.accountNumber === accountId);
}

/**
 * Configure simulated account transaction limits
 * @param {string} accountId
 * @param {object} limits
 */
export async function updateAccountLimits(accountId, limits) {
  const token = getAuthToken();
  if (token) {
    try {
      const res = await apiClient.patch(`/accounts/${accountId}/limits`, limits);
      if (res.data?.success) {
        return res.data.data;
      }
    } catch (err) {
      if (!err.isNetworkError && err.status) throw err;
    }
  }

  const local = getLocalAccounts().map((a) => {
    if (a._id === accountId || a.accountNumber === accountId) {
      return {
        ...a,
        limits: {
          ...a.limits,
          ...limits
        }
      };
    }
    return a;
  });

  saveLocalAccounts(local);
  return limits;
}

/**
 * Submit new account opening application
 * @param {object} payload
 */
export async function submitAccountApplication(payload) {
  const token = getAuthToken();
  if (token) {
    try {
      const res = await apiClient.post("/accounts/applications", payload);
      if (res.data?.success) {
        return res.data;
      }
    } catch (err) {
      if (!err.isNetworkError && err.status) throw err;
    }
  }

  const appId = `APP-LOCAL-${Date.now().toString().slice(-4)}`;
  const newApp = {
    _id: appId,
    applicationId: appId,
    accountType: payload.accountType,
    initialDeposit: Number(payload.initialDeposit) || 1000,
    sourceOfFunds: payload.sourceOfFunds || "Salary",
    occupation: payload.occupation,
    annualIncomeRange: payload.annualIncomeRange || "₹5L - ₹10L",
    status: "Pending",
    createdAt: new Date().toISOString()
  };

  const savedApps = getStorageItem(LOCAL_APPS_KEY) || [];
  savedApps.unshift(newApp);
  setStorageItem(LOCAL_APPS_KEY, savedApps);

  return {
    success: true,
    message: "Application submitted in local mode.",
    data: newApp
  };
}

/**
 * Fetch customer's account applications
 */
export async function fetchAccountApplications() {
  const token = getAuthToken();
  if (token) {
    try {
      const res = await apiClient.get("/accounts/applications");
      if (res.data?.success && Array.isArray(res.data.data)) {
        return res.data.data;
      }
    } catch (err) {
      console.warn("[ACCOUNT_SERVICE] Backend fetch applications error:", err.message);
    }
  }

  return getStorageItem(LOCAL_APPS_KEY) || [];
}

/**
 * Admin review: Approve or reject application
 * @param {string} applicationId
 * @param {object} reviewData { status: 'Approved'|'Rejected', adminRemarks }
 */
export async function reviewAccountApplication(applicationId, reviewData) {
  const token = getAuthToken();
  if (token) {
    try {
      const res = await apiClient.patch(`/accounts/applications/${applicationId}/review`, reviewData);
      if (res.data?.success) {
        return res.data;
      }
    } catch (err) {
      if (!err.isNetworkError && err.status) throw err;
    }
  }

  return {
    success: true,
    message: `Application marked as ${reviewData.status} in simulation mode.`
  };
}

/**
 * Submit account closure request
 * @param {string} accountId
 * @param {object} payload { reason, transferRemainingBalanceTo }
 */
export async function submitAccountClosure(accountId, payload) {
  const token = getAuthToken();
  if (token) {
    try {
      const res = await apiClient.post(`/accounts/${accountId}/closure-request`, payload);
      if (res.data?.success) {
        return res.data;
      }
    } catch (err) {
      if (!err.isNetworkError && err.status) throw err;
    }
  }

  const reqId = `ACR-LOCAL-${Date.now().toString().slice(-4)}`;
  const newReq = {
    _id: reqId,
    requestId: reqId,
    account: accountId,
    reason: payload.reason,
    transferRemainingBalanceTo: payload.transferRemainingBalanceTo || "",
    status: "Pending",
    createdAt: new Date().toISOString()
  };

  const savedClosures = getStorageItem(LOCAL_CLOSURES_KEY) || [];
  savedClosures.unshift(newReq);
  setStorageItem(LOCAL_CLOSURES_KEY, savedClosures);

  return {
    success: true,
    message: "Closure request submitted in local simulation mode.",
    data: newReq
  };
}

/**
 * Fetch customer's account closure requests
 */
export async function fetchAccountClosureRequests() {
  const token = getAuthToken();
  if (token) {
    try {
      const res = await apiClient.get("/accounts/closure-requests");
      if (res.data?.success && Array.isArray(res.data.data)) {
        return res.data.data;
      }
    } catch (err) {
      console.warn("[ACCOUNT_SERVICE] Backend fetch closure requests error:", err.message);
    }
  }

  return getStorageItem(LOCAL_CLOSURES_KEY) || [];
}

/**
 * Admin review: Approve or reject account closure request
 * @param {string} requestId
 * @param {object} reviewData { status: 'Approved'|'Rejected', adminRemarks }
 */
export async function reviewAccountClosure(requestId, reviewData) {
  const token = getAuthToken();
  if (token) {
    try {
      const res = await apiClient.patch(`/accounts/closure-requests/${requestId}/review`, reviewData);
      if (res.data?.success) {
        return res.data;
      }
    } catch (err) {
      if (!err.isNetworkError && err.status) throw err;
    }
  }

  return {
    success: true,
    message: `Closure request marked as ${reviewData.status} in simulation mode.`
  };
}

/**
 * Fetch structured ledger statement for an account
 * @param {string} accountId
 * @param {object} filters { from, to, type }
 */
export async function fetchAccountStatement(accountId, filters = {}) {
  const response = await apiClient.get(
    `/accounts/${encodeURIComponent(accountId)}/statement`,
    { params: filters }
  );
  if (!response.data?.success || !response.data.data) {
    throw new Error("The statement service returned an invalid response.");
  }
  return {
    ...response.data.data,
    pagination: response.data.pagination,
    source: response.data.source
  };
}

/**
 * Download PDF statement using the selected account and statement filters.
 * @param {string} accountId
 * @param {object} filters { from, to, type, status }
 */
export async function downloadPdfStatement(accountId, filters = {}) {
  return downloadStatementFile(
    "/accounts/statement/pdf",
    { ...filters, accountId },
    "application/pdf",
    `nexbank_statement_${Date.now()}.pdf`
  );
}

export async function downloadCsvStatement(accountId, filters = {}) {
  return downloadStatementFile(
    "/accounts/statement/export",
    { ...filters, accountId },
    "text/csv;charset=utf-8",
    `nexbank_statement_${Date.now()}.csv`
  );
}

async function downloadStatementFile(endpoint, params, mimeType, filename) {
  const response = await apiClient.get(endpoint, {
    params,
    responseType: "blob"
  });
  const blob = new Blob([response.data], { type: mimeType });
  const downloadUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = downloadUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(downloadUrl);
  return true;
}
