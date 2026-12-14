import apiClient from "./apiClient.js";
import { getAuthToken } from "./authService.js";
import { getStorageItem, setStorageItem } from "../utils/storage.js";

const LOCAL_BILLS_KEY = "nexbank_local_bills";

const INITIAL_BILL_HISTORY = [
  {
    _id: "BILL-001",
    paymentId: "BP-20261026-90214",
    category: "Electricity",
    billerName: "BSES Rajdhani Power Limited",
    consumerNumber: "EL-9821401",
    billNumber: "INV-2026-10-88",
    amount: 1450,
    status: "Paid",
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString()
  },
  {
    _id: "BILL-002",
    paymentId: "BP-20261020-41029",
    category: "Broadband",
    billerName: "Airtel Xstream Fiber",
    consumerNumber: "BB-40291039",
    billNumber: "INV-2026-10-12",
    amount: 1179,
    status: "Paid",
    createdAt: new Date(Date.now() - 86400000 * 11).toISOString()
  }
];

const DEFAULT_BILLERS = {
  Electricity: [
    { id: "bses_rajdhani", name: "BSES Rajdhani Power Limited", state: "Delhi" },
    { id: "bses_yamuna", name: "BSES Yamuna Power Limited", state: "Delhi" },
    { id: "tata_power_delhi", name: "Tata Power DDL", state: "Delhi" },
    { id: "bescom", name: "Bangalore Electricity Supply (BESCOM)", state: "Karnataka" },
    { id: "mahadiscom", name: "Maharashtra State Electricity (MSEDCL)", state: "Maharashtra" },
    { id: "tneb", name: "Tamil Nadu Electricity Board (TANGEDCO)", state: "Tamil Nadu" }
  ],
  Water: [
    { id: "delhi_jal_board", name: "Delhi Jal Board (DJB)", state: "Delhi" },
    { id: "bwssb", name: "Bangalore Water Supply & Sewerage Board", state: "Karnataka" },
    { id: "mcgm_water", name: "Municipal Corporation of Greater Mumbai", state: "Maharashtra" }
  ],
  Gas: [
    { id: "igl", name: "Indraprastha Gas Limited (IGL)", state: "Delhi-NCR" },
    { id: "mgl", name: "Mahanagar Gas Limited (MGL)", state: "Mumbai" },
    { id: "adani_gas", name: "Adani Total Gas", state: "National" }
  ],
  Broadband: [
    { id: "airtel_broadband", name: "Airtel Xstream Fiber", state: "National" },
    { id: "jio_fiber", name: "Jio Fiber Commercial", state: "National" },
    { id: "act_corp", name: "ACT Fibernet Commercial", state: "South India" }
  ],
  Mobile: [
    { id: "jio_prepaid", name: "Reliance Jio Prepaid/Postpaid", state: "National" },
    { id: "airtel_mobile", name: "Bharti Airtel Telecom", state: "National" },
    { id: "vi_mobile", name: "Vodafone Idea (Vi)", state: "National" }
  ],
  DTH: [
    { id: "tata_play", name: "Tata Play (formerly Tata Sky)", state: "National" },
    { id: "airtel_dth", name: "Airtel Digital TV", state: "National" },
    { id: "dish_tv", name: "Dish TV India", state: "National" }
  ]
};

function getLocalBills() {
  const saved = getStorageItem(LOCAL_BILLS_KEY);
  if (saved && Array.isArray(saved) && saved.length > 0) {
    return saved;
  }
  setStorageItem(LOCAL_BILLS_KEY, INITIAL_BILL_HISTORY);
  return INITIAL_BILL_HISTORY;
}

function saveLocalBills(bills) {
  setStorageItem(LOCAL_BILLS_KEY, bills);
}

/**
 * Fetch list of supported billers categorized by utility
 * @returns {Promise<object>}
 */
export async function fetchBillers() {
  const token = getAuthToken();
  if (token) {
    try {
      const response = await apiClient.get("/bills/categories");
      const apiCategories = response.data?.data;
      if (response.data?.success && Array.isArray(apiCategories)) {
        const billers = { ...DEFAULT_BILLERS };
        const categoryById = {
          electricity: "Electricity",
          water: "Water",
          gas: "Gas",
          broadband: "Broadband",
          mobile: "Mobile"
        };

        for (const category of apiCategories) {
          const categoryKey = categoryById[category.id?.toLowerCase()];
          if (categoryKey && Array.isArray(category.providers)) {
            billers[categoryKey] = category.providers.map(({ id, name, state }) => ({
              id,
              name,
              ...(state ? { state } : {})
            }));
          }
        }

        return billers;
      }
    } catch (err) {
      console.warn("[BILL_SERVICE] Backend fetch billers failed, using standard list:", err.message);
    }
  }
  return DEFAULT_BILLERS;
}

/**
 * Process utility bill payment
 * @param {object} payload
 * @returns {Promise<{ success: boolean, data: object, message: string }>}
 */
export async function payUtilityBill(payload) {
  const requiresAuthoritativeAccount = Boolean(payload?.paymentAccountId);
  const token = getAuthToken();
  if (token) {
    try {
      const response = await apiClient.post("/bills/pay", payload);
      if (response.data?.success) {
        const local = getLocalBills();
        local.unshift(response.data.data);
        saveLocalBills(local);

        window.dispatchEvent(new CustomEvent("nexbank_transaction_added"));

        return response.data;
      }
      if (requiresAuthoritativeAccount) {
        throw new Error("NexBank did not confirm the utility payment.");
      }
    } catch (err) {
      if ((!err.isNetworkError && err.status) || requiresAuthoritativeAccount) {
        throw err;
      }
      console.warn("[BILL_SERVICE] Offline pay utility bill fallback active");
    }
  }

  if (requiresAuthoritativeAccount) {
    throw new Error("Unable to reach NexBank to validate and process this account payment.");
  }

  // Local fallback
  const paymentId = `BP-${Date.now().toString().slice(-6)}`;
  const record = {
    _id: `LOCAL-BILL-${Date.now()}`,
    paymentId,
    category: payload.category,
    billerName: payload.billerName,
    consumerNumber: payload.consumerNumber,
    billNumber: payload.billNumber || `BILL-${Date.now().toString().slice(-4)}`,
    amount: Number(payload.amount),
    cardId: payload.cardId || null,
    card: payload.cardId || null,
    status: "Paid",
    createdAt: new Date().toISOString()
  };

  const local = getLocalBills();
  local.unshift(record);
  saveLocalBills(local);

  window.dispatchEvent(new CustomEvent("nexbank_transaction_added"));

  return {
    success: true,
    data: record,
    message: "Bill payment processed in local simulation mode."
  };
}

/**
 * Fetch bill payment history
 * @returns {Promise<{ bills: Array<object>, source: string }>}
 */
export async function fetchBillHistory(cardId = null, isPrimary = false) {
  const token = getAuthToken();
  if (token) {
    try {
      const query = cardId ? `?cardId=${encodeURIComponent(cardId)}` : "";
      const response = await apiClient.get(`/bills/history${query}`);
      if (response.data?.success && Array.isArray(response.data.data)) {
        saveLocalBills(response.data.data);
        return {
          bills: response.data.data,
          source: "MongoDB Atlas API"
        };
      }
    } catch (err) {
      console.warn("[BILL_SERVICE] Backend fetch bill history failed, using local fallback:", err.message);
    }
  }

  const localBills = getLocalBills();
  return {
    bills: cardId
      ? localBills.filter((bill) =>
        isPrimary
          ? !bill.cardId && !bill.card
          : String(bill.cardId || bill.card || "") === String(cardId)
      )
      : localBills,
    source: "Local Storage Fallback"
  };
}
