import { getAuthToken } from "./authService.js";
import { getStorageItem, setStorageItem } from "../utils/storage.js";

const LOCAL_CARD_KEY = "nexbank_local_card_settings";

const INITIAL_DEMO_CARD = {
  id: "CARD-8801",
  _id: "CARD-8801",
  cardNumber: "4501 8820 9104 9104",
  cardHolder: "Demo Customer",
  nickname: "Primary Virtual Card",
  expiryDate: "08/29",
  cvv: "842",
  cardType: "Visa Infinite Virtual",
  isVirtual: true,
  isPrimary: true,
  status: "Active",
  isFrozen: false,
  monthlyLimit: 50000,
  limits: {
    atmLimit: 25000,
    posLimit: 50000,
    onlineLimit: 75000,
    contactlessLimit: 5000,
    dailyLimit: 100000
  },
  channels: {
    onlineTransactionsEnabled: true,
    contactlessEnabled: true,
    atmWithdrawalsEnabled: true,
    posTransactionsEnabled: true,
    internationalEnabled: false
  },
  contactlessEnabled: true,
  internationalEnabled: false,
  onlineTransactionsEnabled: true,
  security: {
    isBlocked: false,
    blockReason: null,
    blockedAt: null,
    reports: []
  }
};

function getLocalCard() {
  const saved = getStorageItem(LOCAL_CARD_KEY);
  if (saved && typeof saved === "object") {
    return { ...INITIAL_DEMO_CARD, ...saved };
  }
  setStorageItem(LOCAL_CARD_KEY, INITIAL_DEMO_CARD);
  return INITIAL_DEMO_CARD;
}

function saveLocalCard(card) {
  setStorageItem(LOCAL_CARD_KEY, card);
}

/**
 * Fetch all cards for customer
 */
export async function fetchCards() {
  try {
    const token = getAuthToken();
    const headers = { Accept: "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch("http://localhost:5000/api/cards", { headers });
    if (res.ok) {
      const data = await res.json();
      return {
        card: data.data,
        cards: Array.isArray(data.cards) ? data.cards : [data.data],
        source: data.source || "Express Backend"
      };
    }
  } catch (err) {
    console.warn("Backend card API unreachable, using local fallback:", err.message);
  }

  const local = getLocalCard();
  return {
    card: local,
    cards: [local],
    source: "Resilient Demo Storage (Offline)"
  };
}

/**
 * Fetch primary card (backward compatibility)
 */
export async function fetchCard() {
  const res = await fetchCards();
  return { card: res.card, source: res.source };
}

/**
 * Issue a new virtual or physical debit card
 */
export async function issueCard(payload) {
  try {
    const token = getAuthToken();
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json"
    };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch("http://localhost:5000/api/cards", {
      method: "POST",
      headers,
      body: JSON.stringify(payload)
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || "Failed to issue new card.");
    }
    return data.data;
  } catch (err) {
    console.warn("Card issuance offline fallback:", err.message);
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    return {
      id: `CARD-${Date.now().toString().slice(-4)}`,
      cardNumber: `4501 8820 ${Math.floor(1000 + Math.random() * 9000)} ${randomSuffix}`,
      cardHolder: "Demo Customer",
      nickname: payload.nickname || "Secondary Virtual Card",
      expiryDate: "12/30",
      cvv: "591",
      cardType: payload.cardType || "Visa Infinite Virtual",
      status: "Active",
      isFrozen: false,
      limits: { atmLimit: 25000, posLimit: 50000, onlineLimit: 75000, contactlessLimit: 5000, dailyLimit: 100000 },
      channels: { onlineTransactionsEnabled: true, contactlessEnabled: true, atmWithdrawalsEnabled: true, posTransactionsEnabled: true, internationalEnabled: false }
    };
  }
}

/**
 * Update card settings (freeze toggle, limit, contactless, etc. for backward compatibility)
 */
export async function updateCardSettings(settings, cardId = null) {
  try {
    const token = getAuthToken();
    const headers = {
      "Content-Type": "application/json",
      Accept: "application/json"
    };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const endpoint = cardId
      ? `http://localhost:5000/api/cards/${cardId}/controls`
      : "http://localhost:5000/api/cards/settings";

    const res = await fetch(endpoint, {
      method: "PATCH",
      headers,
      body: JSON.stringify(settings)
    });

    if (res.ok) {
      const data = await res.json();
      return data.data;
    }
  } catch (err) {
    console.warn("Backend offline, saving card settings locally:", err.message);
  }

  const local = getLocalCard();
  const updated = { ...local, ...settings };
  saveLocalCard(updated);
  return updated;
}

/**
 * Toggle freeze / unfreeze status for a specific card
 */
export async function toggleCardFreeze(cardId) {
  const token = getAuthToken();
  const headers = { Accept: "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`http://localhost:5000/api/cards/${cardId}/freeze`, {
    method: "POST",
    headers
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to toggle card freeze.");
  return data.data;
}

/**
 * Permanently block card
 */
export async function blockCardPermanently(cardId, reason = "Customer Request") {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`http://localhost:5000/api/cards/${cardId}/block`, {
    method: "POST",
    headers,
    body: JSON.stringify({ reason, confirmation: true })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to permanently block card.");
  return data.data;
}

/**
 * Report card security incident (Lost, Stolen, Suspicious Activity)
 */
export async function reportCardSecurity(cardId, payload) {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`http://localhost:5000/api/cards/${cardId}/report-security`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || "Failed to file card security report.");
  return data.data;
}

/**
 * Simulate card transaction to test limits and channel enforcement
 */
export async function simulateCardTransaction(cardId, payload) {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json"
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`http://localhost:5000/api/cards/${cardId}/simulate-transaction`, {
    method: "POST",
    headers,
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || "Transaction declined.");
  }
  return data;
}

/**
 * Fetch transaction history specifically associated with this card
 */
export async function fetchCardTransactions(cardId) {
  try {
    const token = getAuthToken();
    const headers = { Accept: "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const res = await fetch(`http://localhost:5000/api/cards/${cardId}/transactions`, { headers });
    if (res.ok) {
      const data = await res.json();
      return data.data || [];
    }
  } catch (err) {
    console.warn("Failed to fetch card transactions:", err.message);
  }
  return [];
}

/**
 * Returns realistic demo activity specifically tied to the virtual card
 */
export function getDemoCardActivity() {
  return [
    {
      id: "CA-1",
      merchant: "Amazon Cloud Services",
      date: "Today, 10:14 AM",
      amount: "₹1,499.00",
      status: "Completed",
      type: "online"
    },
    {
      id: "CA-2",
      merchant: "Starbucks Reserve",
      date: "Yesterday, 04:22 PM",
      amount: "₹450.00",
      status: "Completed",
      type: "contactless"
    },
    {
      id: "CA-3",
      merchant: "Netflix India Subscription",
      date: "28 Oct 2026",
      amount: "₹649.00",
      status: "Completed",
      type: "online"
    }
  ];
}
