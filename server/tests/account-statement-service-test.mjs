import assert from "node:assert/strict";
import test from "node:test";
import { buildStatementView, createStatementCsv } from "../src/services/accountStatementService.js";

const accounts = [
  { _id: "account-a", accountNumber: "NB-A", balance: 1000, isPrimary: true },
  { _id: "account-b", accountNumber: "NB-B", balance: 500, isPrimary: false }
];

const transactions = [
  { id: "before-credit", account: "account-a", date: "2026-01-01T10:00:00.000Z", type: "income", amount: 100, status: "Completed" },
  { id: "legacy-before-debit", date: "2026-01-05T10:00:00.000Z", type: "expense", amount: 10, status: "Completed" },
  { id: "selected-credit", account: "account-a", date: "2026-01-15T10:00:00.000Z", type: "credit", amount: 40, status: "Completed" },
  { id: "selected-debit", account: "account-a", date: "2026-01-18T10:00:00.000Z", type: "debit", amount: 50, status: "Completed" },
  { id: "selected-reversal", account: "account-a", date: "2026-01-20T10:00:00.000Z", type: "expense", amount: 20, status: "Reversed", isReversed: true },
  { id: "outside-period", account: "account-a", date: "2026-02-01T10:00:00.000Z", type: "expense", amount: 100, status: "Completed" },
  { id: "other-account", account: "account-b", date: "2026-01-16T10:00:00.000Z", type: "income", amount: 999, status: "Completed" }
];

test("date, account, cashflow and status filters combine with authoritative statement totals", () => {
  const view = buildStatementView({
    accounts,
    transactions,
    accountId: "account-a",
    from: "2026-01-10",
    to: "2026-01-31",
    type: "all",
    status: "all"
  });

  assert.deepEqual(view.transactions.map((transaction) => transaction.id), [
    "selected-reversal",
    "selected-debit",
    "selected-credit"
  ]);
  assert.equal(view.transactionCount, 3);
  assert.equal(view.openingBalance, 1090);
  assert.equal(view.totalCredits, 40);
  assert.equal(view.totalDebits, 50);
  assert.equal(view.closingBalance, 1080);

  const reversedDebits = buildStatementView({
    accounts,
    transactions,
    accountId: "account-a",
    from: "2026-01-10",
    to: "2026-01-31",
    type: "debits",
    status: "reversed"
  });
  assert.deepEqual(reversedDebits.transactions.map((transaction) => transaction.id), ["selected-reversal"]);
  assert.equal(reversedDebits.totalCredits, 0);
  assert.equal(reversedDebits.totalDebits, 0);
  assert.equal(reversedDebits.closingBalance, reversedDebits.openingBalance);
});

test("pagination returns ten records by default and preserves the filtered record count", () => {
  const manyTransactions = Array.from({ length: 12 }, (_, index) => ({
    id: `page-${index + 1}`,
    account: "account-a",
    date: `2026-03-${String(index + 1).padStart(2, "0")}T10:00:00.000Z`,
    type: "income",
    amount: 5,
    status: "Completed"
  }));
  const secondPage = buildStatementView({
    accounts,
    transactions: manyTransactions,
    accountId: "account-a",
    page: 2
  });

  assert.equal(secondPage.pagination.limit, 10);
  assert.equal(secondPage.pagination.total, 12);
  assert.equal(secondPage.pagination.totalPages, 2);
  assert.equal(secondPage.transactions.length, 2);
  assert.equal(secondPage.transactions[0].id, "page-2");
});

test("CSV export receives all matching records and retains reversed status", () => {
  const view = buildStatementView({
    accounts,
    transactions,
    accountId: "account-a",
    from: "2026-01-10",
    to: "2026-01-31",
    type: "debits",
    status: "reversed"
  });
  const csv = createStatementCsv(view.filteredTransactions);

  assert.match(csv, /selected-reversal/);
  assert.match(csv, /Reversed/);
  assert.doesNotMatch(csv, /selected-debit/);
  assert.equal(csv.trim().split("\r\n").length, 2);
});

test("invalid or reversed date ranges are rejected", () => {
  assert.throws(() => buildStatementView({
    accounts,
    transactions,
    from: "2026-02-01",
    to: "2026-01-01"
  }), /From date must be on or before To date/);
  assert.throws(() => buildStatementView({
    accounts,
    transactions,
    from: "2026-02-30"
  }), /A statement date is invalid/);
});
