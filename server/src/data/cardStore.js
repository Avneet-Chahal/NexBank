/**
 * NexBank – In-Memory Virtual Card Store (Development / Fallback Mode)
 */

let cards = [
  {
    id: "CARD-8801",
    _id: "66f1a8c90123456789abcdef",
    userId: "NX-8801",
    user: "NX-8801",
    accountNumber: "NB8577145",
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
    },
    academicDisclaimer: "Simulated debit card for educational and prototyping purposes only.",
    createdAt: "2024-01-15T08:30:00.000Z"
  }
];

export function getUserCards(userId) {
  let userCards = cards.filter((c) => c.userId === userId || c.user === userId);
  if (userCards.length === 0) {
    const defaultCard = getUserCard(userId);
    return [defaultCard];
  }
  return userCards;
}

export function getUserCard(userId, userName = "Demo Customer", cardId = null) {
  let card = null;
  if (cardId) {
    card = cards.find(
      (c) => (c.id === cardId || c._id === cardId) && (c.userId === userId || c.user === userId)
    );
  }
  if (!card) {
    card = cards.find((c) => c.userId === userId || c.user === userId);
  }

  if (!card) {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    const newId = `CARD-${Date.now().toString().slice(-4)}`;
    card = {
      id: newId,
      _id: newId,
      userId,
      user: userId,
      accountNumber: "NB8577145",
      cardNumber: `4501 8820 9104 ${randomSuffix}`,
      cardHolder: userName,
      nickname: "Primary Virtual Card",
      expiryDate: "08/29",
      cvv: String(Math.floor(100 + Math.random() * 900)),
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
      },
      academicDisclaimer: "Simulated debit card for educational and prototyping purposes only.",
      createdAt: new Date().toISOString()
    };
    cards.push(card);
  }
  return card;
}

export function createInMemoryCard(userId, userName, cardData = {}) {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const newId = `CARD-${Date.now().toString().slice(-4)}`;
  const newCard = {
    id: newId,
    _id: newId,
    userId,
    user: userId,
    accountNumber: cardData.accountNumber || "NB8577145",
    cardNumber: cardData.cardNumber || `4501 8820 ${Math.floor(1000 + Math.random() * 9000)} ${randomSuffix}`,
    cardHolder: userName,
    nickname: cardData.nickname || "Secondary Virtual Card",
    expiryDate: cardData.expiryDate || "12/30",
    cvv: String(Math.floor(100 + Math.random() * 900)),
    cardType: cardData.cardType || "Mastercard Platinum Debit",
    isVirtual: cardData.isVirtual !== undefined ? Boolean(cardData.isVirtual) : true,
    isPrimary: false,
    status: "Active",
    isFrozen: false,
    monthlyLimit: cardData.monthlyLimit || 50000,
    limits: {
      atmLimit: cardData.limits?.atmLimit || 25000,
      posLimit: cardData.limits?.posLimit || 50000,
      onlineLimit: cardData.limits?.onlineLimit || 75000,
      contactlessLimit: cardData.limits?.contactlessLimit || 5000,
      dailyLimit: cardData.limits?.dailyLimit || 100000
    },
    channels: {
      onlineTransactionsEnabled: cardData.channels?.onlineTransactionsEnabled !== false,
      contactlessEnabled: cardData.channels?.contactlessEnabled !== false,
      atmWithdrawalsEnabled: cardData.channels?.atmWithdrawalsEnabled !== false,
      posTransactionsEnabled: cardData.channels?.posTransactionsEnabled !== false,
      internationalEnabled: Boolean(cardData.channels?.internationalEnabled)
    },
    contactlessEnabled: cardData.channels?.contactlessEnabled !== false,
    internationalEnabled: Boolean(cardData.channels?.internationalEnabled),
    onlineTransactionsEnabled: cardData.channels?.onlineTransactionsEnabled !== false,
    security: {
      isBlocked: false,
      blockReason: null,
      blockedAt: null,
      reports: []
    },
    academicDisclaimer: "Simulated debit card for educational and prototyping purposes only.",
    createdAt: new Date().toISOString()
  };
  cards.push(newCard);
  return newCard;
}

export function updateCardSettings(userId, settings = {}, cardId = null) {
  const card = getUserCard(userId, "Demo Customer", cardId);
  if (!card) return null;

  if (settings.isFrozen !== undefined) {
    card.isFrozen = Boolean(settings.isFrozen);
    card.status = card.isFrozen ? "Frozen" : "Active";
  }
  if (settings.monthlyLimit !== undefined) card.monthlyLimit = Number(settings.monthlyLimit);
  if (settings.contactlessEnabled !== undefined) {
    card.contactlessEnabled = Boolean(settings.contactlessEnabled);
    if (!card.channels) card.channels = {};
    card.channels.contactlessEnabled = Boolean(settings.contactlessEnabled);
  }
  if (settings.internationalEnabled !== undefined) {
    card.internationalEnabled = Boolean(settings.internationalEnabled);
    if (!card.channels) card.channels = {};
    card.channels.internationalEnabled = Boolean(settings.internationalEnabled);
  }
  if (settings.onlineTransactionsEnabled !== undefined) {
    card.onlineTransactionsEnabled = Boolean(settings.onlineTransactionsEnabled);
    if (!card.channels) card.channels = {};
    card.channels.onlineTransactionsEnabled = Boolean(settings.onlineTransactionsEnabled);
  }
  if (settings.limits) {
    card.limits = { ...card.limits, ...settings.limits };
  }
  if (settings.channels) {
    card.channels = { ...card.channels, ...settings.channels };
    if (settings.channels.contactlessEnabled !== undefined) card.contactlessEnabled = settings.channels.contactlessEnabled;
    if (settings.channels.onlineTransactionsEnabled !== undefined) card.onlineTransactionsEnabled = settings.channels.onlineTransactionsEnabled;
    if (settings.channels.internationalEnabled !== undefined) card.internationalEnabled = settings.channels.internationalEnabled;
  }
  if (settings.nickname) {
    card.nickname = settings.nickname;
  }
  if (settings.status) {
    card.status = settings.status;
    card.isFrozen = settings.status === "Frozen";
  }

  return card;
}
