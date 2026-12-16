import apiClient from "./apiClient.js";

/**
 * NexBank Phase 7 – Statement Import & Financial Data Management Service
 */

/**
 * Upload CSV and retrieve parsed transaction preview with auto-detected columns and duplicate checks
 * @param {FormData|object} payload - FormData with 'file' or JSON with 'csvData' and 'accountId'
 */
export async function previewStatement(payload) {
  const isFormData = typeof FormData !== "undefined" && payload instanceof FormData;
  const config = isFormData ? { headers: { "Content-Type": "multipart/form-data" } } : {};
  const response = await apiClient.post("/imports/preview", payload, config);
  return response.data;
}

/**
 * Confirm and persist parsed statement transactions under an ImportBatch
 * @param {object} confirmationPayload - { accountId, filename, fileSize, transactions, columnMapping, rawHeaders, skipDuplicates }
 */
export async function confirmStatementImport(confirmationPayload) {
  const response = await apiClient.post("/imports/confirm", confirmationPayload);
  return response.data;
}

/**
 * Retrieve all statement import batches for the authenticated customer
 */
export async function fetchImportBatches() {
  const response = await apiClient.get("/imports");
  return response.data;
}

/**
 * Retrieve specific import batch details along with its imported transactions
 * @param {string} batchId
 */
export async function fetchImportBatchDetails(batchId) {
  const response = await apiClient.get(`/imports/${batchId}`);
  return response.data;
}

/**
 * Safely delete an import batch and cascade delete all transactions imported in that batch
 * @param {string} batchId
 */
export async function deleteImportBatch(batchId) {
  const response = await apiClient.delete(`/imports/${batchId}`);
  return response.data;
}

/**
 * Retrieve combined internal and external financial accounts with tracked totals
 */
export async function fetchFinancialAccounts() {
  const response = await apiClient.get("/financial-accounts");
  return response.data;
}

/**
 * Add a manual external account tracking record (labelled user-provided and unverified)
 * @param {object} accountData - { institutionName, accountNickname, accountType, maskedAccountNumber, openingBalance, openingDate }
 */
export async function createExternalAccount(accountData) {
  const response = await apiClient.post("/financial-accounts", accountData);
  return response.data;
}

/**
 * Retrieve multi-source unified financial transactions with pagination and analytics
 * @param {object} params - { sourceType, accountId, category, type, startDate, endDate, search, page, limit }
 */
export async function fetchFinancialTransactions(params = {}) {
  const response = await apiClient.get("/financial-transactions", { params });
  return response.data;
}

export default {
  previewStatement,
  confirmStatementImport,
  fetchImportBatches,
  fetchImportBatchDetails,
  deleteImportBatch,
  fetchFinancialAccounts,
  createExternalAccount,
  fetchFinancialTransactions
};
