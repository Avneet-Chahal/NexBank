import apiClient from "./apiClient.js";

/**
 * NexBank Phase 8 – NexAI Client Service
 */

/**
 * Send natural language question to NexAI
 * @param {string} message
 * @param {string} conversationId
 */
export async function sendChatMessage(message, conversationId = null, cardId = null) {
  const response = await apiClient.post("/nexai/chat", {
    message,
    conversationId,
    cardId
  });
  return response.data;
}

/**
 * Fetch past chat messages for authenticated customer
 */
export async function fetchChatHistory(cardId = null) {
  const query = cardId ? `?cardId=${encodeURIComponent(cardId)}` : "";
  const response = await apiClient.get(`/nexai/history${query}`);
  return response.data;
}

/**
 * Clear chat history
 */
export async function clearChatHistory(cardId = null) {
  const query = cardId ? `?cardId=${encodeURIComponent(cardId)}` : "";
  const response = await apiClient.delete(`/nexai/history${query}`);
  return response.data;
}

/**
 * Fetch proactive financial insights and health snapshot
 */
export async function fetchProactiveInsights(cardId = null) {
  const query = cardId ? `?cardId=${encodeURIComponent(cardId)}` : "";
  const response = await apiClient.get(`/nexai/insights${query}`);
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
