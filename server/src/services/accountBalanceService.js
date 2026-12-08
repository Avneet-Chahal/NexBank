import { Transaction } from "../models/Transaction.js";
import { isDbConnected } from "../config/db.js";
import { isEligibleFinancialTransaction } from "../../../shared/financialTransactionRules.js";

export async function computeAccountBalance(user, account, session, { requireDatabase = false } = {}) {
  if (!isDbConnected()) {
    if (requireDatabase) {
      const error = new Error("An authoritative account balance is unavailable while the database is disconnected.");
      error.statusCode = 503;
      throw error;
    }
    return account?.balance || 0;
  }
  if (!account) return 0;

  const txQuery = { user: user._id };
  if (account.accountNumber) {
    txQuery.$or = [
      { account: account._id },
      { accountNumber: account.accountNumber },
      ...(account.isPrimary
        ? [{ accountNumber: { $exists: false } }, { accountNumber: "" }]
        : [])
    ];
  } else {
    txQuery.account = account._id;
  }

  let transactionQuery = Transaction.find(txQuery);
  if (session) transactionQuery = transactionQuery.session(session);
  const transactions = await transactionQuery;
  const totalIncome = transactions
    .filter((tx) => isEligibleFinancialTransaction(tx) && tx.type === "income")
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  const totalExpenses = transactions
    .filter((tx) => isEligibleFinancialTransaction(tx) && tx.type === "expense")
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  return Math.max(0, Number(account.balance || 0) + totalIncome - totalExpenses);
}
