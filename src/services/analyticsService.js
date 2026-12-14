import { getAuthToken } from "./authService.js";
import { API_BASE_URL } from "./apiConfig.js";

/**
 * Fetch financial insights, spending trends, and deterministic intelligence alerts
 */
export async function fetchFinancialInsights(cardId = null) {
  const token = getAuthToken();
  const headers = { Accept: "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const query = cardId ? `?cardId=${encodeURIComponent(cardId)}` : "";
  const response = await fetch(`${API_BASE_URL}/analytics/financial-insights${query}`, { headers });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error?.message || `Financial insights request failed (HTTP ${response.status}).`);
  }
  const data = result.data;
  if (
    !result.success ||
    !data ||
    !data.summary ||
    typeof data.summary !== "object" ||
    !data.momComparison ||
    !Array.isArray(data.monthlyTrends) ||
    !Array.isArray(data.categoryBreakdown) ||
    !Array.isArray(data.budgetUtilization)
  ) {
    throw new Error("Financial insights response did not contain ledger calculations.");
  }
  return { ...data, source: result.source };
}
