import apiClient from "./apiClient.js";

/**
 * NexBank Phase 8 – NexAI Client Service
 */

/**
 * Send natural language question to NexAI
 * @param {string} message
 * @param {string} conversationId
 */
export async function sendChatMessage(message, conversationId = null) {
  const response = await apiClient.post("/nexai/chat", {
    message,
    conversationId
  });
  return response.data;
}

/**
 * Fetch past chat messages for authenticated customer
 */
export async function fetchChatHistory() {
  const response = await apiClient.get("/nexai/history");
  return response.data;
}

/**
 * Clear chat history
 */
export async function clearChatHistory() {
  const response = await apiClient.delete("/nexai/history");
  return response.data;
}

/**
 * Fetch proactive financial insights and health snapshot
 */
export async function fetchProactiveInsights() {
  const response = await apiClient.get("/nexai/insights");
  return response.data;
}

/**
 * Fetch active AI Provider status & capabilities
 */
export async function fetchAiStatus() {
  const response = await apiClient.get("/nexai/status");
  return response.data;
}

export default {
  sendChatMessage,
  fetchChatHistory,
  clearChatHistory,
  fetchProactiveInsights,
  fetchAiStatus
};
