import { Router } from "express";
import mongoose from "mongoose";
import { requireAuth } from "../middleware/authMiddleware.js";
import { handleCsvUpload } from "../middleware/uploadMiddleware.js";
import { isDbConnected } from "../config/db.js";
import Transaction from "../models/Transaction.js";
import Account from "../models/Account.js";
import Card from "../models/Card.js";
import { computeAccountBalance } from "../services/accountBalanceService.js";
import ImportBatch from "../models/ImportBatch.js";
import {
  parseCsvText,
  autoDetectColumnMapping,
  findStatementTable,
  parseAndNormalizeTransactions
} from "../utils/statementParser.js";
import {
  confirmStatementImport,
  revertStatementImportBatch
} from "../services/statementImportService.js";
import { getActiveTransactionQuery } from "../utils/activeTransactionQuery.js";
import { isEligibleFinancialTransaction } from "../../../shared/financialTransactionRules.js";

const router = Router();

// =============================================================================
// 1. STATEMENT IMPORT WORKFLOW ENDPOINTS
// =============================================================================

/**
 * @route   POST /api/imports/preview
 * @desc    Upload & parse CSV statement, detect column mappings, check duplicates, categorize
 * @access  Private
 */
router.post("/preview", requireAuth, handleCsvUpload, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { accountId, columnMapping: customMapping } = req.body;

    if (!accountId) {
      return res.status(400).json({
        success: false,
        error: { message: "Target accountId is required for statement preview.", statusCode: 400 }
      });
    }

    if (!req.csvText || !req.csvText.trim()) {
      return res.status(400).json({
        success: false,
        error: { message: "No CSV statement content was provided.", statusCode: 400 }
      });
    }

    if (!isDbConnected()) {
      return res.status(200).json({
        success: true,
        previewTransactions: [],
        transactions: [],
        totalRowsParsed: 0,
        totalRows: 0,
        duplicateCount: 0,
        data: {
          filename: req.csvFilename || "statement.csv",
          totalRows: 0,
          previewTransactions: []
        }
      });
    }

    // Locate target account
    let targetAccount = null;
    if (mongoose.isValidObjectId(accountId)) {
      targetAccount = await Account.findOne({ _id: accountId, user: userId });
    }
    if (!targetAccount) {
      targetAccount = await Account.findOne({ accountNumber: accountId, user: userId });
    }

    if (!targetAccount) {
      return res.status(404).json({
        success: false,
        error: { message: "Target customer bank account not found.", statusCode: 404 }
      });
    }

    // Tokenize CSV rows
    const allRows = parseCsvText(req.csvText);
    if (!allRows || allRows.length < 2) {
      return res.status(400).json({
        success: false,
        error: {
          message: "CSV statement must contain at least a header row and one valid transaction row.",
          statusCode: 400
        }
      });
    }

    const statementTable = findStatementTable(allRows);
    if (!statementTable) {
      return res.status(422).json({
        success: false,
        error: {
          message: "Could not find a statement table with a recognized Date header and Description/Title or Amount/Debit/Credit column.",
          statusCode: 422,
          detectedHeaders: allRows[0] || [],
          detectedMapping: autoDetectColumnMapping(allRows[0] || [])
        }
      });
    }

    const { headers } = statementTable;
    const dataRows = statementTable.dataRows;
    let resolvedMapping = statementTable.mapping;

    if (customMapping && typeof customMapping === "object") {
      for (const [key, val] of Object.entries(customMapping)) {
        const mappingKey = key === "reference" ? "refNumber" : key;
        if (!Object.prototype.hasOwnProperty.call(resolvedMapping, mappingKey)) continue;
        if (val === "" || val === null) {
          resolvedMapping[mappingKey] = -1;
        } else if (Number.isInteger(val) && val >= 0 && val < headers.length) {
          resolvedMapping[mappingKey] = val;
        } else if (typeof val === "string") {
          const normalizeHeader = (header) =>
            String(header).replace(/\s+/g, " ").trim().toLowerCase();
          const idx = headers.findIndex((header) => normalizeHeader(header) === normalizeHeader(val));
          if (idx !== -1) resolvedMapping[mappingKey] = idx;
        }
      }
    }

    // Ensure we can identify date and at least one amount field
    const hasDate = resolvedMapping.date >= 0;

    if (!hasDate) {
      return res.status(422).json({
        success: false,
        error: {
          message:
            "Unable to detect the statement Date column. Please provide a statement with a Date header or select a recognized date column.",
          statusCode: 422,
          detectedHeaders: headers,
          detectedMapping: resolvedMapping
        }
      });
    }

    // Friendly column names mapping for client UI & test assertions
    const nameMappedColumns = {
      date: resolvedMapping.date !== -1 ? headers[resolvedMapping.date] : null,
      description: resolvedMapping.description !== -1 ? headers[resolvedMapping.description] : null,
      debit: resolvedMapping.debit !== -1 ? headers[resolvedMapping.debit] : null,
      credit: resolvedMapping.credit !== -1 ? headers[resolvedMapping.credit] : null,
      amount: resolvedMapping.amount !== -1 ? headers[resolvedMapping.amount] : null,
      type: resolvedMapping.type !== -1 ? headers[resolvedMapping.type] : null,
      category: resolvedMapping.category !== -1 ? headers[resolvedMapping.category] : null,
      paymentMethod: resolvedMapping.paymentMethod !== -1 ? headers[resolvedMapping.paymentMethod] : null,
      balance: resolvedMapping.balance !== -1 ? headers[resolvedMapping.balance] : null,
      reference: resolvedMapping.refNumber !== -1 ? headers[resolvedMapping.refNumber] : null
    };

    // Match references across the authenticated user's entire ledger. Exported
    // NexBank reports can contain records that were originally saved without an account link.
    const existingTxs = await Transaction.find({
      user: userId
    }).select("hashFingerprint transactionId reference sourceReference");

    const existingFingerprints = new Set(
      existingTxs.map((t) => t.hashFingerprint).filter(Boolean)
    );
    const existingReferences = new Set(
      existingTxs
        .flatMap((t) => [t.transactionId, t.reference, t.sourceReference])
        .map((reference) => String(reference || "").trim().toLowerCase())
        .filter(Boolean)
    );

    // Parse and normalize
    const {
      validTransactions,
      invalidRows,
      duplicateCount,
      totalDebit,
      totalCredit
    } = parseAndNormalizeTransactions({
      rows: dataRows,
      mapping: resolvedMapping,
      accountNumber: targetAccount.accountNumber,
      existingFingerprints,
      existingReferences,
      firstRowNumber: statementTable.firstDataLineNumber
    });

    const responsePayload = {
      filename: req.csvFilename || "statement.csv",
      fileSize: req.csvFileSize || Buffer.byteLength(req.csvText, "utf8"),
      account: {
        id: targetAccount._id,
        _id: targetAccount._id,
        accountNumber: targetAccount.accountNumber,
        maskedNumber: targetAccount.maskedNumber,
        nickname: targetAccount.nickname || targetAccount.accountType,
        institutionName: targetAccount.institutionName || "NexBank",
        isExternal: Boolean(targetAccount.isExternal)
      },
      rawHeaders: headers,
      columnMapping: nameMappedColumns,
      detectedMapping: resolvedMapping,
      totalRowsParsed: dataRows.length,
      totalRows: dataRows.length,
      validCount: validTransactions.length,
      duplicateCount,
      invalidCount: invalidRows.length,
      invalidRows,
      totalDebit,
      totalCredit,
      transactions: validTransactions,
      previewTransactions: validTransactions
    };

    return res.status(200).json({
      success: true,
      ...responsePayload,
      data: responsePayload,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/imports/confirm
 * @desc    Persist confirmed imported statement transactions and create ImportBatch record
 * @access  Private
 */
router.post("/confirm", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const {
      accountId,
      filename = "statement.csv",
      fileSize = 0,
      transactions = [],
      columnMapping = {},
      rawHeaders = []
    } = req.body;

    if (!accountId) {
      return res.status(400).json({
        success: false,
        error: { message: "Target accountId is required for statement confirmation.", statusCode: 400 }
      });
    }

    if (!isDbConnected()) {
      return res.status(201).json({
        success: true,
        message: "Transactions imported successfully (offline simulated).",
        batch: { _id: "BATCH-DEMO-01", successfulRecordsCount: transactions.length },
        data: {
          batchId: "BATCH-DEMO-01",
          importedCount: transactions.length
        }
      });
    }

    const responsePayload = await confirmStatementImport({
      userId,
      accountId,
      filename,
      fileSize,
      transactions,
      columnMapping,
      rawHeaders
    });

    return res.status(201).json({
      success: true,
      message: `Successfully imported ${responsePayload.importedCount} transaction(s) into ${responsePayload.account.accountNumber}.`,
      ...responsePayload,
      data: responsePayload
    });
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// 2. FINANCIAL ACCOUNTS (INTERNAL + EXTERNAL)
// =============================================================================

/**
 * @route   GET /api/financial-accounts
 * @desc    Retrieve combined list of internal NexBank accounts and manual external accounts
 * @access  Private
 */
router.get("/financial-accounts", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;

    if (isDbConnected()) {
      const allAccounts = await Account.find({ user: userId }).sort({ isPrimary: -1, createdAt: 1 });

      const internalAccounts = allAccounts.filter((a) => !a.isExternal);
      const externalAccounts = allAccounts.filter((a) => a.isExternal);

      const accountsWithBalances = await Promise.all(allAccounts.map(async (account) => {
        const accountData = account.toJSON();
        const currentBalance = account.isExternal
          ? Number(account.balance) || 0
          : await computeAccountBalance(req.user, account);

        return {
          ...accountData,
          balance: currentBalance,
          availableBalance: currentBalance,
          ledgerBalance: currentBalance
        };
      }));
      const internalBalanceById = new Map(
        accountsWithBalances
          .filter((account) => !account.isExternal)
          .map((account) => [String(account._id || account.id), Number(account.balance) || 0])
      );
      const totalInternalBalance = internalAccounts.reduce(
        (sum, account) => sum + (internalBalanceById.get(String(account._id)) || 0),
        0
      );
      const allocationTotals = await Transaction.aggregate([
        {
          $match: {
            user: new mongoose.Types.ObjectId(userId),
            allocationType: "savings_goal",
            type: "expense",
            ...getActiveTransactionQuery()
          }
        },
        { $group: { _id: null, total: { $sum: "$amount" } } }
      ]);
      const allocatedSavingsBalance = Number(allocationTotals[0]?.total || 0);
      const totalExternalBalance = externalAccounts.reduce((sum, account) => sum + (Number(account.balance) || 0), 0);
      const totalTrackedBalance = totalInternalBalance + allocatedSavingsBalance + totalExternalBalance;
      const totalInternalWealth = totalInternalBalance + allocatedSavingsBalance;

      const portfolioSummary = {
        totalTrackedWealth: Math.round(totalTrackedBalance * 100) / 100,
        totalTrackedBalance: Math.round(totalTrackedBalance * 100) / 100,
        internalWealth: Math.round(totalInternalWealth * 100) / 100,
        totalInternalWealth: Math.round(totalInternalWealth * 100) / 100,
        totalInternalBalance: Math.round(totalInternalBalance * 100) / 100,
        allocatedSavingsBalance: Math.round(allocatedSavingsBalance * 100) / 100,
        externalTrackedWealth: Math.round(totalExternalBalance * 100) / 100,
        totalExternalBalance: Math.round(totalExternalBalance * 100) / 100,
        internalCount: internalAccounts.length,
        externalCount: externalAccounts.length,
        totalAccountsCount: allAccounts.length
      };

      return res.status(200).json({
        success: true,
        accounts: accountsWithBalances,
        data: accountsWithBalances,
        portfolioSummary,
        summary: portfolioSummary,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      accounts: [],
      data: [],
      portfolioSummary: { totalTrackedWealth: 0, internalWealth: 0, externalTrackedWealth: 0 },
      summary: { totalTrackedBalance: 0, internalCount: 0, externalCount: 0 },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   POST /api/financial-accounts
 * @desc    Create a manual external financial account (clearly labelled unverified)
 * @access  Private
 */
router.post("/financial-accounts", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const {
      institutionName,
      accountNickname,
      accountType = "Savings Account",
      maskedAccountNumber,
      openingBalance = 0,
      openingDate
    } = req.body;

    if (!institutionName || institutionName.trim().length < 2) {
      return res.status(400).json({
        success: false,
        error: {
          message: "Institution name is required (minimum 2 characters).",
          statusCode: 400,
          field: "institutionName"
        }
      });
    }

    const cleanInst = institutionName.trim();
    const cleanNick = (accountNickname || `${cleanInst} Account`).trim();
    const cleanMasked = (maskedAccountNumber || `•••• ${Math.floor(1000 + Math.random() * 9000)}`).trim();
    const cleanBalance = Math.max(0, Number(openingBalance) || 0);

    // Generate unique account identifier for external accounts
    const prefix = cleanInst.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 5) || "EXT";
    const uniqueAccNumber = `EXT-${prefix}-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    if (isDbConnected()) {
      const newExternalAccount = await Account.create({
        user: userId,
        accountNumber: uniqueAccNumber,
        accountType: [
          "Savings Account",
          "Current Account",
          "Salary Account",
          "Checking Account",
          "Credit Card",
          "Loan Account",
          "Investment",
          "Other"
        ].includes(accountType)
          ? accountType
          : "Savings Account",
        nickname: cleanNick,
        isExternal: true,
        institutionName: cleanInst,
        externalBankLabel: cleanMasked,
        isVerified: false,
        unverifiedDisclaimer: "User-provided unverified financial record. Not an official NexBank account.",
        balance: cleanBalance,
        openingBalance: cleanBalance,
        openingDate: openingDate ? new Date(openingDate) : new Date(),
        accountStatus: "Active",
        isPrimary: false
      });

      const accObj = newExternalAccount.toJSON();

      return res.status(201).json({
        success: true,
        message: `External account '${cleanNick}' added successfully as an unverified tracking record.`,
        account: accObj,
        data: accObj,
        ...accObj,
        timestamp: new Date().toISOString()
      });
    }

    res.status(201).json({
      success: true,
      message: "External account created (Demo mode).",
      account: {
        accountNumber: uniqueAccNumber,
        institutionName: cleanInst,
        isExternal: true,
        isVerified: false
      },
      data: {
        accountNumber: uniqueAccNumber,
        institutionName: cleanInst,
        isExternal: true,
        isVerified: false
      }
    });
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// 3. UNIFIED MULTI-SOURCE FINANCIAL TRANSACTIONS
// =============================================================================

/**
 * @route   GET /api/financial-transactions
 * @desc    Retrieve unified transactions from internal, statement imports, and manual entries
 * @access  Private
 */
router.get("/financial-transactions", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const {
      sourceType,
      accountId,
      category,
      type,
      startDate,
      endDate,
      search,
      cardId,
      page = 1,
      limit = 20
    } = req.query;

    if (isDbConnected()) {
      const query = { user: userId };

      if (cardId) {
        if (!mongoose.isValidObjectId(cardId)) {
          return res.status(400).json({ success: false, error: { message: "Invalid card selection.", statusCode: 400 } });
        }
        const selectedCard = await Card.findOne({ _id: cardId, user: userId });
        if (!selectedCard) {
          return res.status(404).json({ success: false, error: { message: "Selected card not found.", statusCode: 404 } });
        }
        if (!selectedCard.isPrimary) query.cardId = selectedCard._id;
      }

      if (sourceType && sourceType !== "all") {
        query.sourceType = sourceType;
      }
      if (accountId && mongoose.isValidObjectId(accountId)) {
        query.account = accountId;
      }
      if (category && category !== "all") {
        query.category = category;
      }
      if (type && type !== "all") {
        query.type = type;
      }
      if (startDate || endDate) {
        query.date = {};
        if (startDate) query.date.$gte = new Date(startDate);
        if (endDate) query.date.$lte = new Date(endDate);
      }
      if (search && search.trim()) {
        const s = search.trim();
        query.$or = [
          { title: { $regex: s, $options: "i" } },
          { description: { $regex: s, $options: "i" } },
          { merchant: { $regex: s, $options: "i" } }
        ];
      }

      const pageNum = Math.max(1, parseInt(page, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
      const skip = (pageNum - 1) * limitNum;

      const [transactions, totalCount] = await Promise.all([
        Transaction.find(query)
          .populate("account", "accountNumber nickname accountType institutionName isExternal")
          .sort({ date: -1 })
          .skip(skip)
          .limit(limitNum),
        Transaction.countDocuments(query)
      ]);

      // Calculate aggregated analytics across all matching transactions
      const allMatching = await Transaction.find(query).select("type amount category status isReversed sourceType allocationType");
      let totalInflow = 0;
      let totalOutflow = 0;
      const categoryBreakdown = {};

      allMatching.forEach((t) => {
        if (!isEligibleFinancialTransaction(t) || t.allocationType === "savings_goal") return;
        const amt = Number(t.amount) || 0;
        if (t.type === "credit" || t.type === "income") {
          totalInflow += amt;
        } else {
          totalOutflow += amt;
        }

        const cat = t.category || "Other";
        categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + amt;
      });

      const analytics = {
        totalInflow: Math.round(totalInflow * 100) / 100,
        totalOutflow: Math.round(totalOutflow * 100) / 100,
        netPosition: Math.round((totalInflow - totalOutflow) * 100) / 100,
        categoryBreakdown
      };

      return res.status(200).json({
        success: true,
        transactions,
        data: transactions,
        pagination: {
          totalCount,
          currentPage: pageNum,
          totalPages: Math.ceil(totalCount / limitNum),
          limit: limitNum
        },
        analytics,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      transactions: [],
      data: [],
      pagination: { totalCount: 0, currentPage: 1, totalPages: 1 },
      analytics: { totalInflow: 0, totalOutflow: 0, netPosition: 0, categoryBreakdown: {} }
    });
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// 4. IMPORT BATCHES AUDIT & MANAGEMENT ENDPOINTS
// =============================================================================

/**
 * @route   GET /api/imports
 * @desc    Retrieve all statement import batches for the authenticated customer
 * @access  Private
 */
router.get("/", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;

    if (isDbConnected()) {
      const batches = await ImportBatch.find({ user: userId })
        .populate("account", "accountNumber nickname accountType institutionName isExternal")
        .sort({ importDate: -1 });

      return res.status(200).json({
        success: true,
        count: batches.length,
        batches,
        data: batches,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      count: 0,
      batches: [],
      data: [],
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/imports/:id
 * @desc    Get import batch details and its associated imported transactions
 * @access  Private
 */
router.get("/:id", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        error: { message: "Import batch not found.", statusCode: 404 }
      });
    }

    if (isDbConnected()) {
      const batch = await ImportBatch.findOne({ _id: id, user: userId }).populate(
        "account",
        "accountNumber nickname accountType institutionName isExternal"
      );

      if (!batch) {
        return res.status(404).json({
          success: false,
          error: { message: "Import batch not found or access denied.", statusCode: 404 }
        });
      }

      const transactions = await Transaction.find({
        importBatch: batch._id,
        user: userId
      }).sort({ date: -1 });

      return res.status(200).json({
        success: true,
        batch,
        transactions,
        data: {
          batch,
          transactions,
          count: transactions.length
        },
        timestamp: new Date().toISOString()
      });
    }

    res.status(404).json({
      success: false,
      error: { message: "Batch not found.", statusCode: 404 }
    });
  } catch (error) {
    next(error);
  }
});

router.post("/:id/revert", requireAuth, async (req, res, next) => {
  try {
    const result = await revertStatementImportBatch({
      batchId: req.params.id,
      userId: req.user._id || req.user.id,
      reason: req.body?.reason
    });

    return res.status(200).json({
      success: true,
      message: result.alreadyReverted
        ? "This import batch has already been reverted."
        : `Import batch rollback completed; ${result.revertedTransactionsCount} transaction(s) were marked reversed.`,
      ...result,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   DELETE /api/imports/:id
 * @desc    Safely delete an import batch and cascade delete all transactions imported in that batch
 * @access  Private
 */
router.delete("/:id", requireAuth, async (req, res, next) => {
  try {
    const userId = req.user._id || req.user.id;
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(404).json({
        success: false,
        error: { message: "Import batch not found.", statusCode: 404 }
      });
    }

    if (isDbConnected()) {
      const batch = await ImportBatch.findOne({ _id: id, user: userId });
      if (!batch) {
        return res.status(404).json({
          success: false,
          error: { message: "Import batch not found or access denied.", statusCode: 404 }
        });
      }

      // Cascade remove only transactions belonging to this import batch and this customer
      const deleteResult = await Transaction.deleteMany({
        importBatch: batch._id,
        user: userId
      });

      // Remove the import batch record
      await ImportBatch.deleteOne({ _id: batch._id });

      return res.status(200).json({
        success: true,
        message: `Import batch '${batch.filename}' and ${deleteResult.deletedCount} associated transaction(s) have been deleted.`,
        deletedTransactionsCount: deleteResult.deletedCount,
        batchId: id,
        timestamp: new Date().toISOString()
      });
    }

    res.status(200).json({
      success: true,
      message: "Import batch deleted (Demo mode).",
      deletedTransactionsCount: 0,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

export default router;
