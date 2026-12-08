import assert from "node:assert/strict";
import test from "node:test";
import "dotenv/config";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import savingsRoutes from "../src/routes/savingsRoutes.js";
import accountRoutes from "../src/routes/accountRoutes.js";
import importRoutes from "../src/routes/importRoutes.js";
import transactionRoutes from "../src/routes/transactionRoutes.js";
import { errorHandler } from "../src/middleware/errorMiddleware.js";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { Account } from "../src/models/Account.js";
import { SavingsGoal } from "../src/models/SavingsGoal.js";
import { Transaction } from "../src/models/Transaction.js";
import { User } from "../src/models/User.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "nexbank_savings_contribution_test_secret";

test("savings contributions atomically debit accounts and preserve tracked wealth", async () => {
  assert.equal(await connectDB(), true, "MongoDB must be available for the integration test");
  await Promise.all([Account.init(), SavingsGoal.init(), Transaction.init(), User.init()]);

  const suffix = `${Date.now()}${Math.floor(Math.random() * 100000)}`;
  let user;
  let account;
  let goals = [];
  let server;

  try {
    user = await User.create({
      name: "Savings Contribution Test",
      email: `savings-contribution-${suffix}@example.test`,
      password: "test-password-123",
      accountNumber: `NB${suffix}`,
      balance: 1000
    });
    account = await Account.create({
      user: user._id,
      accountNumber: user.accountNumber,
      accountType: "Savings Account",
      nickname: "Contribution test account",
      balance: 1000,
      openingBalance: 1000,
      isPrimary: true,
      accountStatus: "Active"
    });
    const [mainGoal, concurrentGoalA, concurrentGoalB, insufficientFundsGoal] = await SavingsGoal.create([
      {
        user: user._id,
        name: "Main contribution test",
        targetAmount: 1000,
        savedAmount: 100,
        targetDate: new Date("2027-12-31"),
        category: "General"
      },
      {
        user: user._id,
        name: "Concurrent contribution A",
        targetAmount: 1000,
        savedAmount: 0,
        targetDate: new Date("2027-12-31"),
        category: "General"
      },
      {
        user: user._id,
        name: "Concurrent contribution B",
        targetAmount: 1000,
        savedAmount: 0,
        targetDate: new Date("2027-12-31"),
        category: "General"
      },
      {
        user: user._id,
        name: "Insufficient funds test",
        targetAmount: 2000,
        savedAmount: 0,
        targetDate: new Date("2027-12-31"),
        category: "General"
      }
    ]);
    goals = [mainGoal, concurrentGoalA, concurrentGoalB, insufficientFundsGoal];

    const app = express();
    app.use(express.json());
    app.use("/api/goals", savingsRoutes);
    app.use("/api/accounts", accountRoutes);
    app.use("/api/transactions", transactionRoutes);
    app.use("/api", importRoutes);
    app.use(errorHandler);
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const token = jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET);

    async function request(method, path, body) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body ? { "Content-Type": "application/json" } : {})
        },
        ...(body ? { body: JSON.stringify(body) } : {})
      });
      return { status: response.status, body: await response.json() };
    }

    const unfundedGoal = await request("POST", "/api/goals", {
      name: "Unfunded initial balance test",
      targetAmount: 1000,
      savedAmount: 500,
      targetDate: "2027-12-31"
    });
    assert.equal(unfundedGoal.status, 400);

    const invalidZero = await request("POST", `/api/goals/${mainGoal.id}/contribute`, {
      amount: 0,
      reference: `zero-${suffix}`
    });
    const invalidNegative = await request("POST", `/api/goals/${mainGoal.id}/contribute`, {
      amount: -1,
      reference: `negative-${suffix}`
    });
    assert.equal(invalidZero.status, 400);
    assert.equal(invalidNegative.status, 400);

    const overTarget = await request("POST", `/api/goals/${mainGoal.id}/contribute`, {
      amount: 901,
      reference: `over-target-${suffix}`
    });
    assert.equal(overTarget.status, 400);
    assert.match(overTarget.body.error.message, /remaining target/i);

    const reference = `goal-contribution-test-${suffix}`;
    const contribution = await request("POST", `/api/goals/${mainGoal.id}/contribute`, {
      amount: 500,
      reference
    });
    assert.equal(contribution.status, 200);
    assert.equal(contribution.body.data.savedAmount, 600);
    assert.equal(contribution.body.availableBalance, 500);
    assert.equal(contribution.body.allocation.goal.toString(), mainGoal.id);
    assert.equal(contribution.body.allocation.amount, 500);

    const retry = await request("POST", `/api/goals/${mainGoal.id}/contribute`, {
      amount: 500,
      reference
    });
    assert.equal(retry.status, 200);
    assert.equal(retry.body.idempotent, true);
    assert.equal(retry.body.data.savedAmount, 600);
    assert.equal(retry.body.availableBalance, 500);

    const targetStillCaps = await request("POST", `/api/goals/${mainGoal.id}/contribute`, {
      amount: 450,
      reference: `after-target-${suffix}`
    });
    assert.equal(targetStillCaps.status, 400);
    assert.match(targetStillCaps.body.error.message, /remaining target/i);

    const insufficientFunds = await request("POST", `/api/goals/${insufficientFundsGoal.id}/contribute`, {
      amount: 501,
      reference: `insufficient-${suffix}`
    });
    assert.equal(insufficientFunds.status, 400);
    assert.match(insufficientFunds.body.error.message, /available account funds/i);

    const concurrentResults = await Promise.all([
      request("POST", `/api/goals/${concurrentGoalA.id}/contribute`, {
        amount: 300,
        reference: `concurrent-a-${suffix}`
      }),
      request("POST", `/api/goals/${concurrentGoalB.id}/contribute`, {
        amount: 300,
        reference: `concurrent-b-${suffix}`
      })
    ]);
    assert.equal(concurrentResults.filter((result) => result.status === 200).length, 1);
    assert.equal(concurrentResults.filter((result) => result.status === 400).length, 1);

    const storedGoals = await SavingsGoal.find({ user: user._id }).sort({ name: 1 });
    const mainGoalAfter = storedGoals.find((goal) => goal._id.equals(mainGoal._id));
    assert.equal(mainGoalAfter.savedAmount, 600);

    const allocations = await Transaction.find({
      user: user._id,
      allocationType: "savings_goal"
    });
    assert.equal(allocations.filter((allocation) => allocation.reference === reference).length, 1);
    assert.equal(allocations.length, 2);

    const immutableAllocation = allocations.find((allocation) => allocation.reference === reference);
    const editAllocation = await request("PATCH", `/api/transactions/${immutableAllocation.id}`, {
      amount: 400
    });
    const deleteAllocation = await request("DELETE", `/api/transactions/${immutableAllocation.id}`);
    assert.equal(editAllocation.status, 409);
    assert.equal(deleteAllocation.status, 409);

    const accountList = await request("GET", "/api/accounts");
    const accountAfter = accountList.body.data.find((item) => item._id === account.id);
    assert.equal(accountAfter.availableBalance, 200);

    const statement = await request("GET", `/api/accounts/${account.id}/statement`);
    assert.equal(statement.body.data.closingBalance, 200);
    assert.equal(statement.body.data.totalDebits, 800);

    const finances = await request("GET", "/api/financial-accounts");
    assert.equal(finances.body.portfolioSummary.totalInternalBalance, 200);
    assert.equal(finances.body.portfolioSummary.allocatedSavingsBalance, 800);
    assert.equal(finances.body.portfolioSummary.totalTrackedWealth, 1000);

    const financialTransactions = await request("GET", "/api/financial-transactions");
    assert.equal(financialTransactions.body.analytics.totalOutflow, 0);
    assert.equal(
      financialTransactions.body.data.filter((transaction) => transaction.allocationType === "savings_goal").length,
      2
    );

    const duplicateReference = await request("POST", `/api/goals/${mainGoal.id}/contribute`, {
      amount: 400,
      reference
    });
    assert.equal(duplicateReference.status, 409);

    const editedSavedAmount = await request("PATCH", `/api/goals/${mainGoal.id}`, {
      savedAmount: 999
    });
    assert.equal(editedSavedAmount.status, 400);
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (user) {
      await Promise.all([
        Transaction.deleteMany({ user: user._id }),
        SavingsGoal.deleteMany({ user: user._id }),
        Account.deleteMany({ user: user._id }),
        User.deleteOne({ _id: user._id })
      ]);
    }
    await disconnectDB();
  }
});
