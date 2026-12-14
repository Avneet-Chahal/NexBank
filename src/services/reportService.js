import { getAuthToken } from "./authService.js";
import { API_BASE_URL } from "./apiConfig.js";

/**
 * Fetch financial report summary data matching ledger
 */
export async function fetchFinancialReport(period = "monthly", year, month, cardId = null) {
  try {
    const token = getAuthToken();
    const headers = { Accept: "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const params = new URLSearchParams({ period });
    if (year) params.append("year", year);
    if (month) params.append("month", month);
    if (cardId) params.append("cardId", cardId);

    const res = await fetch(`${API_BASE_URL}/reports/financial?${params.toString()}`, { headers });
    if (res.ok) {
      const json = await res.json();
      return json.data;
    }
  } catch (err) {
    console.warn("Financial report API unreachable:", err.message);
  }

  return {
    label: `Financial Report (${period})`,
    summary: { totalIncome: 0, totalExpense: 0, netSavings: 0, savingsRate: null, transactionCount: 0 },
    categoryBreakdown: [],
    budgetPerformance: [],
    transactions: []
  };
}

/**
 * Trigger download of CSV report
 */
export async function downloadCsvReport(period = "monthly", year, month, cardId = null) {
  const token = getAuthToken();
  const headers = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const params = new URLSearchParams({ period });
  if (year) params.append("year", year);
  if (month) params.append("month", month);
  if (cardId) params.append("cardId", cardId);

  const res = await fetch(`${API_BASE_URL}/reports/financial/csv?${params.toString()}`, { headers });
  if (!res.ok) throw new Error("Failed to export CSV report.");

  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `NexBank-Financial-Report-${period}-${year || new Date().getFullYear()}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

/**
 * Trigger download of official PDF report
 */
export async function downloadPdfReport(period = "monthly", year, month, cardId = null) {
  const token = getAuthToken();
  const headers = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const params = new URLSearchParams({ period });
  if (year) params.append("year", year);
  if (month) params.append("month", month);
  if (cardId) params.append("cardId", cardId);

  const res = await fetch(`${API_BASE_URL}/reports/financial/pdf?${params.toString()}`, { headers });
  if (!res.ok) throw new Error("Failed to export PDF report.");

  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `NexBank-Financial-Report-${period}-${year || new Date().getFullYear()}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}
