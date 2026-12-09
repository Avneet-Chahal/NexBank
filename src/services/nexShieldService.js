import apiClient from "./apiClient.js";

export async function fetchNexShieldSummary() {
  const response = await apiClient.get("/nexshield/summary");
  return response.data;
}

export async function fetchNexShieldAssessments(options = {}) {
  const response = await apiClient.get("/nexshield/assessments", {
    params: {
      page: options.page || 1,
      limit: options.limit || 100,
      riskLevel: options.riskLevel || undefined
    }
  });
  return response.data;
}

export async function analyzeNexShieldTransactions() {
  const response = await apiClient.post("/nexshield/analyze");
  return response.data;
}

export default {
  fetchNexShieldSummary,
  fetchNexShieldAssessments,
  analyzeNexShieldTransactions
};
