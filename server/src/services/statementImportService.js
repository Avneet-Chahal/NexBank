import mongoose from "mongoose";
import Account from "../models/Account.js";
import ImportBatch from "../models/ImportBatch.js";
import Transaction from "../models/Transaction.js";
import { User } from "../models/User.js";
import { generateTransactionFingerprint } from "../utils/statementParser.js";

function createImportError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function normalizeReference(value) {
  return String(value || "").trim().toLowerCase();
}

function getTransactionReferences(transaction) {
  return [
    transaction.transactionId,
    transaction.reference,
    transaction.sourceReference
  ].map(normalizeReference).filter(Boolean);
}

function normalizeImportRow(row, accountNumber) {
  const amount = Number(row.amount);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
    throw createImportError(400, "Each imported transaction must have a valid amount greater than zero.");
  }

  const date = new Date(row.date || row.displayDate);
  if (Number.isNaN(date.getTime())) {
    throw createImportError(400, "Each imported transaction must have a valid date.");
  }

  const type = String(row.type || "").trim().toLowerCase();
  if (!["debit", "credit", "expense", "income"].includes(type)) {
    throw createImportError(400, "Each imported transaction must have a valid debit or credit type.");
  }

  const description = String(row.description || row.title || "").trim();
  if (description.length < 2) {
    throw createImportError(400, "Each imported transaction must have a description or title.");
  }

  const normalizedType = type === "credit" || type === "income" ? "credit" : "debit";
  const reference = String(row.reference || "").trim();
  const fingerprint = generateTransactionFingerprint({
    accountNumber,
    date,
    amount,
    type: normalizedType,
    description
  });

  let balanceAfter = null;
  if (row.balanceAfter !== null && row.balanceAfter !== undefined && row.balanceAfter !== "") {
    balanceAfter = Number(row.balanceAfter);
    if (!Number.isFinite(balanceAfter)) {
      throw createImportError(400, "Each imported balance value must be a valid number.");
    }
  }

  return {
    source: row,
    date,
    amount: Math.round(amount * 100) / 100,
    type: normalizedType,
    description,
    reference,
    fingerprint,
    balanceAfter
  };
}

function findRowsToImport(rows, existingTransactions, accountNumber) {
  const existingReferences = new Set(
    existingTransactions.flatMap(getTransactionReferences)
  );
  const existingFingerprints = new Set(
    existingTransactions.map((transaction) => transaction.hashFingerprint).filter(Boolean)
  );
  const seenReferences = new Set();
  const seenFingerprints = new Set();
  const transactionsToInsert = [];
  let duplicateCount = 0;

  for (const row of rows) {
    const normalized = normalizeImportRow(row, accountNumber);
    const referenceKey = normalizeReference(normalized.reference);
    const duplicate = (referenceKey && (
      existingReferences.has(referenceKey) ||
      seenReferences.has(referenceKey)
    )) ||
      existingFingerprints.has(normalized.fingerprint) ||
      seenFingerprints.has(normalized.fingerprint);

    if (referenceKey) seenReferences.add(referenceKey);
    seenFingerprints.add(normalized.fingerprint);

    if (duplicate) {
      duplicateCount++;
    } else {
      transactionsToInsert.push(normalized);
    }
  }

  return { transactionsToInsert, duplicateCount };
}

function isTransactionUnavailableError(error) {
  return /transaction numbers are only allowed|transactions are not supported|replica set|transaction support/i
    .test(error?.message || "");
}

function toPublicImportResult(batch, transactionsToInsert, duplicateCount, targetAccount) {
  const batchObject = batch.toJSON();
  const responsePayload = {
    batchId: batch._id,
    batch: batchObject,
    filename: batch.filename,
    importedCount: transactionsToInsert.length,
    successfulRecordsCount: transactionsToInsert.length,
    skippedDuplicates: duplicateCount,
    duplicateRecordsCount: duplicateCount,
    totalDebit: batch.totalDebitAmount,
    totalCredit: batch.totalCreditAmount,
    totalDebitAmount: batch.totalDebitAmount,
    totalCreditAmount: batch.totalCreditAmount,
    account: {
      id: targetAccount._id,
      accountNumber: targetAccount.accountNumber
    }
  };

  return responsePayload;
}

export async function confirmStatementImport({
  userId,
  accountId,
  filename = "statement.csv",
  fileSize = 0,
  transactions = [],
  columnMapping = {},
  rawHeaders = []
}) {
  if (!mongoose.isValidObjectId(userId)) {
    throw createImportError(401, "An authenticated customer account is required.");
  }
  if (!accountId) {
    throw createImportError(400, "Target accountId is required for statement confirmation.");
  }
  if (!Array.isArray(transactions)) {
    throw createImportError(400, "Imported transactions must be provided as a list.");
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const userLock = await User.updateOne(
        { _id: userId },
        { $inc: { importLedgerRevision: 1 } },
        { session, timestamps: false }
      );
      if (userLock.matchedCount !== 1) {
        throw createImportError(401, "The authenticated customer account could not be verified.");
      }

      const accountQuery = { user: userId };
      if (mongoose.isValidObjectId(accountId)) {
        accountQuery._id = accountId;
      } else {
        accountQuery.accountNumber = accountId;
      }
      const targetAccount = await Account.findOne(accountQuery).session(session);
      if (!targetAccount) {
        throw createImportError(404, "Associated account not found or access denied.");
      }

      const existingTransactions = await Transaction.find({ user: userId })
        .select("hashFingerprint transactionId reference sourceReference")
        .session(session)
        .lean();
      const { transactionsToInsert, duplicateCount } = findRowsToImport(
        transactions,
        existingTransactions,
        targetAccount.accountNumber
      );

      let totalDebit = 0;
      let totalCredit = 0;
      let minDate = null;
      let maxDate = null;

      for (const transaction of transactionsToInsert) {
        if (transaction.type === "credit") totalCredit += transaction.amount;
        else totalDebit += transaction.amount;
        if (!minDate || transaction.date < minDate) minDate = transaction.date;
        if (!maxDate || transaction.date > maxDate) maxDate = transaction.date;
      }

      const lastWithBalance = [...transactionsToInsert]
        .reverse()
        .find((transaction) => transaction.balanceAfter !== null);
      const accountBalanceBefore = Number(targetAccount.balance) || 0;

      const batch = new ImportBatch({
        user: userId,
        account: targetAccount._id,
        accountNumber: targetAccount.accountNumber,
        institutionName: targetAccount.institutionName || "External Bank",
        filename,
        fileSize: Number(fileSize) || 0,
        totalRowsParsed: transactions.length,
        successfulRecordsCount: transactionsToInsert.length,
        duplicateRecordsCount: duplicateCount,
        failedRecordsCount: 0,
        totalDebitAmount: Math.round(totalDebit * 100) / 100,
        totalCreditAmount: Math.round(totalCredit * 100) / 100,
        columnMapping,
        rawHeaders,
        status: "completed",
        dateRange: {
          start: minDate || new Date(),
          end: maxDate || new Date()
        },
        metadata: lastWithBalance && targetAccount.isExternal
          ? { accountBalanceBefore, balanceUpdated: true }
          : { balanceUpdated: false }
      });
      await batch.save({ session });

      if (transactionsToInsert.length > 0) {
        const accountLock = await Account.updateOne(
          { _id: targetAccount._id, user: userId },
          { $inc: { ledgerRevision: 1 } },
          { session }
        );
        if (accountLock.matchedCount !== 1) {
          throw createImportError(409, "The selected account changed while the import was being confirmed.");
        }

        const transactionDocuments = transactionsToInsert.map(({ source, date, amount, type, description, reference, fingerprint, balanceAfter }) => ({
          user: userId,
          account: targetAccount._id,
          accountNumber: targetAccount.accountNumber,
          transactionId: `TXN-IMP-${new mongoose.Types.ObjectId().toString().toUpperCase()}`,
          title: String(source.title || description).trim().slice(0, 80),
          description,
          merchant: source.merchant || "",
          category: String(source.category || "Other").trim().slice(0, 50) || "Other",
          subcategory: source.subcategory || "General",
          type,
          sourceReference: reference,
          allocationType: source.allocationType === "savings_goal" ? "savings_goal" : undefined,
          channel: source.channel === "Transfer" ? "Transfer" : "Online",
          amount,
          date,
          status: "Completed",
          paymentMethod: source.paymentMethod || "Bank Statement",
          sourceType: "imported",
          importBatch: batch._id,
          balanceAfter,
          hashFingerprint: fingerprint,
          rawRowData: source.rawRow || null
        }));

        await Transaction.insertMany(transactionDocuments, { session, ordered: true });

        if (lastWithBalance && targetAccount.isExternal) {
          targetAccount.balance = lastWithBalance.balanceAfter;
          await targetAccount.save({ session });
        }
      }

      result = toPublicImportResult(batch, transactionsToInsert, duplicateCount, targetAccount);
    });

    return result;
  } catch (error) {
    if (isTransactionUnavailableError(error)) {
      throw createImportError(
        503,
        "Statement imports require transaction-capable MongoDB; no import was committed."
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function revertStatementImportBatch({ batchId, userId, reason }) {
  if (!mongoose.isValidObjectId(batchId)) {
    throw createImportError(404, "Import batch not found.");
  }
  if (!mongoose.isValidObjectId(userId)) {
    throw createImportError(401, "An authenticated customer account is required.");
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const batch = await ImportBatch.findOne({ _id: batchId, user: userId }).session(session);
      if (!batch) throw createImportError(404, "Import batch not found or access denied.");

      if (String(batch.status).toLowerCase() === "reverted") {
        result = {
          batchId: batch._id,
          revertedTransactionsCount: Number(batch.metadata?.rollback?.revertedTransactionsCount) || 0,
          alreadyReverted: true
        };
        return;
      }

      const account = await Account.findOne({ _id: batch.account, user: userId }).session(session);
      const importedTransactions = await Transaction.find({
        importBatch: batch._id,
        user: userId
      }).select("_id balanceAfter isReversed").session(session);

      const hasBalanceSnapshot = Object.prototype.hasOwnProperty.call(
        batch.metadata || {},
        "accountBalanceBefore"
      );
      const balanceWasUpdated = batch.metadata?.balanceUpdated === true;
      if (
        account?.isExternal &&
        (balanceWasUpdated || importedTransactions.some((transaction) => transaction.balanceAfter !== null)) &&
        !hasBalanceSnapshot
      ) {
        throw createImportError(
          409,
          "This import changed an external account balance without a saved before-value; rollback was stopped to avoid an unsafe balance change."
        );
      }

      const reversedAt = new Date();
      const reversalReason = String(reason || "Import batch rollback").trim().slice(0, 300);
      const reversal = await Transaction.updateMany(
        { importBatch: batch._id, user: userId, isReversed: { $ne: true } },
        {
          $set: {
            status: "Reversed",
            isReversed: true,
            reversalReason,
            reversedBy: userId,
            reversedAt
          }
        },
        { session }
      );

      if (account && (reversal.modifiedCount > 0 || balanceWasUpdated)) {
        const accountLock = await Account.updateOne(
          { _id: account._id, user: userId },
          { $inc: { ledgerRevision: 1 } },
          { session }
        );
        if (accountLock.matchedCount !== 1) {
          throw createImportError(409, "The import account changed while the rollback was being recorded.");
        }

        if (balanceWasUpdated) {
          account.balance = Number(batch.metadata.accountBalanceBefore);
          await account.save({ session });
        }
      }

      batch.status = "Reverted";
      batch.metadata = {
        ...(batch.metadata || {}),
        rollback: {
          reason: reversalReason,
          revertedAt: reversedAt,
          revertedBy: userId,
          revertedTransactionsCount: reversal.modifiedCount
        }
      };
      await batch.save({ session });

      result = {
        batchId: batch._id,
        revertedTransactionsCount: reversal.modifiedCount,
        alreadyReverted: false
      };
    });

    return result;
  } catch (error) {
    if (isTransactionUnavailableError(error)) {
      throw createImportError(
        503,
        "Import rollback requires transaction-capable MongoDB; no rollback was committed."
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
}
