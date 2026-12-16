import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import Account from "../src/models/Account.js";
import Card from "../src/models/Card.js";
import { calculateFinancialReportMetrics } from "../src/services/financialReportCalculations.js";

test("account model validates an owned account and applies safe defaults", async () => {
  const account = new Account({
    user: new mongoose.Types.ObjectId(),
    accountNumber: "NBTEST2026",
    balance: 2500
  });

  await account.validate();
  assert.equal(account.accountStatus, "Active");
  assert.equal(account.currency, "INR");
  assert.equal(account.limits.perTransactionLimit, 50000);
});

test("virtual card defaults to a simulated active card and masks its number", async () => {
  const card = new Card({ user: new mongoose.Types.ObjectId() });

  await card.validate();
  assert.equal(card.status, "Active");
  assert.equal(card.isVirtual, true);
  assert.equal(card.maskedNumber, "•••• •••• •••• 9104");
  assert.match(card.academicDisclaimer, /Simulated debit card/i);
});

test("financial report metrics reconcile income, expenses and net savings", () => {
  const result = calculateFinancialReportMetrics([
    { type: "income", amount: 12000, category: "Salary", status: "Completed" },
    { type: "expense", amount: 3500, category: "Food", status: "Completed" }
  ]);

  assert.equal(result.summary.totalIncome, 12000);
  assert.equal(result.summary.totalExpense, 3500);
  assert.equal(result.summary.netSavings, 8500);
  assert.equal(result.summary.transactionCount, 2);
});
