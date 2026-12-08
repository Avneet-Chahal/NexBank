import assert from "node:assert/strict";
import test from "node:test";
import "dotenv/config";
import mongoose from "mongoose";
import Account from "../src/models/Account.js";
import ImportBatch from "../src/models/ImportBatch.js";
import Transaction from "../src/models/Transaction.js";
import { User } from "../src/models/User.js";
import {
  confirmStatementImport,
  revertStatementImportBatch
} from "../src/services/statementImportService.js";

test("confirmation skips owner-wide reference duplicates, imports new rows, and reverts only its batch", async () => {
  assert.ok(process.env.MONGO_URI, "MONGO_URI is required for the import integration test");
  await mongoose.connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 10000,
    autoIndex: false
  });

  let user;
  let accounts = [];

  try {
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    assert.ok(hello.setName, "MongoDB transactions must be available for the integration test");

    const suffix = `${Date.now()}${Math.floor(Math.random() * 100000)}`;
    user = await User.create({
      name: "Statement Import Deduplication Test",
      email: `statement-import-${suffix}@example.test`,
      password: "test-password-123",
      accountNumber: `SI${suffix}`,
      balance: 0
    });
    accounts = await Account.create([
      {
        user: user._id,
        accountNumber: `SIA${suffix}`,
        accountType: "Savings Account",
        nickname: "Existing source account",
        balance: 1000,
        openingBalance: 1000,
        isPrimary: true,
        accountStatus: "Active"
      },
      {
        user: user._id,
        accountNumber: `SIB${suffix}`,
        accountType: "Current Account",
        nickname: "Import target account",
        balance: 2000,
        openingBalance: 2000,
        isPrimary: false,
        accountStatus: "Active"
      }
    ]);

    const fixtures = [
      ["NB-REPORT-REF-01", "Shopping Spending", "Shopping", "expense", 1000, "2026-08-01", false],
      ["NB-REPORT-REF-02", "Shopping Spending", "Shopping", "expense", 5000, "2026-08-01", false],
      ["NB-REPORT-REF-03", "salary", "Salary", "income", 50000, "2026-10-26", false],
      ["NB-REPORT-REF-04", "car", "Shopping", "expense", 20000, "2026-10-26", false],
      ["NB-REPORT-REF-05", "Electricity", "Bills & Utilities", "expense", 1500, "2026-12-04", false],
      ["NB-REPORT-REF-06", "Grocery", "Shopping", "expense", 200, "2026-12-05", false],
      ["NB-REPORT-REF-07", "Transfer to recipient", "Transfer", "expense", 200, "2026-12-05", false],
      ["NB-REPORT-REF-08", "Electricity", "Bills & Utilities", "expense", 250, "2026-12-05", false],
      ["NB-REPORT-REF-09", "Savings Goal Allocation: phone", "Savings Goal Allocation", "expense", 3000, "2026-12-05", true],
      ["NB-REPORT-REF-10", "Savings Goal Allocation: air fryer", "Savings Goal Allocation", "expense", 2500, "2026-12-05", true],
      ["NB-REPORT-REF-11", "Netflix", "Subscriptions", "expense", 499, "2026-12-08", true]
    ];

    const originals = await Transaction.create(fixtures.map(([
      sourceReference,
      title,
      category,
      type,
      amount,
      date,
      linkedToAccount
    ], index) => ({
      user: user._id,
      account: linkedToAccount ? accounts[0]._id : null,
      accountNumber: linkedToAccount ? accounts[0].accountNumber : "",
      transactionId: sourceReference,
      title,
      description: title,
      category,
      type,
      amount,
      date: new Date(`${date}T00:00:00.000Z`),
      status: "Completed",
      allocationType: category === "Savings Goal Allocation" ? "savings_goal" : undefined
    })));

    const duplicateRows = fixtures.map(([reference, description, category, type, amount, date]) => ({
      reference,
      description,
      title: description,
      category,
      type: type === "income" ? "credit" : "debit",
      amount,
      date: `${date}T12:00:00.000Z`,
      isDuplicate: false
    }));

    const duplicateConfirmation = await confirmStatementImport({
      userId: user._id,
      accountId: accounts[1]._id,
      filename: "NexBank-Financial-Report-annual-2026.csv",
      transactions: duplicateRows
    });
    assert.equal(duplicateConfirmation.importedCount, 0);
    assert.equal(duplicateConfirmation.skippedDuplicates, 11);
    assert.equal(
      await Transaction.countDocuments({ user: user._id, importBatch: duplicateConfirmation.batchId }),
      0
    );

    const originalsAfterDuplicateCheck = await Transaction.find({
      _id: { $in: originals.map((transaction) => transaction._id) }
    }).lean();
    assert.equal(originalsAfterDuplicateCheck.length, 11);
    assert.ok(originalsAfterDuplicateCheck.every((transaction) =>
      transaction.status === "Completed" && transaction.isReversed !== true
    ));

    const newRow = {
      reference: `NEW-REF-${suffix}`,
      description: "New purchase",
      title: "New purchase",
      category: "Shopping",
      type: "debit",
      amount: 25,
      date: "2026-12-09T12:00:00.000Z",
      isDuplicate: true
    };
    const newConfirmation = await confirmStatementImport({
      userId: user._id,
      accountId: accounts[1]._id,
      filename: "new-transaction.csv",
      transactions: [newRow]
    });
    assert.equal(newConfirmation.importedCount, 1);
    assert.equal(newConfirmation.skippedDuplicates, 0);

    const concurrentRow = {
      ...newRow,
      reference: `CONCURRENT-REF-${suffix}`,
      description: "Concurrent new purchase",
      title: "Concurrent new purchase"
    };
    const concurrentResults = await Promise.all([
      confirmStatementImport({
        userId: user._id,
        accountId: accounts[0]._id,
        filename: "concurrent-a.csv",
        transactions: [concurrentRow]
      }),
      confirmStatementImport({
        userId: user._id,
        accountId: accounts[1]._id,
        filename: "concurrent-b.csv",
        transactions: [concurrentRow]
      })
    ]);
    assert.deepEqual(
      concurrentResults.map((result) => result.importedCount).sort(),
      [0, 1]
    );
    assert.equal(
      await Transaction.countDocuments({
        user: user._id,
        sourceReference: concurrentRow.reference,
        status: { $ne: "Reversed" }
      }),
      1
    );

    const batchToRevert = concurrentResults.find((result) => result.importedCount === 1);
    const rollback = await revertStatementImportBatch({
      batchId: batchToRevert.batchId,
      userId: user._id,
      reason: "Regression test rollback"
    });
    assert.equal(rollback.revertedTransactionsCount, 1);
    const revertedBatch = await ImportBatch.findById(batchToRevert.batchId).lean();
    assert.equal(revertedBatch.status, "Reverted");

    const originalRowsAfterRollback = await Transaction.find({
      _id: { $in: originals.map((transaction) => transaction._id) }
    }).lean();
    assert.ok(originalRowsAfterRollback.every((transaction) =>
      transaction.status === "Completed" && transaction.isReversed !== true
    ));
    assert.equal(
      await Transaction.countDocuments({
        user: user._id,
        importBatch: batchToRevert.batchId,
        isReversed: true
      }),
      1
    );
    const targetAccount = await Account.findById(accounts[1]._id).lean();
    assert.equal(targetAccount.balance, 2000);

    const directionImport = await confirmStatementImport({
      userId: user._id,
      accountId: accounts[1]._id,
      filename: "direction-preservation.csv",
      transactions: [
        {
          reference: `ROLLBACK-CREDIT-${suffix}`,
          description: "salary",
          title: "salary",
          category: "Salary",
          type: "credit",
          amount: 50000,
          date: "2026-10-26T12:00:00.000Z"
        },
        {
          reference: `ROLLBACK-DEBIT-${suffix}`,
          description: "purchase",
          title: "purchase",
          category: "Shopping",
          type: "debit",
          amount: 1250,
          date: "2026-10-27T12:00:00.000Z"
        }
      ]
    });
    assert.equal(directionImport.importedCount, 2);

    const accountBalanceBeforeDirectionRollback = (await Account.findById(accounts[1]._id).lean()).balance;
    const directionRollback = await revertStatementImportBatch({
      batchId: directionImport.batchId,
      userId: user._id,
      reason: "Verify original transaction direction is preserved"
    });
    assert.equal(directionRollback.revertedTransactionsCount, 2);

    const reversedDirectionRows = await Transaction.find({
      importBatch: directionImport.batchId,
      user: user._id
    }).select("type amount status isReversed").lean();
    assert.deepEqual(
      reversedDirectionRows.map(({ type, amount, status, isReversed }) => ({
        type,
        amount,
        status,
        isReversed
      })).sort((left, right) => left.type.localeCompare(right.type)),
      [
        { type: "credit", amount: 50000, status: "Reversed", isReversed: true },
        { type: "debit", amount: 1250, status: "Reversed", isReversed: true }
      ]
    );
    const accountAfterDirectionRollback = await Account.findById(accounts[1]._id).lean();
    assert.equal(accountAfterDirectionRollback.balance, accountBalanceBeforeDirectionRollback);
  } finally {
    if (user) {
      await Transaction.deleteMany({ user: user._id });
      await ImportBatch.deleteMany({ user: user._id });
      await Account.deleteMany({ user: user._id });
      await User.deleteOne({ _id: user._id });
    }
    await mongoose.disconnect();
  }
});
