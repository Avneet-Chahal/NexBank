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
import { BillPayment } from "../src/models/BillPayment.js";
import { Notification } from "../src/models/Notification.js";
import billPaymentRoutes from "../src/routes/billPaymentRoutes.js";
import { errorHandler } from "../src/middleware/errorMiddleware.js";
import { computeAccountBalance } from "../src/services/accountBalanceService.js";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(testDirectory, "../.env") });
process.env.JWT_SECRET = process.env.JWT_SECRET || "nexbank_utility_test_secret";

test("utility payments debit only the selected active owned account", async (t) => {
  if (!process.env.MONGO_URI) {
    t.skip("MONGO_URI is required for the utility payment integration test");
    return;
  }
  await connectDB();
  if (!isDbConnected()) {
    t.skip("MongoDB is unavailable; utility payment integration test requires a reachable database");
    await disconnectDB();
    return;
  }

  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName) {
    t.skip("MongoDB transactions are unavailable; utility payment integration test requires a replica set");
    await disconnectDB();
    return;
  }

  const app = express();
  app.use(express.json());
  app.use("/api/bills", billPaymentRoutes);
  app.use(errorHandler);

  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const suffix = `${Date.now()}${Math.floor(Math.random() * 100000)}`;
  let sender;
  let otherUser;

  async function request(body, token) {
    return new Promise((resolve, reject) => {
      const request = http.request(new URL("/api/bills/pay", baseUrl), {
        method: "POST",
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
      request.write(JSON.stringify(body));
      request.end();
    });
  }

  try {
    sender = await User.create({
      name: "Utility Balance Test Sender",
      email: `utility-source-${suffix}@example.test`,
      password: "test-password-123",
      accountNumber: `US${suffix}`,
      balance: 5000,
      accountStatus: "Active"
    });
    otherUser = await User.create({
      name: "Utility Balance Test Other",
      email: `utility-other-${suffix}@example.test`,
      password: "test-password-123",
      accountNumber: `UO${suffix}`,
      balance: 1000,
      accountStatus: "Active"
    });
    const accounts = await Account.create([
      {
        user: sender._id,
        accountNumber: sender.accountNumber,
        accountType: "Savings Account",
        accountStatus: "Active",
        isPrimary: true,
        balance: 1200,
        openingBalance: 1200
      },
      {
        user: sender._id,
        accountNumber: `USX${suffix}`,
        accountType: "Current Account",
        accountStatus: "Active",
        isPrimary: false,
        balance: 300,
        openingBalance: 300
      },
      {
        user: sender._id,
        accountNumber: `USI${suffix}`,
        accountType: "Savings Account",
        accountStatus: "Dormant",
        isPrimary: false,
        balance: 1000,
        openingBalance: 1000
      },
      {
        user: otherUser._id,
        accountNumber: otherUser.accountNumber,
        accountType: "Savings Account",
        accountStatus: "Active",
        isPrimary: true,
        balance: 1000,
        openingBalance: 1000
      }
    ]);
    const token = jwt.sign(
      { id: sender._id.toString(), accountNumber: sender.accountNumber },
      process.env.JWT_SECRET,
      { expiresIn: "5m" }
    );

    const paymentPayload = {
      category: "Electricity",
      billerName: "Test Utility Provider",
      consumerNumber: `CONS-${suffix}`,
      billNumber: `INV-${suffix}`,
      amount: 200,
      paymentAccountId: accounts[1]._id,
      paymentAccount: accounts[1].accountNumber,
      otp: "123456"
    };
    const payment = await request(paymentPayload, token);
    assert.equal(payment.status, 201);
    assert.equal(payment.body.data.paymentAccountId, String(accounts[1]._id));
    assert.equal(payment.body.data.newBalance, 100);

    const billRecord = await BillPayment.findOne({ paymentId: payment.body.data.paymentId });
    const debit = await Transaction.findOne({
      user: sender._id,
      account: accounts[1]._id,
      category: "Bills & Utilities",
      amount: 200
    });
    assert.ok(billRecord);
    assert.ok(debit);
    assert.equal(billRecord.paymentAccount, accounts[1].accountNumber);
    assert.equal(String(billRecord.transaction), String(debit._id));
    assert.equal(await computeAccountBalance({ _id: sender._id }, accounts[1]), 100);
    assert.equal(await computeAccountBalance({ _id: sender._id }, accounts[0]), 1200);

    const foreignAccountPayment = await request({
      ...paymentPayload,
      paymentAccountId: accounts[3]._id,
      paymentAccount: accounts[3].accountNumber,
      billNumber: `FOREIGN-${suffix}`
    }, token);
    assert.equal(foreignAccountPayment.status, 404);

    const inactiveAccountPayment = await request({
      ...paymentPayload,
      paymentAccountId: accounts[2]._id,
      paymentAccount: accounts[2].accountNumber,
      billNumber: `INACTIVE-${suffix}`
    }, token);
    assert.equal(inactiveAccountPayment.status, 404);

    const insufficientPayment = await request({
      ...paymentPayload,
      amount: 101,
      billNumber: `INSUFFICIENT-${suffix}`
    }, token);
    assert.equal(insufficientPayment.status, 400);
    assert.match(insufficientPayment.body.error.message, /Insufficient funds/i);
    assert.equal(await Transaction.countDocuments({ user: sender._id, category: "Bills & Utilities" }), 1);
    assert.equal(await BillPayment.countDocuments({ user: sender._id }), 1);
    assert.equal(await computeAccountBalance({ _id: sender._id }, accounts[1]), 100);
  } finally {
    const userIds = [sender?._id, otherUser?._id].filter(Boolean);
    if (userIds.length) {
      await Promise.all([
        Transaction.deleteMany({ user: { $in: userIds } }),
        BillPayment.deleteMany({ user: { $in: userIds } }),
        Notification.deleteMany({ user: { $in: userIds } }),
        Account.deleteMany({ user: { $in: userIds } }),
        User.deleteMany({ _id: { $in: userIds } })
      ]);
    }
    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  }
});
