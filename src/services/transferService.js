import apiClient from "./apiClient.js";
import { getAuthToken } from "./authService.js";
import { getStorageItem, setStorageItem } from "../utils/storage.js";

const LOCAL_BENS_KEY = "nexbank_local_beneficiaries";
const LOCAL_TRANSFERS_KEY = "nexbank_local_transfers";

const INITIAL_DEMO_BENEFICIARIES = [
  {
    _id: "BEN-001",
    name: "Priya Sharma",
    bankName: "NexBank",
    accountNumber: "NB7129034",
    maskedAccountNumber: "•••• 9034",
    ifsc: "NXBK0001001",
    accountType: "Savings",
    nickname: "Priya Colleague",
    dailyLimit: 75000,
    isNexBank: true,
    coolingUntil: new Date(Date.now() - 3600000).toISOString()
  },
  {
    _id: "BEN-002",
    name: "Aman Verma",
    bankName: "State Bank of India",
    accountNumber: "SB38190248",
    maskedAccountNumber: "•••• 0248",
    ifsc: "SBIN0000456",
    accountType: "Current",
    nickname: "Aman Studio Rent",
    dailyLimit: 100000,
    isNexBank: false,
    coolingUntil: new Date(Date.now() - 7200000).toISOString()
  }
];

const INITIAL_DEMO_TRANSFERS = [
  {
    _id: "TRF-101",
    transferId: "TRF-20261028-1092",
    type: "Internal",
    sourceAccount: "NB8577145",
    destinationAccount: "NB7129034",
    recipientName: "Priya Sharma",
    bankName: "NexBank",
    ifsc: "NXBK0001001",
    amount: 5000,
    fee: 0,
    totalDebited: 5000,
    remarks: "Quarterly design retainer",
    utr: "UTR-20261028-892104",
    status: "Completed",
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString()
  }
];

function getLocalBeneficiaries() {
  const saved = getStorageItem(LOCAL_BENS_KEY);
  if (saved && Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  setStorageItem(LOCAL_BENS_KEY, INITIAL_DEMO_BENEFICIARIES);
  return INITIAL_DEMO_BENEFICIARIES;
}

function saveLocalBeneficiaries(bens) {
  setStorageItem(LOCAL_BENS_KEY, bens);
}

function getLocalTransfers() {
  const saved = getStorageItem(LOCAL_TRANSFERS_KEY);
  if (saved && Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  setStorageItem(LOCAL_TRANSFERS_KEY, INITIAL_DEMO_TRANSFERS);
  return INITIAL_DEMO_TRANSFERS;
}

function saveLocalTransfers(transfers) {
  setStorageItem(LOCAL_TRANSFERS_KEY, transfers);
}

/**
 * Fetch registered payees/beneficiaries
 * @returns {Promise<{ beneficiaries: Array<object>, source: string }>}
 */
export async function fetchBeneficiaries() {
  const token = getAuthToken();
  if (token) {
    try {
      const response = await apiClient.get("/beneficiaries");
      if (response.data?.success && Array.isArray(response.data.data)) {
        saveLocalBeneficiaries(response.data.data);
        return {
          beneficiaries: response.data.data,
          source: "MongoDB Atlas API"
        };
      }
    } catch (err) {
      console.warn("[TRANSFER_SERVICE] Backend fetch beneficiaries failed, falling back to local storage:", err.message);
    }
  }

  return {
    beneficiaries: getLocalBeneficiaries(),
    source: "Local Storage Fallback"
  };
}

/**
 * Register a new beneficiary payee
 * @param {object} payload
 * @returns {Promise<{ success: boolean, data: object, message: string }>}
 */
export async function addBeneficiary(payload) {
  const token = getAuthToken();
  if (token) {
    try {
      const response = await apiClient.post("/beneficiaries", payload);
      if (response.data?.success) {
        const local = getLocalBeneficiaries();
        local.unshift(response.data.data);
        saveLocalBeneficiaries(local);
        return response.data;
      }
    } catch (err) {
      if (!err.isNetworkError && err.status) {
        throw err;
      }
      console.warn("[TRANSFER_SERVICE] Offline add beneficiary fallback active");
    }
  }

  // Local fallback
  const isNexBank = payload.accountNumber?.toUpperCase().startsWith("NB") || payload.ifsc?.toUpperCase().startsWith("NXBK");
  const newBen = {
    _id: `BEN-${Date.now().toString().slice(-4)}`,
    name: payload.name.trim(),
    bankName: isNexBank ? "NexBank" : payload.bankName || "External Bank",
    accountNumber: payload.accountNumber.trim(),
    maskedAccountNumber: `•••• ${payload.accountNumber.slice(-4)}`,
    ifsc: payload.ifsc.trim().toUpperCase(),
    accountType: payload.accountType || "Savings",
    nickname: payload.nickname?.trim() || payload.name.trim(),
    dailyLimit: Number(payload.dailyLimit) || 50000,
    isNexBank,
    coolingUntil: new Date(Date.now() + 30 * 60 * 1000).toISOString()
  };

  const local = getLocalBeneficiaries();
  local.unshift(newBen);
  saveLocalBeneficiaries(local);

  return {
    success: true,
    data: newBen,
    message: "Beneficiary saved locally (offline mode)."
  };
}

/**
 * Delete a beneficiary payee
 * @param {string} id
 */
export async function deleteBeneficiary(id) {
  const token = getAuthToken();
  if (token) {
    try {
      await apiClient.delete(`/beneficiaries/${id}`);
    } catch (err) {
      console.warn("[TRANSFER_SERVICE] Offline delete beneficiary fallback active:", err.message);
    }
  }

  const local = getLocalBeneficiaries().filter((b) => b._id !== id && b.id !== id);
  saveLocalBeneficiaries(local);
  return { success: true };
}

/**
 * Request transaction authorization OTP simulation
 * @returns {Promise<{ otp: string, expiresInSeconds: number, disclaimer: string }>}
 */
export async function requestTransferOtp() {
  const token = getAuthToken();
  if (token) {
    try {
      const response = await apiClient.post("/transfers/simulate-otp");
      if (response.data?.success && response.data.data) {
        return response.data.data;
      }
    } catch (err) {
      console.warn("[TRANSFER_SERVICE] Backend simulate-otp offline, using default sandbox OTP");
    }
  }

  return {
    simulatedOtp: "123456",
    expiresInSeconds: 300,
    disclaimer: "EDUCATIONAL SANDBOX: Use code 123456 to authorize this transfer."
  };
}

/**
 * Execute fund transfer
 * @param {object} payload
 * @returns {Promise<{ success: boolean, data: object, message: string }>}
 */
export async function executeTransfer(payload) {
  const requiresAuthoritativeAccount = Boolean(payload?.sourceAccountId);
  const token = getAuthToken();
  if (token) {
    try {
      const response = await apiClient.post("/transfers", payload);
      if (response.data?.success) {
        const local = getLocalTransfers();
        local.unshift(response.data.data);
        saveLocalTransfers(local);

        window.dispatchEvent(new CustomEvent("nexbank_transaction_added"));

        return response.data;
      }
      if (requiresAuthoritativeAccount) {
        throw new Error("NexBank did not confirm the transfer.");
      }
    } catch (err) {
      if ((!err.isNetworkError && err.status) || requiresAuthoritativeAccount) {
        throw err;
      }
      console.warn("[TRANSFER_SERVICE] Offline transfer execution active");
    }
  }

  if (requiresAuthoritativeAccount) {
    throw new Error("Unable to reach NexBank to validate and process this account transfer.");
  }

  // Local fallback execution
  const transferId = `TRF-${Date.now().toString().slice(-6)}`;
  const utr = `UTR-${Date.now()}`;
  const record = {
    _id: `LOCAL-TRF-${Date.now()}`,
    transferId,
    utr,
    amount: Number(payload.amount),
    fee: 0,
    totalDebited: Number(payload.amount),
    sourceAccount: payload.sourceAccount,
    destinationAccount: payload.destinationAccount,
    recipientName: payload.recipientName,
    bankName: payload.bankName || "NexBank",
    status: "Completed",
    remarks: payload.remarks || "",
    createdAt: new Date().toISOString()
  };

  const local = getLocalTransfers();
  local.unshift(record);
  saveLocalTransfers(local);

  window.dispatchEvent(new CustomEvent("nexbank_transaction_added"));
  return {
    success: true,
    data: record,
    message: "Fund transfer processed in local simulation mode."
  };
}

/**
 * Fetch transfer history
 * @returns {Promise<{ transfers: Array<object>, source: string }>}
 */
export async function fetchTransferHistory(cardId = null, isPrimary = false) {
  const token = getAuthToken();
  if (token) {
    try {
      const query = cardId ? `?cardId=${encodeURIComponent(cardId)}` : "";
      const response = await apiClient.get(`/transfers${query}`);
      if (response.data?.success && Array.isArray(response.data.data)) {
        saveLocalTransfers(response.data.data);
        return {
          transfers: response.data.data,
          source: "MongoDB Atlas API"
        };
      }
    } catch (err) {
      console.warn("[TRANSFER_SERVICE] Backend fetch transfer history failed, using local fallback:", err.message);
    }
  }

  const localTransfers = getLocalTransfers();
  return {
    transfers: cardId
      ? localTransfers.filter((transfer) =>
        isPrimary
          ? !transfer.cardId && !transfer.card
          : String(transfer.cardId || transfer.card || "") === String(cardId)
      )
      : localTransfers,
    source: "Local Storage Fallback"
  };
}
