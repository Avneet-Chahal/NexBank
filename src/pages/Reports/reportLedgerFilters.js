import {
  isCreditTransaction,
  isDebitTransaction,
  isSavingsGoalAllocation,
  isTransferTransaction
} from "../../../shared/financialTransactionRules.js";

export const REPORT_LEDGER_PAGE_SIZE = 10;

export function paginateReportLedgerTransactions(
  transactions,
  page = 1,
  pageSize = REPORT_LEDGER_PAGE_SIZE
) {
  const pageCount = Math.max(1, Math.ceil(transactions.length / pageSize));
  const currentPage = Math.min(Math.max(1, page), pageCount);
  const start = (currentPage - 1) * pageSize;
  return {
    pageCount,
    currentPage,
    records: transactions.slice(start, start + pageSize)
  };
}

export function getReportLedgerCategory(transaction) {
  return String(transaction.category || "").trim() || "Uncategorized";
}

export function getReportLedgerPaymentMethod(transaction) {
  return String(transaction.paymentMethod || "").trim() || "Debit Card";
}

export function getReportLedgerType(transaction) {
  if (isTransferTransaction(transaction)) return "transfer";
  if (isSavingsGoalAllocation(transaction)) return "savings";
  if (isCreditTransaction(transaction)) return "income";
  if (isDebitTransaction(transaction)) return "expense";
  return "other";
}

function toLocalDateKey(value) {
  if (!value) return null;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDateRange(dateFilter, fromDate, toDate, now) {
  const today = toLocalDateKey(now);
  if (!today || dateFilter === "all") return { start: null, end: null };
  if (dateFilter === "custom") {
    if (!fromDate || !toDate || fromDate > toDate) return null;
    return { start: fromDate, end: toDate };
  }
  if (dateFilter === "thisMonth") {
    return { start: `${today.slice(0, 7)}-01`, end: today };
  }
  if (dateFilter === "last30Days" || dateFilter === "last90Days") {
    const days = dateFilter === "last30Days" ? 30 : 90;
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - (days - 1));
    return { start: toLocalDateKey(start), end: today };
  }
  return { start: null, end: null };
}

export function filterReportLedgerTransactions(
  transactions,
  {
    dateFilter = "all",
    fromDate = "",
    toDate = "",
    category = "all",
    transactionType = "all",
    paymentMethod = "all"
  } = {},
  now = new Date()
) {
  const range = getDateRange(dateFilter, fromDate, toDate, now);
  if (!range) return [];

  return transactions.filter((transaction) => {
    const rawDate = transaction.date || transaction.createdAt;
    const transactionDate = toLocalDateKey(rawDate);
    if ((range.start || range.end) && !transactionDate) return false;
    if (range.start && transactionDate < range.start) return false;
    if (range.end && transactionDate > range.end) return false;
    if (category !== "all" && getReportLedgerCategory(transaction) !== category) return false;
    if (paymentMethod !== "all" && getReportLedgerPaymentMethod(transaction) !== paymentMethod) return false;
    if (transactionType !== "all" && getReportLedgerType(transaction) !== transactionType) return false;
    return true;
  });
}
