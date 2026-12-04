import crypto from "crypto";

/**
 * NexBank Phase 7 Statement Parser & Financial Categorization Engine
 * 
 * Provides:
 * - RFC 4180 compliant CSV tokenizer
 * - Indian number & date normalization
 * - Column header auto-detection & custom mapping
 * - Deterministic expense & income categorization
 * - Merchant identification from Indian bank narrations
 * - Duplicate transaction fingerprinting
 */

// Section 5 Standard Financial Categories
export const FINANCIAL_CATEGORIES = [
  "Food",
  "Shopping",
  "Transport",
  "Education",
  "Healthcare",
  "Utilities",
  "Entertainment",
  "Travel",
  "Subscriptions",
  "Salary",
  "Transfers",
  "Other"
];

// Deterministic categorization rules (Academic / Engineering regex rules)
const CATEGORY_RULES = [
  {
    category: "Food",
    patterns: [
      /\b(swiggy|zomato|starbucks|mcdonald|domino|kfc|pizza|burger|cafe|coffee|restaurant|bistro|bakery|diner|eatery|food|canteen|barbeque|bbq)\b/i,
      /\b(grocer|blinkit|zepto|bigbasket|instamart|supermarket|dmart|spencer|nature.*basket|ration|vegetable|fruit)\b/i
    ]
  },
  {
    category: "Shopping",
    patterns: [
      /\b(amazon|flipkart|myntra|ajio|zara|h&m|uniqlo|nykaa|tatacliq|shoppers.*stop|pantaloons|lifestyle|retail|store|mall|clothing|apparel|footwear)\b/i,
      /\b(croma|reliance.*digital|vijay.*sales|electronics|gadget|apple.*store)\b/i
    ]
  },
  {
    category: "Transport",
    patterns: [
      /\b(uber|ola|rapido|blusmart|taxi|cab|auto|metro|dmrc|bmrc|rail|irctc|train)\b/i,
      /\b(fuel|petrol|diesel|cng|indian.*oil|iocl|bpcl|hpcl|shell|gas.*station|parking|fastag|toll)\b/i
    ]
  },
  {
    category: "Education",
    patterns: [
      /\b(school|college|university|tuition|academy|institute|coursera|udemy|edx|upgrad|simplilearn|books|textbook|exam|fee|library|stationery)\b/i
    ]
  },
  {
    category: "Healthcare",
    patterns: [
      /\b(apollo|medplus|pharmeasy|1mg|netmeds|pharmacy|chemist|drug|hospital|clinic|doctor|dentist|pathology|diagnostic|lab|health|medicals)\b/i
    ]
  },
  {
    category: "Utilities",
    patterns: [
      /\b(electricity|power|bescom|tata.*power|adani.*electricity|water|jal|sewerage|gas.*bill|igl|mahanagar|cylinder|lpg)\b/i,
      /\b(broadband|wifi|airtel|jio|vodafone|vi|bsnl|dth|tata.*play|dish.*tv|maintenance|society)\b/i
    ]
  },
  {
    category: "Entertainment",
    patterns: [
      /\b(bookmyshow|pvr|inox|cinepolis|cinema|movie|theatre|concert|event|gaming|steam|playstation|xbox|nintendo|pubg)\b/i
    ]
  },
  {
    category: "Travel",
    patterns: [
      /\b(makemytrip|goibibo|cleartrip|yatra|easemytrip|booking\.com|agoda|airbnb|hotel|resort|lodge|indigo|air.*india|vistara|spicejet|flight|airline)\b/i
    ]
  },
  {
    category: "Subscriptions",
    patterns: [
      /\b(netflix|prime.*video|hotstar|disney|spotify|apple.*music|youtube.*premium|audible|medium|nyt|adobe|google.*one|icloud|saas|patreon)\b/i
    ]
  },
  {
    category: "Salary",
    patterns: [
      /\b(salary|payroll|wages|stipend|consulting.*fee|direct.*dep|bonus|reimbursement|employer|payout)\b/i
    ]
  },
  {
    category: "Transfers",
    patterns: [
      /\b(neft|rtgs|imps|upi|fund.*transfer|self.*transfer|p2p|transfer.*to|transfer.*from|sent.*to|received.*from)\b/i
    ]
  }
];

/**
 * Tokenize a CSV line according to RFC 4180
 * Handles quotes, escaped quotes (""), and commas within quotes
 */
export function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++; // skip escaped quote
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  result.push(current.trim());
  return result;
}

/**
 * Parse full raw CSV text into array of rows
 */
export function parseCsvText(rawText) {
  if (!rawText || typeof rawText !== "string") return [];

  // Strip UTF-8 Byte Order Mark (BOM) if present
  let cleanText = rawText;
  if (cleanText.charCodeAt(0) === 0xfeff) {
    cleanText = cleanText.slice(1);
  }

  // Split on CRLF or LF
  const lines = cleanText.split(/\r?\n/).map((l) => l.trim());
  const rows = [];

  for (const line of lines) {
    if (!line || line.startsWith("#")) continue; // Skip blanks and comments
    const cols = parseCsvLine(line);
    if (cols.some((c) => c.length > 0)) {
      rows.push(cols);
    }
  }

  return rows;
}

/**
 * Normalizes Indian currency strings into standard floating point numbers
 * Examples: "1,25,000.50", "Rs. 450.00", "₹1,200", "(500.00)"
 */
export function parseIndianAmount(amountStr) {
  if (amountStr === null || amountStr === undefined) return 0;
  if (typeof amountStr === "number") return Math.abs(amountStr);

  let clean = String(amountStr).trim();
  if (!clean || clean === "-" || clean === "--" || clean === "NA") return 0;

  // Check for parenthetical negative (500.00)
  const isNegative = clean.startsWith("(") && clean.endsWith(")");

  // Strip currency symbols (₹, Rs, INR), quotes, commas, and whitespace - preserve decimal point
  clean = clean.replace(/[₹\s,INR"']/gi, "");
  clean = clean.replace(/rs\.?/gi, "");
  if (isNegative) {
    clean = clean.replace(/[()]/g, "");
  }

  const num = parseFloat(clean);
  if (isNaN(num)) return 0;
  return Math.abs(num);
}

/**
 * Parse multiple date formats common in Indian banking CSVs
 * Supports: DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, DD-MMM-YYYY
 */
export function parseFlexibleDate(dateStr) {
  if (!dateStr) return null;
  const str = String(dateStr).trim();

  // 1. ISO format: YYYY-MM-DD
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(str)) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) return d;
  }

  // 2. Indian standard DD/MM/YYYY or DD-MM-YYYY
  const parts = str.split(/[/.-]/);
  if (parts.length === 3) {
    let day = parseInt(parts[0], 10);
    let month = parts[1];
    let year = parseInt(parts[2], 10);

    // If month is text (e.g. 15-Aug-2026)
    const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
    const monthIdx = monthNames.indexOf(String(month).toLowerCase().slice(0, 3));
    if (monthIdx !== -1) {
      month = monthIdx + 1;
    } else {
      month = parseInt(month, 10);
    }

    // 2-digit year support
    if (year < 100) {
      year += year < 70 ? 2000 : 1900;
    }

    if (!isNaN(day) && !isNaN(month) && !isNaN(year) && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
      if (!isNaN(d.getTime())) return d;
    }
  }

  // 3. Fallback to Date.parse
  const fallback = new Date(str);
  if (!isNaN(fallback.getTime())) return fallback;

  return null;
}

/**
 * Auto-detect column headers based on common Indian bank CSV exports
 */
export function autoDetectColumnMapping(headers) {
  const normalized = headers.map((h) => String(h).trim().toLowerCase());

  const mapping = {
    date: -1,
    description: -1,
    debit: -1,
    credit: -1,
    amount: -1,
    type: -1,
    balance: -1,
    refNumber: -1
  };

  const patterns = {
    date: [/date/i, /txn.*date/i, /tran.*date/i, /value.*date/i],
    description: [/narration/i, /description/i, /particulars/i, /remarks/i, /details/i, /title/i],
    debit: [/withdrawal.*amt/i, /withdrawal/i, /debit.*amt/i, /debit/i, /\bdr\b/i, /dr.*amt/i],
    credit: [/deposit.*amt/i, /deposit/i, /credit.*amt/i, /credit/i, /\bcr\b/i, /cr.*amt/i],
    amount: [/^amount$/i, /txn.*amount/i, /trans.*amount/i],
    type: [/^type$/i, /cr.*dr/i, /dr.*cr/i],
    balance: [/closing.*bal/i, /balance/i, /\bbal\b/i],
    refNumber: [/chq.*ref/i, /ref.*no/i, /reference/i, /cheque.*no/i, /chqno/i, /utr/i]
  };

  for (let colIdx = 0; colIdx < normalized.length; colIdx++) {
    const colName = normalized[colIdx];

    for (const [key, regexList] of Object.entries(patterns)) {
      if (mapping[key] === -1 && regexList.some((rgx) => rgx.test(colName))) {
        mapping[key] = colIdx;
        break;
      }
    }
  }

  return mapping;
}

/**
 * Deterministically categorize transaction based on narration/description
 */
export function categorizeTransaction(description = "", type = "expense") {
  const text = String(description).toLowerCase().trim();

  // If transaction is incoming/credit, prioritize Salary if matching, else Transfers or Income
  if (type === "income") {
    if (/\b(salary|payroll|wages|stipend|consulting|payout|employer)\b/i.test(text)) {
      return { category: "Salary", subcategory: "Direct Deposit" };
    }
    if (/\b(refund|cashback|reward)\b/i.test(text)) {
      return { category: "Other", subcategory: "Refund/Cashback" };
    }
    if (/\b(interest|dividend)\b/i.test(text)) {
      return { category: "Other", subcategory: "Interest" };
    }
    return { category: "Transfers", subcategory: "Inbound Transfer" };
  }

  // For expense / debit transactions
  for (const rule of CATEGORY_RULES) {
    for (const pattern of rule.patterns) {
      if (pattern.test(text)) {
        return { category: rule.category, subcategory: "General" };
      }
    }
  }

  return { category: "Other", subcategory: "Miscellaneous" };
}

/**
 * Extract likely merchant name from Indian bank narration strings
 * Example: "UPI/SWIGGY/42019827/Order" -> "Swiggy"
 * Example: "POS 4501XXXXXXXX9104 AMAZON PAY" -> "Amazon Pay"
 */
export function extractMerchant(description = "") {
  if (!description) return "";

  const text = String(description).trim();

  // Known merchant regex
  const knownMerchants = [
    { name: "Swiggy", regex: /swiggy/i },
    { name: "Zomato", regex: /zomato/i },
    { name: "Amazon", regex: /amazon/i },
    { name: "Flipkart", regex: /flipkart/i },
    { name: "Uber", regex: /uber/i },
    { name: "Ola", regex: /ola/i },
    { name: "Rapido", regex: /rapido/i },
    { name: "Netflix", regex: /netflix/i },
    { name: "Spotify", regex: /spotify/i },
    { name: "Blinkit", regex: /blinkit/i },
    { name: "Zepto", regex: /zepto/i },
    { name: "BigBasket", regex: /bigbasket/i },
    { name: "Airtel", regex: /airtel/i },
    { name: "Jio", regex: /jio/i },
    { name: "BookMyShow", regex: /bookmyshow/i },
    { name: "IRCTC", regex: /irctc/i },
    { name: "MakeMyTrip", regex: /makemytrip/i },
    { name: "Starbucks", regex: /starbucks/i },
    { name: "McDonalds", regex: /mcdonald/i },
    { name: "Dominos", regex: /domino/i }
  ];

  for (const m of knownMerchants) {
    if (m.regex.test(text)) {
      return m.name;
    }
  }

  // Strip prefixes like "UPI/", "POS ", "NEFT-"
  let clean = text.replace(/^(upi|pos|neft|rtgs|imps|ach|atw)[/ -]+/i, "");
  const segments = clean.split(/[/ -]+/);
  if (segments[0] && segments[0].length >= 3 && !/^\d+$/.test(segments[0])) {
    return segments[0].charAt(0).toUpperCase() + segments[0].slice(1).toLowerCase();
  }

  return text.slice(0, 30);
}

/**
 * Generate a deterministic hash fingerprint for duplicate detection
 */
export function generateTransactionFingerprint({ accountNumber, date, amount, type, description }) {
  const dStr = date instanceof Date ? date.toISOString().slice(0, 10) : String(date).slice(0, 10);
  const amtStr = Number(amount || 0).toFixed(2);
  const descStr = String(description || "").toLowerCase().replace(/\s+/g, " ").trim();
  const rawKey = `${accountNumber || ""}|${dStr}|${amtStr}|${type}|${descStr}`;

  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

/**
 * Parse rows with resolved column mapping, validate rows, and prepare preview
 */
export function parseAndNormalizeTransactions({ rows, mapping, accountNumber, existingFingerprints = new Set() }) {
  const validTransactions = [];
  const invalidRows = [];
  let duplicateCount = 0;
  let totalDebit = 0;
  let totalCredit = 0;

  const seenFingerprintsInBatch = new Set();

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowIndex = i + 1; // 1-indexed

    // Skip empty lines
    if (!row || row.length === 0 || row.every((c) => !c || c.trim().length === 0)) {
      continue;
    }

    const rawDate = mapping.date !== -1 ? row[mapping.date] : null;
    const rawDesc = mapping.description !== -1 ? row[mapping.description] : `Transaction #${rowIndex}`;
    const rawDebit = mapping.debit !== -1 ? row[mapping.debit] : null;
    const rawCredit = mapping.credit !== -1 ? row[mapping.credit] : null;
    const rawAmount = mapping.amount !== -1 ? row[mapping.amount] : null;
    const rawType = mapping.type !== -1 ? row[mapping.type] : null;
    const rawBalance = mapping.balance !== -1 ? row[mapping.balance] : null;

    // Date validation
    const parsedDate = parseFlexibleDate(rawDate);
    if (!parsedDate) {
      invalidRows.push({
        rowIndex,
        rawRow: row,
        reason: `Invalid or unparseable date value: "${rawDate || ""}"`
      });
      continue;
    }

    // Determine type and amount
    let type = "debit";
    let amount = 0;

    const debitAmt = parseIndianAmount(rawDebit);
    const creditAmt = parseIndianAmount(rawCredit);

    if (debitAmt > 0 && creditAmt === 0) {
      type = "debit";
      amount = debitAmt;
    } else if (creditAmt > 0 && debitAmt === 0) {
      type = "credit";
      amount = creditAmt;
    } else if (rawAmount !== null) {
      amount = parseIndianAmount(rawAmount);
      if (rawType) {
        const typeStr = String(rawType).toLowerCase();
        if (typeStr.includes("cr") || typeStr.includes("credit") || typeStr.includes("dep")) {
          type = "credit";
        } else {
          type = "debit";
        }
      }
    } else {
      invalidRows.push({
        rowIndex,
        rawRow: row,
        reason: "Unable to determine debit/credit amount from row"
      });
      continue;
    }

    if (amount <= 0) {
      invalidRows.push({
        rowIndex,
        rawRow: row,
        reason: "Transaction amount must be greater than zero"
      });
      continue;
    }

    const description = String(rawDesc || "").trim() || "Imported Transaction";
    const { category, subcategory } = categorizeTransaction(description, type);
    const merchant = extractMerchant(description);
    const balanceAfter = rawBalance !== null ? parseIndianAmount(rawBalance) : null;

    // Duplicate check
    const fingerprint = generateTransactionFingerprint({
      accountNumber,
      date: parsedDate,
      amount,
      type,
      description
    });

    const isDuplicate = existingFingerprints.has(fingerprint) || seenFingerprintsInBatch.has(fingerprint);
    if (isDuplicate) {
      duplicateCount++;
    } else {
      seenFingerprintsInBatch.add(fingerprint);
    }

    if (type === "debit" || type === "expense") {
      totalDebit += amount;
    } else {
      totalCredit += amount;
    }

    validTransactions.push({
      rowIndex,
      date: parsedDate.toISOString(),
      displayDate: parsedDate.toISOString().slice(0, 10),
      description,
      title: description.slice(0, 60),
      merchant,
      amount: Math.round(amount * 100) / 100,
      type,
      category,
      subcategory,
      balanceAfter,
      fingerprint,
      isDuplicate,
      rawRow: row
    });
  }

  return {
    validTransactions,
    invalidRows,
    duplicateCount,
    totalDebit: Math.round(totalDebit * 100) / 100,
    totalCredit: Math.round(totalCredit * 100) / 100
  };
}

export default {
  FINANCIAL_CATEGORIES,
  parseCsvLine,
  parseCsvText,
  parseIndianAmount,
  parseFlexibleDate,
  autoDetectColumnMapping,
  categorizeTransaction,
  extractMerchant,
  generateTransactionFingerprint,
  parseAndNormalizeTransactions
};
