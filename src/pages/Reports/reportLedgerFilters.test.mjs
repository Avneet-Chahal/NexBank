import test from "node:test";
import assert from "node:assert/strict";
import {
  filterReportLedgerTransactions,
  getReportLedgerType,
  paginateReportLedgerTransactions
} from "./reportLedgerFilters.js";

const now = new Date(2026, 11, 9, 12);

test("combines custom date, category, type, and payment method filters", () => {
  const transactions = [
    { id: "match", date: "2026-12-05", type: "debit", category: "Shopping", paymentMethod: "Debit Card" },
    { id: "wrong-method", date: "2026-12-05", type: "debit", category: "Shopping", paymentMethod: "UPI" },
    { id: "wrong-type", date: "2026-12-05", type: "credit", category: "Shopping", paymentMethod: "Debit Card" },
    { id: "wrong-category", date: "2026-12-05", type: "debit", category: "Travel", paymentMethod: "Debit Card" },
    { id: "outside-range", date: "2026-11-30", type: "debit", category: "Shopping", paymentMethod: "Debit Card" }
  ];

  const result = filterReportLedgerTransactions(transactions, {
    dateFilter: "custom",
    fromDate: "2026-12-01",
    toDate: "2026-12-09",
    category: "Shopping",
    transactionType: "expense",
    paymentMethod: "Debit Card"
  }, now);

  assert.deepEqual(result.map((transaction) => transaction.id), ["match"]);
});

test("keeps savings goal allocations and transfers distinct from consumer expenses", () => {
  const consumerExpense = { type: "expense", category: "Shopping" };
  const transfer = { type: "expense", category: "Transfer" };
  const savingsAllocation = { type: "expense", category: "Shopping", allocationType: "savings_goal" };

  assert.equal(getReportLedgerType(consumerExpense), "expense");
  assert.equal(getReportLedgerType(transfer), "transfer");
  assert.equal(getReportLedgerType(savingsAllocation), "savings");

  const transactions = [
    { id: "consumer", date: "2026-12-09", ...consumerExpense },
    { id: "transfer", date: "2026-12-09", ...transfer },
    { id: "savings", date: "2026-12-09", ...savingsAllocation }
  ];
  assert.deepEqual(
    filterReportLedgerTransactions(transactions, { transactionType: "expense" }, now).map(({ id }) => id),
    ["consumer"]
  );
  assert.deepEqual(
    filterReportLedgerTransactions(transactions, { transactionType: "savings" }, now).map(({ id }) => id),
    ["savings"]
  );
});

test("applies this-month, last-30-day, and last-90-day date boundaries inclusively", () => {
  const transactions = [
    { id: "today", date: "2026-12-09" },
    { id: "thirty-day-boundary", date: "2026-11-10" },
    { id: "ninety-day-boundary", date: "2026-09-11" },
    { id: "outside", date: "2026-09-10" }
  ];

  assert.deepEqual(
    filterReportLedgerTransactions(transactions, { dateFilter: "thisMonth" }, now).map(({ id }) => id),
    ["today"]
  );
  assert.deepEqual(
    filterReportLedgerTransactions(transactions, { dateFilter: "last30Days" }, now).map(({ id }) => id),
    ["today", "thirty-day-boundary"]
  );
  assert.deepEqual(
    filterReportLedgerTransactions(transactions, { dateFilter: "last90Days" }, now).map(({ id }) => id),
    ["today", "thirty-day-boundary", "ninety-day-boundary"]
  );
});

test("returns no records for incomplete or reversed custom date ranges", () => {
  const transactions = [{ date: "2026-12-05" }];

  assert.deepEqual(
    filterReportLedgerTransactions(transactions, { dateFilter: "custom", fromDate: "2026-12-01" }, now),
    []
  );
  assert.deepEqual(
    filterReportLedgerTransactions(transactions, {
      dateFilter: "custom",
      fromDate: "2026-12-06",
      toDate: "2026-12-01"
    }, now),
    []
  );
});

test("paginates filtered records in groups of ten and clamps out-of-range pages", () => {
  const transactions = Array.from({ length: 23 }, (_, index) => ({ id: index + 1 }));

  const firstPage = paginateReportLedgerTransactions(transactions, 1);
  const secondPage = paginateReportLedgerTransactions(transactions, 2);
  const lastPage = paginateReportLedgerTransactions(transactions, 99);

  assert.equal(firstPage.pageCount, 3);
  assert.equal(firstPage.records.length, 10);
  assert.equal(secondPage.records.length, 10);
  assert.deepEqual(lastPage.records.map(({ id }) => id), [21, 22, 23]);
  assert.equal(lastPage.currentPage, 3);
});
