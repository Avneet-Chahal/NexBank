import { Transaction } from "../models/Transaction.js";
import { isDbConnected } from "../config/db.js";

export async function computeAccountBalance(user, account, session) {
  if (!isDbConnected() || !account) return account?.balance || 0;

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
    .filter((tx) =>
      tx.type === "income" &&
      !["Cancelled", "Failed", "Reversed"].includes(tx.status) &&
      !tx.isReversed
    )
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
  const totalExpenses = transactions
    .filter((tx) =>
      tx.type === "expense" &&
      !["Cancelled", "Failed", "Reversed"].includes(tx.status) &&
      !tx.isReversed
    )
    .reduce((sum, tx) => sum + Number(tx.amount || 0), 0);

  return Math.max(0, Number(account.balance || 0) + totalIncome - totalExpenses);
}
