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

  // Split on CRLF or LF while retaining source line numbers for row validation errors.
  const lines = cleanText.split(/\r?\n/);
  const rows = [];

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex].trim();
    if (!line || line.startsWith("#")) continue; // Skip blanks and comments
    const cols = parseCsvLine(line);
    if (cols.some((c) => c.length > 0)) {
      Object.defineProperty(cols, "sourceLineNumber", {
        value: lineIndex + 1,
        enumerable: false
      });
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
  if (amountStr === null || amountStr === undefined) return null;
  if (typeof amountStr === "number") return Number.isFinite(amountStr) ? amountStr : null;

  let clean = String(amountStr).trim();
  if (!clean || clean === "-" || clean === "--" || ["NA", "N/A"].includes(clean.toUpperCase())) return null;

  const isParentheticalNegative = clean.startsWith("(") && clean.endsWith(")");
  if (isParentheticalNegative) clean = clean.slice(1, -1).trim();

  clean = clean.replace(/₹|INR|Rs\.?/gi, "").replace(/[,\s"']/g, "");
  if (!/^[+-]?\d+(?:\.\d+)?$/.test(clean)) return null;

  const amount = Number(clean);
  if (!Number.isFinite(amount)) return null;
  return isParentheticalNegative ? -Math.abs(amount) : amount;
}

/**
 * Parse multiple date formats common in Indian banking CSVs
 * Supports: DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, DD-MMM-YYYY
 */
export function parseFlexibleDate(dateStr) {
  if (dateStr === null || dateStr === undefined || dateStr === "") return null;
  if (typeof dateStr === "number" || /^\d+(?:\.\d+)?$/.test(String(dateStr).trim())) {
    const serial = Number(dateStr);
    if (Number.isFinite(serial) && serial >= 1 && serial <= 2958465) {
      const excelEpoch = Date.UTC(1899, 11, 30);
      const excelDate = new Date(excelEpoch + serial * 24 * 60 * 60 * 1000);
      return Number.isNaN(excelDate.getTime()) ? null : excelDate;
    }
  }

  const str = String(dateStr).trim();

  // ISO calendar dates are validated before constructing a Date to reject rollover dates.
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})(?:$|T|\s)/.exec(str);
  if (isoDate) {
    const year = Number(isoDate[1]);
    const month = Number(isoDate[2]);
    const day = Number(isoDate[3]);
    const calendarDate = new Date(Date.UTC(year, month - 1, day));
    if (
      month < 1 ||
      month > 12 ||
      calendarDate.getUTCFullYear() !== year ||
      calendarDate.getUTCMonth() !== month - 1 ||
      calendarDate.getUTCDate() !== day
    ) return null;

    if (str.length === 10) return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    const timestamp = new Date(str);
    return Number.isNaN(timestamp.getTime()) ? null : timestamp;
  }

  // Indian standard DD/MM/YYYY or DD-MM-YYYY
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
      if (
        !isNaN(d.getTime()) &&
        d.getUTCFullYear() === year &&
        d.getUTCMonth() === month - 1 &&
        d.getUTCDate() === day
      ) return d;
    }
  }

  // Textual month formats such as 15-Aug-2026.
  const fallback = new Date(str);
  if (!Number.isNaN(fallback.getTime()) && !/^\d+$/.test(str)) return fallback;

  return null;
}

/**
 * Auto-detect column headers based on common Indian bank CSV exports.
 */
export function autoDetectColumnMapping(headers) {
  const normalized = headers.map((h) => String(h).replace(/\s+/g, " ").trim().toLowerCase());

  const mapping = {
    date: -1,
    description: -1,
    debit: -1,
    credit: -1,
    amount: -1,
    type: -1,
    balance: -1,
    refNumber: -1,
    category: -1,
    paymentMethod: -1
  };

  const patterns = {
    date: [/^(?:txn|transaction|trans|tran|value)?\s*date$/, /value\s*date/],
    description: [/narration/, /description/, /particulars/, /remarks/, /details/, /title/, /merchant/],
    debit: [/withdrawal.*amt/, /withdrawal/, /debit.*amt/, /^debit$/, /\bdr\b/, /dr.*amt/],
    credit: [/deposit.*amt/, /deposit/, /credit.*amt/, /^credit$/, /\bcr\b/, /cr.*amt/],
    amount: [/^(?:(?:txn|transaction|trans)\s*)?amount(?:\s*\([^)]*\)|\s+in\s+\w+)?$/],
    type: [/^(?:transaction\s*)?type$/, /cr\s*\/\s*dr/, /dr\s*\/\s*cr/],
    balance: [/closing.*bal/, /^balance$/, /\bbal\b/],
    refNumber: [/chq.*ref/, /ref(?:erence)?\s*(?:no|number)?/, /cheque.*no/, /chqno/, /\butr\b/, /transaction\s*id/],
    category: [/^category$/, /transaction\s*category/],
    paymentMethod: [/payment\s*method/, /transaction\s*mode/, /^mode$/, /^channel$/]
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

export function findStatementTable(rows) {
  for (let headerIndex = 0; headerIndex < rows.length; headerIndex++) {
    const headers = rows[headerIndex];
    const mapping = autoDetectColumnMapping(headers);
    const hasAmount = mapping.amount !== -1 || mapping.debit !== -1 || mapping.credit !== -1;
    if (mapping.date !== -1 && (mapping.description !== -1 || hasAmount)) {
      return {
        headerIndex,
        headers,
        dataRows: rows.slice(headerIndex + 1),
        firstDataLineNumber: Number.isInteger(headers.sourceLineNumber)
          ? headers.sourceLineNumber + 1
          : headerIndex + 2,
        mapping
      };
    }
  }
  return null;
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
export function parseAndNormalizeTransactions({
  rows,
  mapping,
  accountNumber,
  existingFingerprints = new Set(),
  existingReferences = new Set(),
  firstRowNumber = 2
}) {
  const validTransactions = [];
  const invalidRows = [];
  let duplicateCount = 0;
  let totalDebit = 0;
  let totalCredit = 0;

  const seenFingerprintsInBatch = new Set();
  const seenReferencesInBatch = new Set();
  const columnIndex = (key) => Number.isInteger(mapping[key]) ? mapping[key] : -1;
  const cell = (row, key) => {
    const index = columnIndex(key);
    return index >= 0 ? row[index] : null;
  };
  const hasValue = (value) => value !== null && value !== undefined && String(value).trim() !== "";
  const hasAmountValue = (value) =>
    hasValue(value) && !["-", "--", "NA", "N/A"].includes(String(value).trim().toUpperCase());

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const rowIndex = Number.isInteger(row?.sourceLineNumber)
      ? row.sourceLineNumber
      : firstRowNumber + i;

    // Skip empty lines
    if (!row || row.length === 0 || row.every((c) => !c || c.trim().length === 0)) {
      continue;
    }

    const rawDate = cell(row, "date");
    const rawDesc = cell(row, "description");
    const rawDebit = cell(row, "debit");
    const rawCredit = cell(row, "credit");
    const rawAmount = cell(row, "amount");
    const rawType = cell(row, "type");
    const rawBalance = cell(row, "balance");
    const rawReference = cell(row, "refNumber");
    const rawCategory = cell(row, "category");
    const rawPaymentMethod = cell(row, "paymentMethod");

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

    if (!hasValue(rawDesc)) {
      invalidRows.push({
        rowIndex,
        rawRow: row,
        reason: "Description or title is blank"
      });
      continue;
    }

    let type;
    let amount;
    const hasDebitColumn = columnIndex("debit") >= 0;
    const hasCreditColumn = columnIndex("credit") >= 0;
    const debitAmount = hasAmountValue(rawDebit) ? parseIndianAmount(rawDebit) : null;
    const creditAmount = hasAmountValue(rawCredit) ? parseIndianAmount(rawCredit) : null;

    if ((hasAmountValue(rawDebit) && debitAmount === null) || (hasAmountValue(rawCredit) && creditAmount === null)) {
      invalidRows.push({
        rowIndex,
        rawRow: row,
        reason: "Debit or credit amount is not a valid number"
      });
      continue;
    }

    if (debitAmount !== null && creditAmount !== null && debitAmount !== 0 && creditAmount !== 0) {
      invalidRows.push({
        rowIndex,
        rawRow: row,
        reason: "Both debit and credit amounts are present"
      });
      continue;
    }

    if ((debitAmount !== null && debitAmount !== 0) || (creditAmount !== null && creditAmount !== 0)) {
      if (debitAmount !== null && debitAmount !== 0) {
        type = "debit";
        amount = Math.abs(debitAmount);
      } else {
        type = "credit";
        amount = Math.abs(creditAmount);
      }
    } else if (columnIndex("amount") >= 0) {
      const signedAmount = hasValue(rawAmount) ? parseIndianAmount(rawAmount) : null;
      if (signedAmount === null) {
        invalidRows.push({
          rowIndex,
          rawRow: row,
          reason: hasValue(rawAmount)
            ? `Invalid amount value: "${rawAmount}"`
            : "Amount is blank"
        });
        continue;
      }
      type = signedAmount < 0 ? "debit" : "credit";
      amount = Math.abs(signedAmount);
    } else if (hasDebitColumn || hasCreditColumn) {
      invalidRows.push({
        rowIndex,
        rawRow: row,
        reason: "Debit and credit amount cells are blank"
      });
      continue;
    } else {
      invalidRows.push({
        rowIndex,
        rawRow: row,
        reason: "No debit, credit, or signed amount is mapped"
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

    const description = String(rawDesc).trim();
    const rawTypeLabel = String(rawType || "").trim();
    const classificationText = `${rawTypeLabel} ${rawCategory || ""}`.toLowerCase();
    const allocationType = /savings?\s*(?:goal)?\s*allocation|goal\s*(?:allocation|contribution)|savings\s*goal\s*allocation/.test(classificationText)
      ? "savings_goal"
      : undefined;
    const channel = /transfer/.test(classificationText) ? "Transfer" : "Online";
    const generatedCategory = categorizeTransaction(description, type);
    const category = hasValue(rawCategory)
      ? String(rawCategory).trim().slice(0, 50)
      : generatedCategory.category;
    const subcategory = generatedCategory.subcategory;
    const merchant = extractMerchant(description);
    const balanceAfter = hasValue(rawBalance) ? parseIndianAmount(rawBalance) : null;
    if (hasValue(rawBalance) && balanceAfter === null) {
      invalidRows.push({
        rowIndex,
        rawRow: row,
        reason: `Invalid balance value: "${rawBalance}"`
      });
      continue;
    }
    const reference = hasValue(rawReference) ? String(rawReference).trim() : "";

    // Duplicate check
    const fingerprint = generateTransactionFingerprint({
      accountNumber,
      date: parsedDate,
      amount,
      type,
      description
    });

    const referenceKey = reference.toLowerCase();
    let isDuplicate = false;
    let duplicateReason = "";

    if (referenceKey) {
      if (existingReferences.has(referenceKey)) {
        isDuplicate = true;
        duplicateReason = "Reference already exists in NexBank ledger";
      } else if (seenReferencesInBatch.has(referenceKey)) {
        isDuplicate = true;
        duplicateReason = "Duplicate reference within this CSV";
      }
    } else if (existingFingerprints.has(fingerprint)) {
      isDuplicate = true;
      duplicateReason = "Matching transaction already in NexBank ledger";
    } else if (seenFingerprintsInBatch.has(fingerprint)) {
      isDuplicate = true;
      duplicateReason = "Duplicate entry within this CSV";
    }

    if (isDuplicate) {
      duplicateCount++;
    } else {
      seenFingerprintsInBatch.add(fingerprint);
    }
    if (referenceKey) seenReferencesInBatch.add(referenceKey);

    if (!isDuplicate) {
      if (type === "debit") {
        totalDebit += amount;
      } else {
        totalCredit += amount;
      }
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
      reference: reference || null,
      paymentMethod: hasValue(rawPaymentMethod) ? String(rawPaymentMethod).trim() : "",
      transactionClassification: rawTypeLabel,
      channel,
      allocationType,
      balanceAfter,
      fingerprint,
      isDuplicate,
      duplicateReason,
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
  findStatementTable,
  categorizeTransaction,
  extractMerchant,
  generateTransactionFingerprint,
  parseAndNormalizeTransactions
};
