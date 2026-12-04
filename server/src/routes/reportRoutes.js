import { Router } from "express";
import PDFDocument from "pdfkit";
import Transaction from "../models/Transaction.js";
import Budget from "../models/Budget.js";
import User from "../models/User.js";
import { isDbConnected } from "../config/db.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

/**
 * Filter transactions by period
 */
function getPeriodDateRange(period = "monthly", year = new Date().getFullYear(), month = new Date().getMonth() + 1) {
  const y = parseInt(year, 10) || new Date().getFullYear();
  const m = parseInt(month, 10) || new Date().getMonth() + 1;

  if (period === "annual") {
    const start = new Date(Date.UTC(y, 0, 1, 0, 0, 0));
    const end = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
    return { start, end, label: `Annual Financial Report ${y}` };
  }

  // Monthly
  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
  const monthName = start.toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  return { start, end, label: `Monthly Financial Report - ${monthName} ${y}` };
}

/**
 * Compute report metrics from transactions
 */
async function computeReportData(userId, start, end, label) {
  const txs = await Transaction.find({
    user: userId,
    date: { $gte: start, $lte: end }
  }).sort({ date: 1 }).lean();

  let totalIncome = 0;
  let totalExpense = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  const categoryMap = {};

  txs.forEach((tx) => {
    const amt = Number(tx.amount) || 0;
    const type = (tx.type || "").toLowerCase();

    if (type === "income") {
      totalIncome += amt;
      incomeCount++;
    } else if (type === "expense") {
      totalExpense += amt;
      expenseCount++;

      const cat = tx.category || "Uncategorized";
      if (!categoryMap[cat]) {
        categoryMap[cat] = { category: cat, total: 0, count: 0 };
      }
      categoryMap[cat].total += amt;
      categoryMap[cat].count++;
    }
  });

  const netSavings = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? Math.round((netSavings / totalIncome) * 1000) / 10 : 0;

  const categoryBreakdown = Object.values(categoryMap)
    .map((c) => ({
      category: c.category,
      total: Math.round(c.total * 100) / 100,
      count: c.count,
      percentage: totalExpense > 0 ? Math.round((c.total / totalExpense) * 1000) / 10 : 0
    }))
    .sort((a, b) => b.total - a.total);

  // Fetch budgets
  const budgets = await Budget.find({ user: userId }).lean();
  const budgetPerformance = budgets.map((b) => {
    const catSpent = categoryMap[b.category]?.total || 0;
    const cap = Number(b.amount) || 1;
    return {
      category: b.category,
      budgeted: cap,
      actualSpent: Math.round(catSpent * 100) / 100,
      utilizationPercentage: Math.round((catSpent / cap) * 1000) / 10,
      status: catSpent > cap ? "Over Budget" : "Within Budget"
    };
  });

  return {
    label,
    startDate: start.toISOString(),
    endDate: end.toISOString(),
    summary: {
      totalIncome: Math.round(totalIncome * 100) / 100,
      incomeCount,
      totalExpense: Math.round(totalExpense * 100) / 100,
      expenseCount,
      netSavings: Math.round(netSavings * 100) / 100,
      savingsRate,
      transactionCount: txs.length
    },
    categoryBreakdown,
    budgetPerformance,
    transactions: txs
  };
}

/**
 * @route   GET /api/reports/financial
 * @desc    Get structured financial report data matching ledger
 * @access  Private
 */
router.get("/financial", requireAuth, async (req, res, next) => {
  try {
    const { period = "monthly", year, month } = req.query;
    const userId = req.user._id;

    const { start, end, label } = getPeriodDateRange(period, year, month);

    if (!isDbConnected() || !userId) {
      return res.status(200).json({
        success: true,
        source: "In-Memory Demo",
        data: {
          label,
          summary: { totalIncome: 0, totalExpense: 0, netSavings: 0, savingsRate: 0, transactionCount: 0 },
          categoryBreakdown: [],
          budgetPerformance: [],
          transactions: []
        }
      });
    }

    const report = await computeReportData(userId, start, end, label);

    return res.status(200).json({
      success: true,
      source: "MongoDB Atlas Authoritative Ledger",
      data: report,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/reports/financial/csv
 * @desc    Export financial report as CSV matching ledger
 * @access  Private
 */
router.get("/financial/csv", requireAuth, async (req, res, next) => {
  try {
    const { period = "monthly", year, month } = req.query;
    const userId = req.user._id;
    const { start, end, label } = getPeriodDateRange(period, year, month);

    const report = isDbConnected() && userId
      ? await computeReportData(userId, start, end, label)
      : {
          label,
          summary: { totalIncome: 0, totalExpense: 0, netSavings: 0, savingsRate: 0 },
          categoryBreakdown: [],
          transactions: []
        };

    const filename = `NexBank-Financial-Report-${period}-${year || new Date().getFullYear()}.csv`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    const lines = [];
    lines.push(`"NexBank Official Financial Report"`);
    lines.push(`"Period","${report.label}"`);
    lines.push(`"Generated At","${new Date().toISOString()}"`);
    lines.push(`"Customer","${req.user?.name || "Demo Customer"}"`);
    lines.push("");
    lines.push(`"--- EXECUTIVE SUMMARY ---"`);
    lines.push(`"Total Income (INR)",${report.summary.totalIncome}`);
    lines.push(`"Total Expenses (INR)",${report.summary.totalExpense}`);
    lines.push(`"Net Savings (INR)",${report.summary.netSavings}`);
    lines.push(`"Savings Rate (%)",${report.summary.savingsRate}%`);
    lines.push("");
    lines.push(`"--- CATEGORY BREAKDOWN ---"`);
    lines.push(`"Category","Amount (INR)","Percentage Share (%)","Transaction Count"`);
    report.categoryBreakdown.forEach((c) => {
      lines.push(`"${c.category}",${c.total},${c.percentage}%,${c.count}`);
    });
    lines.push("");
    lines.push(`"--- TRANSACTION LEDGER ---"`);
    lines.push(`"Date","Reference","Title","Category","Type","Payment Method","Amount (INR)"`);
    report.transactions.forEach((tx) => {
      const d = new Date(tx.date || tx.createdAt).toISOString().slice(0, 10);
      const ref = tx.transactionId || tx._id;
      const amtPrefix = tx.type === "income" ? "+" : "-";
      lines.push(
        `"${d}","${ref}","${tx.title}","${tx.category}","${tx.type}","${tx.paymentMethod || "Debit Card"}","${amtPrefix}${tx.amount}"`
      );
    });

    return res.status(200).send(lines.join("\r\n"));
  } catch (error) {
    next(error);
  }
});

/**
 * @route   GET /api/reports/financial/pdf
 * @desc    Generate and stream high-quality PDF financial report matching ledger
 * @access  Private
 */
router.get("/financial/pdf", requireAuth, async (req, res, next) => {
  try {
    const { period = "monthly", year, month } = req.query;
    const userId = req.user._id;
    const { start, end, label } = getPeriodDateRange(period, year, month);

    const report = isDbConnected() && userId
      ? await computeReportData(userId, start, end, label)
      : {
          label,
          summary: { totalIncome: 0, totalExpense: 0, netSavings: 0, savingsRate: 0, transactionCount: 0 },
          categoryBreakdown: [],
          budgetPerformance: [],
          transactions: []
        };

    const filename = `NexBank-Report-${period}-${year || new Date().getFullYear()}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);

    const doc = new PDFDocument({ margin: 40, size: "A4" });
    doc.pipe(res);

    // Header banner
    doc.rect(40, 40, 515, 60).fill("#0f172a");
    doc.fillColor("#ffffff").fontSize(20).font("Helvetica-Bold").text("NexBank", 55, 52);
    doc.fontSize(10).font("Helvetica").fillColor("#94a3b8").text("Digital Financial Intelligence & Analytics", 55, 76);

    doc.fillColor("#38bdf8").fontSize(11).font("Helvetica-Bold").text("OFFICIAL REPORT", 430, 55, { align: "right", width: 110 });
    doc.fillColor("#cbd5e1").fontSize(8).font("Helvetica").text(new Date().toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }), 430, 72, { align: "right", width: 110 });

    doc.moveDown(3);

    // Customer & Period Info
    doc.fillColor("#0f172a").fontSize(15).font("Helvetica-Bold").text(report.label, 40, 115);
    doc.fontSize(9).font("Helvetica").fillColor("#64748b").text(`Account Holder: ${req.user?.name || "Demo Customer"}  |  Currency: INR (₹)`, 40, 134);

    // Summary KPI Box
    doc.roundedRect(40, 155, 515, 65, 6).fillAndStroke("#f8fafc", "#e2e8f0");
    
    // KPI columns
    const kpiY = 168;
    // 1. Income
    doc.fillColor("#64748b").fontSize(8).font("Helvetica").text("TOTAL INCOME", 55, kpiY);
    doc.fillColor("#16a34a").fontSize(13).font("Helvetica-Bold").text(`₹${report.summary.totalIncome.toLocaleString("en-IN")}`, 55, kpiY + 14);

    // 2. Expenses
    doc.fillColor("#64748b").fontSize(8).font("Helvetica").text("TOTAL EXPENSES", 185, kpiY);
    doc.fillColor("#dc2626").fontSize(13).font("Helvetica-Bold").text(`₹${report.summary.totalExpense.toLocaleString("en-IN")}`, 185, kpiY + 14);

    // 3. Net Savings
    doc.fillColor("#64748b").fontSize(8).font("Helvetica").text("NET SAVINGS", 315, kpiY);
    const savingsColor = report.summary.netSavings >= 0 ? "#2563eb" : "#dc2626";
    doc.fillColor(savingsColor).fontSize(13).font("Helvetica-Bold").text(`₹${report.summary.netSavings.toLocaleString("en-IN")}`, 315, kpiY + 14);

    // 4. Savings Rate
    doc.fillColor("#64748b").fontSize(8).font("Helvetica").text("SAVINGS RATE", 445, kpiY);
    doc.fillColor("#0f172a").fontSize(13).font("Helvetica-Bold").text(`${report.summary.savingsRate}%`, 445, kpiY + 14);

    // Category Breakdown Table
    doc.fillColor("#0f172a").fontSize(11).font("Helvetica-Bold").text("Category Breakdown", 40, 235);
    let tableY = 252;
    doc.rect(40, tableY, 515, 20).fill("#f1f5f9");
    doc.fillColor("#475569").fontSize(8).font("Helvetica-Bold");
    doc.text("Category", 50, tableY + 6);
    doc.text("Spend (INR)", 230, tableY + 6);
    doc.text("Share (%)", 360, tableY + 6);
    doc.text("Count", 470, tableY + 6);

    tableY += 20;
    doc.font("Helvetica").fontSize(8).fillColor("#1e293b");

    const topCats = report.categoryBreakdown.slice(0, 6);
    if (topCats.length === 0) {
      doc.text("No expense transactions recorded in this period.", 50, tableY + 6);
      tableY += 20;
    } else {
      topCats.forEach((cat) => {
        doc.text(cat.category, 50, tableY + 6);
        doc.text(`₹${cat.total.toLocaleString("en-IN")}`, 230, tableY + 6);
        doc.text(`${cat.percentage}%`, 360, tableY + 6);
        doc.text(String(cat.count), 470, tableY + 6);
        tableY += 18;
      });
    }

    // Recent Transactions Ledger
    tableY += 15;
    doc.fillColor("#0f172a").fontSize(11).font("Helvetica-Bold").text("Authoritative Transaction Ledger", 40, tableY);
    tableY += 18;

    doc.rect(40, tableY, 515, 20).fill("#f1f5f9");
    doc.fillColor("#475569").fontSize(8).font("Helvetica-Bold");
    doc.text("Date", 50, tableY + 6);
    doc.text("Description", 130, tableY + 6);
    doc.text("Category", 310, tableY + 6);
    doc.text("Type", 400, tableY + 6);
    doc.text("Amount (INR)", 470, tableY + 6);

    tableY += 20;
    doc.font("Helvetica").fontSize(8);

    const displayTxs = report.transactions.slice(0, 15);
    if (displayTxs.length === 0) {
      doc.fillColor("#64748b").text("No ledger transactions found for this date range.", 50, tableY + 6);
    } else {
      displayTxs.forEach((tx) => {
        const dStr = new Date(tx.date || tx.createdAt).toISOString().slice(0, 10);
        const isInc = tx.type === "income";
        doc.fillColor("#1e293b").text(dStr, 50, tableY + 5);
        doc.text((tx.title || "Transaction").slice(0, 32), 130, tableY + 5);
        doc.text(tx.category || "General", 310, tableY + 5);
        doc.text(tx.type || "expense", 400, tableY + 5);
        doc.fillColor(isInc ? "#16a34a" : "#dc2626").text(
          `${isInc ? "+" : "-"}₹${Number(tx.amount).toLocaleString("en-IN")}`,
          470,
          tableY + 5
        );
        tableY += 16;
      });
    }

    // Footer
    doc.fontSize(7).fillColor("#94a3b8").text(
      "NexBank Digital Banking Simulation. This statement is certified from the authoritative double-entry database ledger. Generated for academic & demonstration evaluation.",
      40,
      760,
      { align: "center", width: 515 }
    );

    doc.end();
  } catch (error) {
    next(error);
  }
});

export default router;
