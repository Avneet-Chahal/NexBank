import assert from "node:assert/strict";
import test from "node:test";
import {
  autoDetectColumnMapping,
  findStatementTable,
  parseAndNormalizeTransactions,
  parseCsvText,
  parseFlexibleDate
} from "../src/utils/statementParser.js";
import { isConsumerExpense } from "../../shared/financialTransactionRules.js";

const NEXBANK_ANNUAL_REPORT_CSV = `"NexBank Official Financial Report"
"Period","Annual Financial Report 2026"
"Generated At","2026-12-08T12:00:00.000Z"
"Customer","Test Customer"

"--- EXECUTIVE SUMMARY ---"
"Total Income (INR)",1000
"Consumer Expenses (INR)",949

"--- CATEGORY BREAKDOWN ---"
"Category","Amount (INR)","Percentage Share (%)","Transaction Count"
"Subscriptions",649,68.4%,1

"--- TRANSACTION LEDGER ---"
"Date","Reference","Title","Category","Type","Payment Method","Amount (INR)"
"2026-12-01","NB-REF-001","Netflix Subscription","Subscriptions","expense","Debit Card","-₹649.00"
"2026-12-02","NB-REF-002","Salary Credit","Salary","income","Bank Transfer","+₹1,000.00"
"2026-12-03","NB-REF-003","Transfer to own account","Shopping","expense (transfer)","NexBank Instant Transfer","-₹200.00"
"2026-12-04","NB-REF-004","Savings Goal Contribution","Shopping","expense (savings goal allocation)","Debit Card","-₹100.00"
"2026-12-05","NB-REF-001","Duplicate reference row","Shopping","expense","Debit Card","-₹5.00"`;

test("finds and parses the transaction table in NexBank's exported annual report CSV", () => {
  const rows = parseCsvText(NEXBANK_ANNUAL_REPORT_CSV);
  const table = findStatementTable(rows);

  assert.ok(table);
  assert.deepEqual(table.headers, [
    "Date",
    "Reference",
    "Title",
    "Category",
    "Type",
    "Payment Method",
    "Amount (INR)"
  ]);
  assert.equal(table.mapping.date, 0);
  assert.equal(table.mapping.description, 2);
  assert.equal(table.mapping.refNumber, 1);
  assert.equal(table.mapping.category, 3);
  assert.equal(table.mapping.type, 4);
  assert.equal(table.mapping.paymentMethod, 5);
  assert.equal(table.mapping.amount, 6);

  const parsed = parseAndNormalizeTransactions({
    rows: table.dataRows,
    mapping: table.mapping,
    accountNumber: "NB-TEST-ACCOUNT",
    firstRowNumber: table.headerIndex + 2
  });

  assert.equal(parsed.validTransactions.length, 5);
  assert.equal(parsed.invalidRows.length, 0);
  assert.equal(parsed.totalDebit, 949);
  assert.equal(parsed.totalCredit, 1000);
  assert.equal(parsed.validTransactions[0].type, "debit");
  assert.equal(parsed.validTransactions[0].amount, 649);
  assert.equal(parsed.validTransactions[0].reference, "NB-REF-001");
  assert.equal(parsed.validTransactions[0].paymentMethod, "Debit Card");
  assert.equal(parsed.validTransactions[1].type, "credit");
  assert.equal(parsed.validTransactions[1].amount, 1000);
  assert.equal(parsed.validTransactions[4].isDuplicate, true);

  const transfer = parsed.validTransactions[2];
  const savingsAllocation = parsed.validTransactions[3];
  assert.equal(transfer.transactionClassification, "expense (transfer)");
  assert.equal(transfer.channel, "Transfer");
  assert.equal(isConsumerExpense(transfer), false);
  assert.equal(savingsAllocation.transactionClassification, "expense (savings goal allocation)");
  assert.equal(savingsAllocation.allocationType, "savings_goal");
  assert.equal(isConsumerExpense(savingsAllocation), false);
});

test("detects whitespace- and case-varied headers and parses separate debit and credit columns", () => {
  const nexbankHeaders = [
    " transaction DATE ",
    " title ",
    " reference ",
    "CATEGORY",
    " TYPE ",
    "Payment   Method",
    " Amount ( INR ) "
  ];
  const nexbankMapping = autoDetectColumnMapping(nexbankHeaders);
  assert.deepEqual(
    [
      nexbankMapping.date,
      nexbankMapping.description,
      nexbankMapping.refNumber,
      nexbankMapping.category,
      nexbankMapping.type,
      nexbankMapping.paymentMethod,
      nexbankMapping.amount
    ],
    [0, 1, 2, 3, 4, 5, 6]
  );

  const headers = ["  TXN   DATE ", " DESCRIPTION ", " REF NO ", " Debit ", "CREDIT", "Closing Balance"];
  const mapping = autoDetectColumnMapping(headers);
  const parsed = parseAndNormalizeTransactions({
    mapping,
    accountNumber: "NB-TEST-ACCOUNT",
    rows: [
      ["2026-12-01", "Cash withdrawal", "REF-D", "1,250.00", "-", "10,000.00"],
      ["2026-12-02", "Refund", "REF-C", "-", "2,000.00", "12,000.00"]
    ]
  });

  assert.equal(mapping.date, 0);
  assert.equal(mapping.description, 1);
  assert.equal(mapping.refNumber, 2);
  assert.equal(mapping.debit, 3);
  assert.equal(mapping.credit, 4);
  assert.equal(parsed.invalidRows.length, 0);
  assert.deepEqual(parsed.validTransactions.map(({ type, amount }) => [type, amount]), [
    ["debit", 1250],
    ["credit", 2000]
  ]);
  assert.equal(parsed.validTransactions[0].reference, "REF-D");
  assert.equal(parsed.totalDebit, 1250);
  assert.equal(parsed.totalCredit, 2000);
});

test("keeps HDFC and SBI debit/credit header formats detectable", () => {
  const hdfcHeaders = [
    "Date",
    "Narration",
    "Chq./Ref.No.",
    "Value Dt",
    "Withdrawal Amt.",
    "Deposit Amt.",
    "Closing Balance"
  ];
  const hdfcMapping = autoDetectColumnMapping(hdfcHeaders);
  const hdfcParsed = parseAndNormalizeTransactions({
    mapping: hdfcMapping,
    accountNumber: "NB-TEST-ACCOUNT",
    rows: [["12/04/2026", "UPI-SWIGGY-ORDER9910-HDFC", "UPI-98120391", "12/04/2026", "1,450.50", "", "45,210.50"]]
  });

  assert.equal(hdfcMapping.debit, 4);
  assert.equal(hdfcMapping.credit, 5);
  assert.equal(hdfcParsed.validTransactions[0].amount, 1450.5);
  assert.equal(hdfcParsed.validTransactions[0].reference, "UPI-98120391");

  const sbiMapping = autoDetectColumnMapping(["Txn Date", "Description", "Ref No", "Debit", "Credit", "Balance"]);
  assert.equal(sbiMapping.date, 0);
  assert.equal(sbiMapping.description, 1);
  assert.equal(sbiMapping.debit, 3);
  assert.equal(sbiMapping.credit, 4);
});

test("reports invalid dates, blank amounts, malformed amounts, and blank descriptions by row", () => {
  const mapping = autoDetectColumnMapping([
    "Date",
    "Title",
    "Reference",
    "Amount (INR)"
  ]);
  const parsed = parseAndNormalizeTransactions({
    mapping,
    accountNumber: "NB-TEST-ACCOUNT",
    rows: [
      ["2026-02-31", "Invalid date", "REF-1", "-10.00"],
      ["2026-03-01", "Blank amount", "REF-2", ""],
      ["2026-03-02", "Malformed amount", "REF-3", "ten rupees"],
      ["2026-03-03", " ", "REF-4", "-5.00"]
    ]
  });

  assert.equal(parsed.validTransactions.length, 0);
  assert.deepEqual(
    parsed.invalidRows.map(({ rowIndex, reason }) => [rowIndex, reason]),
    [
      [2, 'Invalid or unparseable date value: "2026-02-31"'],
      [3, "Amount is blank"],
      [4, 'Invalid amount value: "ten rupees"'],
      [5, "Description or title is blank"]
    ]
  );
});

test("retains physical CSV line numbers when blank lines and report preamble rows are present", () => {
  const csv = `"NexBank Annual Report"
"Customer","Test"

"Date","Title","Amount"
"2026-02-31","Bad date","-10.00"`;
  const table = findStatementTable(parseCsvText(csv));
  const parsed = parseAndNormalizeTransactions({
    rows: table.dataRows,
    mapping: table.mapping,
    firstRowNumber: table.firstDataLineNumber
  });

  assert.equal(parsed.invalidRows[0].rowIndex, 5);
});

test("parses Excel serial dates and validates ISO calendar dates without rollover", () => {
  assert.equal(parseFlexibleDate(46023).toISOString().slice(0, 10), "2026-01-01");
  assert.equal(parseFlexibleDate("2026-12-31").toISOString().slice(0, 10), "2026-12-31");
  assert.equal(parseFlexibleDate("2026-02-31"), null);
});
