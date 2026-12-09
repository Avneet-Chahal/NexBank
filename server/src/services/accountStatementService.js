import {
  isCreditTransaction,
  isDebitTransaction,
  isEligibleFinancialTransaction,
  isReversedTransaction
} from "../../../shared/financialTransactionRules.js";

function statementError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function parseDateBoundary(value, endOfDay = false) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw statementError("Statement dates must use YYYY-MM-DD format.");
  }

  const date = new Date(`${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw statementError("A statement date is invalid.");
  }
  return date;
}

function transactionBelongsToAccount(transaction, account) {
  if (!account) return true;

  const transactionAccountId = transaction.account?._id || transaction.account;
  if (transactionAccountId) {
    return String(transactionAccountId) === String(account._id);
  }

  if (transaction.accountNumber) {
    return transaction.accountNumber === account.accountNumber;
  }

  return Boolean(account.isPrimary);
}

function matchesType(transaction, type) {
  if (type === "credits") return isCreditTransaction(transaction);
  if (type === "debits") return isDebitTransaction(transaction);
  return true;
}

function matchesStatus(transaction, status) {
  if (status === "reversed") return isReversedTransaction(transaction);
  if (status === "completed") {
    return !isReversedTransaction(transaction) &&
      String(transaction.status || "Completed").toLowerCase() === "completed";
  }
  return true;
}

function sortNewestFirst(transactions) {
  return [...transactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

export function buildStatementView({
  accounts = [],
  transactions = [],
  accountId = "all",
  from = "",
  to = "",
  type = "all",
  status = "all",
  page = 1,
  limit = 10,
  includeAll = false
}) {
  const requestedType = String(type || "all").toLowerCase();
  const normalizedType = ["income", "credit"].includes(requestedType)
    ? "credits"
    : ["expense", "debit"].includes(requestedType)
    ? "debits"
    : requestedType;
  const normalizedStatus = String(status || "all").toLowerCase();
  if (!["all", "credits", "debits"].includes(normalizedType)) {
    throw statementError("Cashflow type must be all, credits, or debits.");
  }
  if (!["all", "completed", "reversed"].includes(normalizedStatus)) {
    throw statementError("Transaction status must be all, completed, or reversed.");
  }

  const fromDate = parseDateBoundary(String(from || ""));
  const toDate = parseDateBoundary(String(to || ""), true);
  if (fromDate && toDate && fromDate > toDate) {
    throw statementError("From date must be on or before To date.");
  }

  const selectedAccount = String(accountId || "all").toLowerCase() === "all"
    ? null
    : accounts.find((account) =>
        String(account._id) === String(accountId) ||
        String(account.accountNumber || "").toLowerCase() === String(accountId).toLowerCase()
      );
  if (String(accountId || "all").toLowerCase() !== "all" && !selectedAccount) {
    throw statementError("Account not found or access unauthorized.", 404);
  }

  const accountTransactions = transactions.filter((transaction) =>
    transactionBelongsToAccount(transaction, selectedAccount)
  );
  const rangedTransactions = accountTransactions.filter((transaction) => {
    if (!transaction.date) return false;
    const transactionDate = new Date(transaction.date);
    if (Number.isNaN(transactionDate.getTime())) return false;
    return (!fromDate || transactionDate >= fromDate) &&
      (!toDate || transactionDate <= toDate);
  });
  const filteredTransactions = sortNewestFirst(
    rangedTransactions.filter((transaction) =>
      matchesType(transaction, normalizedType) &&
      matchesStatus(transaction, normalizedStatus)
    )
  );

  const priorTransactions = fromDate
    ? accountTransactions.filter((transaction) => {
        const transactionDate = new Date(transaction.date);
        return !Number.isNaN(transactionDate.getTime()) &&
          transactionDate < fromDate &&
          isEligibleFinancialTransaction(transaction);
      })
    : [];
  const openingBase = selectedAccount
    ? Number(selectedAccount.balance || 0)
    : accounts.reduce((sum, account) => sum + Number(account.balance || 0), 0);
  const priorCredits = priorTransactions
    .filter(isCreditTransaction)
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  const priorDebits = priorTransactions
    .filter(isDebitTransaction)
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  const openingBalance = Math.max(0, openingBase + priorCredits - priorDebits);

  const eligibleTransactions = filteredTransactions.filter(isEligibleFinancialTransaction);
  const totalCredits = eligibleTransactions
    .filter(isCreditTransaction)
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  const totalDebits = eligibleTransactions
    .filter(isDebitTransaction)
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  const closingBalance = Math.max(0, openingBalance + totalCredits - totalDebits);

  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 10));
  const pageCount = Math.ceil(filteredTransactions.length / safeLimit) || 1;
  const pageTransactions = includeAll
    ? filteredTransactions
    : filteredTransactions.slice((safePage - 1) * safeLimit, safePage * safeLimit);

  return {
    account: selectedAccount,
    period: { from: from || "All Records", to: to || new Date().toISOString().slice(0, 10) },
    openingBalance,
    totalCredits,
    totalDebits,
    closingBalance,
    transactionCount: filteredTransactions.length,
    transactions: pageTransactions,
    filteredTransactions,
    pagination: {
      page: safePage,
      limit: includeAll ? filteredTransactions.length || safeLimit : safeLimit,
      total: filteredTransactions.length,
      totalPages: includeAll ? 1 : pageCount
    }
  };
}

function escapeCsvField(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export function createStatementCsv(transactions) {
  const rows = [[
    "Transaction ID",
    "Date",
    "Description",
    "Category",
    "Type",
    "Amount (INR)",
    "Status"
  ]];

  for (const transaction of transactions) {
    rows.push([
      transaction.transactionId || transaction.id || transaction._id,
      transaction.date ? new Date(transaction.date).toISOString().slice(0, 10) : "",
      transaction.title || "",
      transaction.category || "",
      transaction.type ? String(transaction.type).toUpperCase() : "EXPENSE",
      Number(transaction.amount || 0).toFixed(2),
      isReversedTransaction(transaction) ? "Reversed" : transaction.status || "Completed"
    ]);
  }

  return rows.map((row) => row.map(escapeCsvField).join(",")).join("\r\n") + "\r\n";
}
