import assert from "node:assert/strict";
import test from "node:test";
import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import express from "express";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { connectDB, disconnectDB, isDbConnected } from "../src/config/db.js";
import { User } from "../src/models/User.js";
import { Account } from "../src/models/Account.js";
import { Transaction } from "../src/models/Transaction.js";
import { Transfer } from "../src/models/Transfer.js";
import { Notification } from "../src/models/Notification.js";
import transferRoutes from "../src/routes/transferRoutes.js";
import { errorHandler } from "../src/middleware/errorMiddleware.js";
import { computeAccountBalance } from "../src/services/accountBalanceService.js";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(testDirectory, "../.env") });
process.env.JWT_SECRET = process.env.JWT_SECRET || "nexbank_transfer_test_secret";

test("transfers validate the authenticated owner's selected active account and atomically update ledger entries", async (t) => {
  if (!process.env.MONGO_URI) {
    t.skip("MONGO_URI is required for the transfer integration test");
    return;
  }
  await connectDB();
  if (!isDbConnected()) {
    t.skip("MongoDB is unavailable; transfer integration test requires a reachable database");
    await disconnectDB();
    return;
  }

  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName) {
    t.skip("MongoDB transactions are unavailable; transfer integration test requires a replica set");
    await disconnectDB();
    return;
  }

  const app = express();
  app.use(express.json());
  app.use("/api/transfers", transferRoutes);
  app.use(errorHandler);

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = `${Date.now()}${Math.floor(Math.random() * 100000)}`;
  let sender;
  let recipient;
  let accounts = [];

  async function request(method, endpoint, body, token) {
    return new Promise((resolve, reject) => {
      const url = new URL(endpoint, baseUrl);
      const request = http.request(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        }
      }, (response) => {
        let responseBody = "";
        response.on("data", (chunk) => { responseBody += chunk; });
        response.on("end", () => {
          resolve({
            status: response.statusCode,
            body: JSON.parse(responseBody)
          });
        });
      });
      request.on("error", reject);
      if (body) request.write(JSON.stringify(body));
      request.end();
    });
  }

  try {
    sender = await User.create({
      name: "Transfer Balance Test Sender",
      email: `transfer-source-${suffix}@example.test`,
      password: "test-password-123",
      accountNumber: `TS${suffix}`,
      balance: 5000,
      accountStatus: "Active"
    });
    recipient = await User.create({
      name: "Transfer Balance Test Recipient",
      email: `transfer-recipient-${suffix}@example.test`,
      password: "test-password-123",
      accountNumber: `TR${suffix}`,
      balance: 1000,
      accountStatus: "Active"
    });
    accounts = await Account.create([
      {
        user: sender._id,
        accountNumber: sender.accountNumber,
        accountType: "Savings Account",
        accountStatus: "Active",
        isPrimary: true,
        balance: 1000,
        openingBalance: 1000
      },
      {
        user: sender._id,
        accountNumber: `TSX${suffix}`,
        accountType: "Current Account",
        accountStatus: "Active",
        isPrimary: false,
        balance: 250,
        openingBalance: 250
      },
      {
        user: sender._id,
        accountNumber: `TSI${suffix}`,
        accountType: "Savings Account",
        accountStatus: "Dormant",
        isPrimary: false,
        balance: 1000,
        openingBalance: 1000
      },
      {
        user: recipient._id,
        accountNumber: recipient.accountNumber,
        accountType: "Savings Account",
        accountStatus: "Active",
        isPrimary: true,
        balance: 1000,
        openingBalance: 1000
      }
    ]);

    const senderToken = jwt.sign(
      { id: sender._id.toString(), accountNumber: sender.accountNumber },
      process.env.JWT_SECRET,
      { expiresIn: "5m" }
    );
    const insufficient = await request("POST", "/api/transfers", {
      sourceAccountId: accounts[1]._id,
      sourceAccount: accounts[1].accountNumber,
      destinationAccount: recipient.accountNumber,
      recipientName: recipient.name,
      amount: 300,
      otp: "123456"
    }, senderToken);
    assert.equal(insufficient.status, 400);
    assert.match(insufficient.body.error.message, /Insufficient funds/i);

    const foreignSource = await request("POST", "/api/transfers", {
      sourceAccountId: accounts[3]._id,
      sourceAccount: accounts[3].accountNumber,
      destinationAccount: sender.accountNumber,
      recipientName: sender.name,
      amount: 100,
      otp: "123456"
    }, senderToken);
    assert.equal(foreignSource.status, 404);

    const inactiveSource = await request("POST", "/api/transfers", {
      sourceAccountId: accounts[2]._id,
      sourceAccount: accounts[2].accountNumber,
      destinationAccount: recipient.accountNumber,
      recipientName: recipient.name,
      amount: 100,
      otp: "123456"
    }, senderToken);
    assert.equal(inactiveSource.status, 404);

    const successfulPayload = {
      sourceAccountId: accounts[0]._id,
      sourceAccount: accounts[0].accountNumber,
      destinationAccount: recipient.accountNumber,
      recipientName: recipient.name,
      amount: 1000,
      otp: "123456",
      idempotencyKey: `TRANSFER-SOURCE-${suffix}`
    };
    const successful = await request("POST", "/api/transfers", successfulPayload, senderToken);
    assert.equal(successful.status, 201);
    assert.equal(successful.body.data.sourceAccountId, String(accounts[0]._id));
    assert.equal(successful.body.data.newBalance, 0);

    const transfer = await Transfer.findOne({ transferId: successful.body.data.transferId });
    const senderDebit = await Transaction.findOne({
      user: sender._id,
      account: accounts[0]._id,
      category: "Transfer",
      amount: 1000
    });
    const recipientCredit = await Transaction.findOne({
      user: recipient._id,
      account: accounts[3]._id,
      category: "Transfer",
      amount: 1000
    });
    assert.ok(transfer);
    assert.ok(senderDebit);
    assert.equal(senderDebit.accountNumber, accounts[0].accountNumber);
    assert.ok(recipientCredit);
    assert.equal(String(transfer.debitTransaction), String(senderDebit._id));
    assert.equal(String(transfer.creditTransaction), String(recipientCredit._id));
    assert.equal(await computeAccountBalance({ _id: sender._id }, accounts[0]), 0);
    assert.equal(await computeAccountBalance({ _id: sender._id }, accounts[1]), 250);
    assert.equal(await Transaction.countDocuments({ user: sender._id, category: "Transfer" }), 1);
    assert.equal(await Transaction.countDocuments({ user: recipient._id, category: "Transfer" }), 1);

    const duplicate = await request("POST", "/api/transfers", successfulPayload, senderToken);
    assert.equal(duplicate.status, 200);
    assert.equal(duplicate.body.isDuplicatePrevented, true);
    assert.equal(await computeAccountBalance({ _id: sender._id }, accounts[0]), 0);
    assert.equal(await Transaction.countDocuments({ user: sender._id, category: "Transfer" }), 1);
  } finally {
    if (sender || recipient) {
      const userIds = [sender?._id, recipient?._id].filter(Boolean);
      await Promise.all([
        Transaction.deleteMany({ user: { $in: userIds } }),
        Transfer.deleteMany({ sender: { $in: userIds } }),
        Notification.deleteMany({ user: { $in: userIds } }),
        Account.deleteMany({ user: { $in: userIds } }),
        User.deleteMany({ _id: { $in: userIds } })
      ]);
    }
    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  }
});
