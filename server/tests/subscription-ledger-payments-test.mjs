import assert from "node:assert/strict";
import test from "node:test";
import "dotenv/config";
import express from "express";
import jwt from "jsonwebtoken";
import { errorHandler } from "../src/middleware/errorMiddleware.js";
import { Account } from "../src/models/Account.js";
import RecurringPayment from "../src/models/RecurringPayment.js";
import { Transaction } from "../src/models/Transaction.js";
import { User } from "../src/models/User.js";
import recurringRoutes from "../src/routes/recurringRoutes.js";
import { connectDB, disconnectDB } from "../src/config/db.js";
import { resolveRecurringPaymentAccount } from "../src/services/recurringPaymentService.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "nexbank_subscription_account_test_secret";

test("subscription account links resolve only active owned accounts and can be safely repaired", async () => {
  assert.equal(await connectDB(), true, "MongoDB must be available for the integration test");
  await Promise.all([
    Account.init(),
    RecurringPayment.init(),
    Transaction.init(),
    User.init()
  ]);

  const suffix = `${Date.now()}${Math.floor(Math.random() * 100000)}`;
  let user;
  let otherUser;
  let accounts = [];
  let subscriptions = [];
  let server;

  try {
    user = await User.create({
      name: "Subscription Account Link Test",
      email: `subscription-account-${suffix}@example.test`,
      password: "test-password-123",
      accountNumber: `NB${suffix}`,
      balance: 0
    });
    otherUser = await User.create({
      name: "Subscription Foreign Account Test",
      email: `subscription-foreign-${suffix}@example.test`,
      password: "test-password-123",
      accountNumber: `NF${suffix}`,
      balance: 0
    });

    accounts = await Account.create([
      {
        user: user._id,
        accountNumber: `NBA${suffix}`,
        accountType: "Savings Account",
        nickname: "Owned active test account",
        balance: 1000,
        openingBalance: 1000,
        isPrimary: true,
        accountStatus: "Active"
      },
      {
        user: user._id,
        accountNumber: `NBI${suffix}`,
        accountType: "Current Account",
        nickname: "Owned inactive test account",
        balance: 500,
        openingBalance: 500,
        isPrimary: false,
        accountStatus: "Dormant"
      },
      {
        user: otherUser._id,
        accountNumber: `NBF${suffix}`,
        accountType: "Savings Account",
        nickname: "Other user's test account",
        balance: 900,
        openingBalance: 900,
        isPrimary: true,
        accountStatus: "Active"
      }
    ]);

    async function createSubscription(overrides = {}) {
      const subscription = await RecurringPayment.create({
        user: user._id,
        name: "Netflix",
        amount: 20,
        frequency: "Monthly",
        category: "Entertainment",
        nextDueDate: new Date("2027-01-15T12:00:00.000Z"),
        paymentMethod: "Debit Card",
        ...overrides
      });
      subscriptions.push(subscription._id);
      return subscription;
    }

    const validSubscription = await createSubscription({
      account: accounts[0]._id,
      accountNumber: accounts[0].accountNumber
    });
    const missingSubscription = await createSubscription({
      account: null,
      accountNumber: accounts[2].accountNumber
    });
    const inactiveSubscription = await createSubscription({
      account: accounts[1]._id,
      accountNumber: accounts[1].accountNumber
    });
    const foreignSubscription = await createSubscription({
      account: accounts[2]._id,
      accountNumber: accounts[2].accountNumber
    });

    const resolved = await resolveRecurringPaymentAccount({
      userId: user._id,
      subscription: validSubscription
    });
    assert.equal(String(resolved._id), String(accounts[0]._id));

    await assert.rejects(
      resolveRecurringPaymentAccount({ userId: user._id, subscription: missingSubscription }),
      (error) => error.statusCode === 409 && /save an active account/i.test(error.message)
    );
    await assert.rejects(
      resolveRecurringPaymentAccount({ userId: user._id, subscription: inactiveSubscription }),
      (error) => error.statusCode === 409 && /active NexBank account/i.test(error.message)
    );
    await assert.rejects(
      resolveRecurringPaymentAccount({ userId: user._id, subscription: foreignSubscription }),
      (error) => error.statusCode === 409 && /owned by you/i.test(error.message)
    );

    const app = express();
    app.use(express.json());
    app.use("/api/recurring", recurringRoutes);
    app.use(errorHandler);
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const baseUrl = `http://127.0.0.1:${server.address().port}`;
    const userToken = jwt.sign({ id: user._id.toString() }, process.env.JWT_SECRET);
    const otherToken = jwt.sign({ id: otherUser._id.toString() }, process.env.JWT_SECRET);

    async function request(method, path, body, token = userToken) {
      const response = await fetch(`${baseUrl}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {})
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {})
      });
      return { status: response.status, body: await response.json() };
    }

    const missingLinkPayment = await request(
      "POST",
      `/api/recurring/${missingSubscription.id}/log-payment`,
      { expectedNextDueDate: missingSubscription.nextDueDate.toISOString() }
    );
    assert.equal(missingLinkPayment.status, 409);
    assert.match(missingLinkPayment.body.error.message, /select and save/i);

    const inactiveLinkPayment = await request(
      "POST",
      `/api/recurring/${inactiveSubscription.id}/log-payment`,
      { expectedNextDueDate: inactiveSubscription.nextDueDate.toISOString() }
    );
    assert.equal(inactiveLinkPayment.status, 409);
    assert.match(inactiveLinkPayment.body.error.message, /active NexBank account/i);

    const foreignLinkPayment = await request(
      "POST",
      `/api/recurring/${foreignSubscription.id}/log-payment`,
      { expectedNextDueDate: foreignSubscription.nextDueDate.toISOString() }
    );
    assert.equal(foreignLinkPayment.status, 409);
    assert.match(foreignLinkPayment.body.error.message, /owned by you/i);

    const invalidForeignAssociation = await request(
      "PATCH",
      `/api/recurring/${missingSubscription.id}`,
      { accountId: accounts[2]._id.toString() }
    );
    assert.equal(invalidForeignAssociation.status, 404);
    const invalidInactiveAssociation = await request(
      "PATCH",
      `/api/recurring/${missingSubscription.id}`,
      { accountId: accounts[1]._id.toString() }
    );
    assert.equal(invalidInactiveAssociation.status, 404);

    const savedAssociation = await request(
      "PATCH",
      `/api/recurring/${missingSubscription.id}`,
      { accountId: accounts[0]._id.toString() }
    );
    assert.equal(savedAssociation.status, 200);
    assert.equal(String(savedAssociation.body.data.account), String(accounts[0]._id));
    assert.equal(savedAssociation.body.data.accountNumber, accounts[0].accountNumber);

    const createWithoutAccount = await request("POST", "/api/recurring", {
      name: "Unlinked Plan",
      amount: 20,
      nextDueDate: "2027-01-15T12:00:00.000Z"
    });
    assert.equal(createWithoutAccount.status, 400);

    const createWithForeignAccount = await request("POST", "/api/recurring", {
      name: "Foreign Linked Plan",
      amount: 20,
      nextDueDate: "2027-01-15T12:00:00.000Z",
      accountId: accounts[2]._id.toString()
    });
    assert.equal(createWithForeignAccount.status, 400);

    const createWithOwnedAccount = await request("POST", "/api/recurring", {
      name: "Owned Linked Plan",
      amount: 20,
      nextDueDate: "2027-01-15T12:00:00.000Z",
      accountId: accounts[0]._id.toString()
    });
    assert.equal(createWithOwnedAccount.status, 201);
    assert.equal(String(createWithOwnedAccount.body.data.account), String(accounts[0]._id));
    subscriptions.push(createWithOwnedAccount.body.data._id);

    const foreignUserUpdate = await request(
      "PATCH",
      `/api/recurring/${missingSubscription.id}`,
      { accountId: accounts[2]._id.toString() },
      otherToken
    );
    assert.equal(foreignUserUpdate.status, 404);

    assert.equal(await Transaction.countDocuments({ user: { $in: [user._id, otherUser._id] } }), 0);
    const afterAccounts = await Account.find({ _id: { $in: accounts.map((account) => account._id) } });
    const accountStates = new Map(afterAccounts.map((account) => [
      String(account._id),
      { balance: account.balance, ledgerRevision: account.ledgerRevision }
    ]));
    assert.deepEqual(accountStates.get(String(accounts[0]._id)), { balance: 1000, ledgerRevision: 0 });
    assert.deepEqual(accountStates.get(String(accounts[1]._id)), { balance: 500, ledgerRevision: 0 });
    assert.deepEqual(accountStates.get(String(accounts[2]._id)), { balance: 900, ledgerRevision: 0 });
    const unchangedPaymentStates = await RecurringPayment.find({
      _id: { $in: [missingSubscription._id, inactiveSubscription._id, foreignSubscription._id] }
    });
    assert.ok(unchangedPaymentStates.every((subscription) =>
      subscription.history.length === 0 &&
      subscription.lastPaidDate === null &&
      subscription.nextDueDate.toISOString() === "2027-01-15T12:00:00.000Z"
    ));
  } finally {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (user) {
      await Promise.all([
        Transaction.deleteMany({ user: user._id }),
        RecurringPayment.deleteMany({ user: user._id }),
        Account.deleteMany({ user: user._id }),
        User.deleteOne({ _id: user._id })
      ]);
    }
    if (otherUser) {
      await Promise.all([
        Transaction.deleteMany({ user: otherUser._id }),
        Account.deleteMany({ user: otherUser._id }),
        User.deleteOne({ _id: otherUser._id })
      ]);
    }
    await disconnectDB();
  }
});
