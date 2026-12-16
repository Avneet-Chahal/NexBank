function normalizeTransactionLabel(value) {
  return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function isTransferTransaction(transaction = {}) {
  return normalizeTransactionLabel(transaction.type).includes("transfer") ||
    normalizeTransactionLabel(transaction.category).includes("transfer") ||
    normalizeTransactionLabel(transaction.channel).includes("transfer");
}

export function isInternalTransferTransaction(transaction = {}) {
  if (!isTransferTransaction(transaction)) return false;

  const details = normalizeTransactionLabel([
    transaction.title,
    transaction.description,
    transaction.paymentMethod,
    transaction.channel
  ].join(" "));
  return normalizeTransactionLabel(transaction.category).includes("internal transfer") ||
    details.includes("nexbank instant transfer") ||
    details.includes("internal transfer");
}

export function isSavingsGoalAllocation(transaction = {}) {
  if (transaction.allocationType === "savings_goal") return true;
  const category = normalizeTransactionLabel(transaction.category);
  return category === "savings" ||
    category.startsWith("savings goal") ||
    category.includes("savings allocation") ||
    category.includes("goal allocation") ||
    category.includes("goal contribution");
}

export function getFinancialTransactionTypeLabel(transaction = {}) {
  const type = String(transaction.type || "unknown");
  if (isTransferTransaction(transaction)) return `${type} (transfer)`;
  if (isSavingsGoalAllocation(transaction)) return `${type} (savings goal allocation)`;
  return type;
}

export function isConsumerExpense(transaction = {}) {
  const type = normalizeTransactionLabel(transaction.type);
  return (type === "expense" || type === "debit") &&
    !isTransferTransaction(transaction) &&
    !isSavingsGoalAllocation(transaction);
}

export function isConsumerIncome(transaction = {}) {
  const type = normalizeTransactionLabel(transaction.type);
  return (type === "income" || type === "credit") && !isTransferTransaction(transaction);
}

export function isCreditTransaction(transaction = {}) {
  const type = normalizeTransactionLabel(transaction.type);
  return type === "income" || type === "credit";
}

export function isDebitTransaction(transaction = {}) {
  const type = normalizeTransactionLabel(transaction.type);
  return type === "expense" || type === "debit";
}

export function isReversedTransaction(transaction = {}) {
  return transaction.isReversed === true ||
    ["reversed", "reverted"].includes(String(transaction.status || "").toLowerCase());
}

export function isEligibleFinancialTransaction(transaction = {}) {
  return !["cancelled", "failed"].includes(String(transaction.status || "").toLowerCase()) &&
    !isReversedTransaction(transaction);
}

export function getTransactionMonthKey(dateValue) {
  if (!dateValue) return null;

  if (typeof dateValue === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateValue);
    if (match) {
      const year = Number(match[1]);
      const month = Number(match[2]);
      const day = Number(match[3]);
      const check = new Date(Date.UTC(year, month - 1, day));
      if (
        month >= 1 &&
        month <= 12 &&
        check.getUTCFullYear() === year &&
        check.getUTCMonth() === month - 1 &&
        check.getUTCDate() === day
      ) {
        return `${match[1]}-${match[2]}`;
      }
      return null;
    }
  }

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return null;
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}
