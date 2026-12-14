import React, { useState, useEffect, useRef } from "react";
import {
  sendChatMessage,
  fetchChatHistory,
  clearChatHistory,
  fetchProactiveInsights,
  fetchAiStatus
} from "../../services/nexAiService";
import {
  getSelectedCardId,
  SELECTED_CARD_CHANGED_EVENT
} from "../../services/cardService";
import "./NexAI.css";

const SUGGESTED_QUESTIONS = [
  "What is my current NexBank account balance?",
  "Show my latest transactions",
  "Where did I spend the most this month?",
  "How much income did I receive?",
  "What is my savings rate?",
  "How much do my recurring payments cost?",
  "How much should I save every month to reach my goal?",
  "How do I add an external account?",
  "How do I import a statement?",
  "How do I create a budget?",
  "Give me a summary of my financial health"
];

export function NexAIPage({ user, onNavigate, onLogout }) {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [providerInfo, setProviderInfo] = useState({
    provider: "rule-based",
    providerLabel: "NexAI Deterministic Rule Engine",
    isLiveLLM: false
  });
  const [proactiveInsights, setProactiveInsights] = useState([]);
  const [errorMessage, setErrorMessage] = useState("");

  const messagesEndRef = useRef(null);

  // Auto-scroll to bottom of chat
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Load provider status, chat history, and proactive insights on mount
  useEffect(() => {
    loadStatus();
    loadHistory();
    loadInsights();
  }, []);

  useEffect(() => {
    const handleCardChange = () => {
      loadHistory();
      loadInsights();
    };
    window.addEventListener(SELECTED_CARD_CHANGED_EVENT, handleCardChange);
    return () => window.removeEventListener(SELECTED_CARD_CHANGED_EVENT, handleCardChange);
  }, []);

  const loadStatus = async () => {
    try {
      const data = await fetchAiStatus();
      setProviderInfo(data);
    } catch (err) {
      console.warn("Could not fetch AI status:", err);
    }
  };

  const loadHistory = async () => {
    try {
      const data = await fetchChatHistory(getSelectedCardId());
      if (data.messages && data.messages.length > 0) {
        setMessages(data.messages);
      }
    } catch (err) {
      console.warn("Could not load chat history:", err);
    }
  };

  const loadInsights = async () => {
    try {
      const data = await fetchProactiveInsights(getSelectedCardId());
      if (data.insights) {
        setProactiveInsights(data.insights);
      }
    } catch (err) {
      console.warn("Could not load insights:", err);
    }
  };

  const handleSendMessage = async (textToSend = null) => {
    const question = (textToSend || inputText).trim();
    if (!question || isLoading) return;

    setInputText("");
    setErrorMessage("");

    // Optimistically append user message
    const tempUserMsg = {
      _id: `temp-${Date.now()}`,
      role: "user",
      content: question,
      createdAt: new Date().toISOString()
    };
    setMessages((prev) => [...prev, tempUserMsg]);
    setIsLoading(true);

    try {
      const response = await sendChatMessage(question, null, getSelectedCardId());

      const assistantMsg = {
        _id: `resp-${Date.now()}`,
        role: "assistant",
        content: response.message,
        queryType: response.queryType,
        financialData: response.financialData,
        sources: response.sources || [],
        followUps: response.followUps || [],
        provider: response.provider,
        providerLabel: response.providerLabel,
        isLiveLLM: response.isLiveLLM,
        createdAt: new Date().toISOString()
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      console.error("NexAI Chat Error:", err);
      const errorMsg = {
        _id: `err-${Date.now()}`,
        role: "assistant",
        content:
          "⚠️ **Unable to process query:** " +
          (err.response?.data?.error?.message || err.message || "An unexpected error occurred while communicating with NexAI."),
        followUps: ["Give me a summary of my financial health", "What is my savings rate?"]
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearHistory = async () => {
    if (!window.confirm("Are you sure you want to clear your NexAI conversation history?")) {
      return;
    }
    try {
      await clearChatHistory(getSelectedCardId());
      setMessages([]);
    } catch (err) {
      console.error("Failed to clear chat history:", err);
      alert("Could not clear conversation history.");
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Helper to render KPI tiles from financialData
  const renderFinancialCard = (data, queryType) => {
    if (!data) return null;

    if (queryType === "INCOME_SUMMARY" || queryType === "SAVINGS_RATE") {
      return (
        <div className="financial-answer-card">
          <div className="financial-kpi-grid">
            <div className="kpi-tile">
              <div className="kpi-tile-label">Total Inflows</div>
              <div className="kpi-tile-val green">₹{Number(data.totalIncome || 0).toLocaleString("en-IN")}</div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-label">Total Outflows</div>
              <div className="kpi-tile-val red">₹{Number(data.totalExpenses || 0).toLocaleString("en-IN")}</div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-label">Net Savings</div>
              <div className="kpi-tile-val blue">₹{Number(data.netSavings || 0).toLocaleString("en-IN")}</div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-label">Savings Rate</div>
              <div className="kpi-tile-val purple">{data.savingsRate}%</div>
            </div>
          </div>
        </div>
      );
    }

    if (queryType === "TOP_SPENDING_CATEGORIES" && data.topCategories) {
      return (
        <div className="financial-answer-card">
          <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#cbd5e1", marginBottom: "0.75rem" }}>
            Top Categories ({data.period}): Total ₹{Number(data.totalExpenditure || 0).toLocaleString("en-IN")}
          </div>
          {data.topCategories.map((cat, idx) => (
            <div key={idx} className="cat-progress-item">
              <div className="cat-progress-labels">
                <span>{cat.category}</span>
                <span>₹{Number(cat.amount).toLocaleString("en-IN")} ({cat.percentage}%)</span>
              </div>
              <div className="cat-progress-track">
                <div className="cat-progress-fill" style={{ width: `${Math.min(100, cat.percentage)}%` }} />
              </div>
            </div>
          ))}
        </div>
      );
    }

    if (queryType === "MONTH_OVER_MONTH_COMPARISON") {
      return (
        <div className="financial-answer-card">
          <div className="financial-kpi-grid">
            <div className="kpi-tile">
              <div className="kpi-tile-label">{data.priorPeriod}</div>
              <div className="kpi-tile-val">₹{Number(data.priorExpenses || 0).toLocaleString("en-IN")}</div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-label">{data.currentPeriod}</div>
              <div className="kpi-tile-val">₹{Number(data.currentExpenses || 0).toLocaleString("en-IN")}</div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-label">Net Delta</div>
              <div className={`kpi-tile-val ${data.isSpendingHigher ? "red" : "green"}`}>
                {data.isSpendingHigher ? "+" : "-"}₹{Number(Math.abs(data.expenseDelta || 0)).toLocaleString("en-IN")}
              </div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-label">% Change</div>
              <div className={`kpi-tile-val ${data.isSpendingHigher ? "red" : "green"}`}>
                {data.expensePercentChange}%
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (queryType === "WHAT_IF_SCENARIO") {
      return (
        <div className="financial-answer-card">
          <div className="financial-kpi-grid">
            <div className="kpi-tile">
              <div className="kpi-tile-label">Current Monthly</div>
              <div className="kpi-tile-val">₹{Number(data.currentMonthlySpending || 0).toLocaleString("en-IN")}</div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-label">Monthly Savings</div>
              <div className="kpi-tile-val green">+₹{Number(data.projectedMonthlySavings || 0).toLocaleString("en-IN")}</div>
            </div>
            <div className="kpi-tile">
              <div className="kpi-tile-label">Annual Savings</div>
              <div className="kpi-tile-val blue">₹{Number(data.annualProjectedSavings || 0).toLocaleString("en-IN")}</div>
            </div>
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="nexai-page">
      <main className="nexai-container">
        {/* Header & Status Bar */}
        <div className="nexai-header">
          <div className="nexai-title-group">
            <h1>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" width="28" height="28">
                <path d="M12 2a8 8 0 0 0-8 8c0 3.31 2.01 6.16 4.9 7.37L9 22l3-1.5L15 22l.1-4.63A8.001 8.001 0 0 0 12 2z" />
                <path d="M10 12h4" />
                <path d="M12 10v4" />
              </svg>
              <span>NexAI Financial Intelligence</span>
            </h1>
            <p className="nexai-subtitle">
              Ask natural-language questions about your verified transactions, statements, budgets, and savings goals
            </p>
          </div>

          <div className="nexai-provider-pill" title={`Engine: ${providerInfo.providerLabel}`}>
            <span className={`provider-dot ${providerInfo.isLiveLLM ? "llm" : ""}`} />
            <span>{providerInfo.providerLabel}</span>
          </div>
        </div>

        {/* Layout Grid */}
        <div className="nexai-layout">
          {/* Left Sidebar */}
          <aside className="nexai-sidebar">
            {/* Suggested Prompts */}
            <div className="nexai-side-card">
              <h3 className="nexai-side-title">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                  <path d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
                </svg>
                <span>Suggested Questions</span>
              </h3>
              <div className="suggested-prompts-list">
                {SUGGESTED_QUESTIONS.map((q, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className="suggested-prompt-btn"
                    onClick={() => handleSendMessage(q)}
                    disabled={isLoading}
                  >
                    "{q}"
                  </button>
                ))}
              </div>
            </div>

            {/* Proactive Intelligence Insights */}
            {proactiveInsights.length > 0 && (
              <div className="nexai-side-card">
                <h3 className="nexai-side-title">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                    <line x1="18" y1="20" x2="18" y2="10" />
                    <line x1="12" y1="20" x2="12" y2="4" />
                    <line x1="6" y1="20" x2="6" y2="14" />
                  </svg>
                  <span>Proactive Insights</span>
                </h3>
                <div className="insights-list">
                  {proactiveInsights.map((ins, idx) => (
                    <div key={idx} className={`insight-item ${ins.type || "neutral"}`}>
                      <strong>{ins.title}</strong>: {ins.message}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>

          {/* Chat Container */}
          <section className="nexai-chat-card">
            <div className="chat-messages-scroll">
              {messages.length === 0 ? (
                <div style={{ textAlign: "center", padding: "3rem 1.5rem", color: "#94a3b8" }}>
                  <div style={{
                    width: "60px",
                    height: "60px",
                    borderRadius: "50%",
                    background: "rgba(139, 92, 246, 0.15)",
                    border: "1px solid rgba(139, 92, 246, 0.3)",
                    color: "#c084fc",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    margin: "0 auto 1rem auto"
                  }}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="30" height="30">
                      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                    </svg>
                  </div>
                  <h3 style={{ color: "#f8fafc", fontSize: "1.2rem", margin: "0 0 0.5rem 0" }}>
                    How can I help with your finances today?
                  </h3>
                  <p style={{ maxWidth: "480px", margin: "0 auto 1.5rem auto", fontSize: "0.88rem", lineHeight: 1.5 }}>
                    NexAI calculates exact, authoritative metrics directly from your live accounts, statement imports, budgets, and subscriptions.
                  </p>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", justifyContent: "center", maxWidth: "600px", margin: "0 auto" }}>
                    {SUGGESTED_QUESTIONS.slice(0, 4).map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="followup-chip"
                        onClick={() => handleSendMessage(q)}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg, i) => (
                  <div key={msg._id || i} className={`chat-message-row ${msg.role}`}>
                    <div className="message-avatar">
                      {msg.role === "user" ? (
                        user?.avatar || "YOU"
                      ) : (
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
                          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                        </svg>
                      )}
                    </div>

                    <div className="message-content-wrapper">
                      <div className="message-bubble" style={{ whiteSpace: "pre-line" }}>
                        {msg.content}
                      </div>

                      {/* Embedded Financial KPI / Progress Card */}
                      {msg.role === "assistant" && msg.financialData && renderFinancialCard(msg.financialData, msg.queryType)}

                      {/* Data Sources Attribution Strip */}
                      {msg.role === "assistant" && msg.sources && msg.sources.length > 0 && (
                        <div className="sources-strip">
                          <span className="source-label-tag">Sources:</span>
                          {msg.sources.map((src, sIdx) => (
                            <span key={sIdx} className="source-badge-pill">
                              {src}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Dynamic Follow-up Suggestions */}
                      {msg.role === "assistant" && msg.followUps && msg.followUps.length > 0 && (
                        <div className="followups-strip">
                          {msg.followUps.map((chip, fIdx) => (
                            <button
                              key={fIdx}
                              type="button"
                              className="followup-chip"
                              onClick={() => handleSendMessage(chip)}
                              disabled={isLoading}
                            >
                              {chip} →
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}

              {/* Typing / Query Execution Indicator */}
              {isLoading && (
                <div className="chat-message-row assistant">
                  <div className="message-avatar">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="18" height="18">
                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                    </svg>
                  </div>
                  <div className="typing-indicator-row">
                    <div className="typing-dots">
                      <span className="typing-dot" />
                      <span className="typing-dot" />
                      <span className="typing-dot" />
                    </div>
                    <span>NexAI is aggregating authoritative database records...</span>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>

            {/* Input Bar */}
            <div className="chat-input-bar">
              {messages.length > 0 && (
                <button
                  type="button"
                  className="chat-clear-btn"
                  onClick={handleClearHistory}
                  title="Clear conversation history"
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  </svg>
                </button>
              )}

              <input
                type="text"
                className="chat-input-field"
                placeholder="Ask NexAI about your spending, savings, recurring costs, or budgets..."
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isLoading}
              />

              <button
                type="button"
                className="chat-send-btn"
                onClick={() => handleSendMessage()}
                disabled={isLoading || !inputText.trim()}
              >
                <span>Send</span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                  <line x1="22" y1="2" x2="11" y2="13" />
                  <polygon points="22 2 15 22 11 13 2 9 22 2" />
                </svg>
              </button>
            </div>
          </section>
        </div>

        {/* Educational Disclaimer Footer */}
        <footer className="nexai-disclaimer-footer">
          <strong>NexBank Academic Digital Banking Simulation:</strong> NexAI calculates figures deterministically
          from your stored personal records. AI generated summaries are advisory and informational only, and do not
          constitute certified tax, legal, credit, or investment advice.
        </footer>
      </main>
    </div>
  );
}

export default NexAIPage;
