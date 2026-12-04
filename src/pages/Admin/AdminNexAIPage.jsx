import React, { useState, useEffect } from "react";
import {
  Bot,
  ShieldCheck,
  Cpu,
  Clock,
  AlertOctagon,
  RefreshCw,
  Sparkles,
  BarChart2,
  Lock,
  Layers
} from "./AdminIcons";
import { fetchNexAiAnalytics } from "../../services/adminService";
import "./Admin.css";

export default function AdminNexAIPage() {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAnalytics = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchNexAiAnalytics();
      if (res?.success) {
        setAnalytics(res.data);
      }
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message || "Failed to load NexAI telemetry.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, []);

  return (
    <div className="admin-page">
      {/* Page Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">NexAI Intelligent Operations & Telemetry</h1>
          <p className="admin-page-subtitle">
            Assistant engine availability, prompt injection firewall blocks, and aggregated query telemetry.
          </p>
        </div>
        <div className="admin-header-actions">
          <button className="admin-btn admin-btn-secondary" onClick={loadAnalytics} disabled={loading}>
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh Telemetry
          </button>
        </div>
      </div>

      {/* Privacy Shield Banner */}
      <div className="admin-privacy-banner">
        <div className="admin-privacy-banner__icon">
          <Lock size={24} />
        </div>
        <div>
          <h3 style={{ fontSize: "1rem", fontWeight: 600, color: "#f8fafc", margin: "0 0 0.35rem 0" }}>
            Customer Financial Privacy Shield Active
          </h3>
          <p style={{ fontSize: "0.875rem", color: "#94a3b8", margin: 0, lineHeight: 1.5 }}>
            To safeguard customer bank secrecy and comply with ethical banking guidelines, NexBank strictly prevents
            administrative eavesdropping on individual user conversations. This dashboard displays strictly
            anonymized, aggregated usage metrics, system latency, and security firewall statistics.
          </p>
        </div>
      </div>

      {error && (
        <div style={{ padding: "1rem 1.5rem", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", borderRadius: "8px", marginBottom: "1.5rem" }}>
          {error}
        </div>
      )}

      {loading && !analytics ? (
        <div style={{ textAlign: "center", padding: "4rem" }}>
          <RefreshCw className="animate-spin" size={32} style={{ margin: "0 auto 1rem", color: "var(--primary-400)" }} />
          <p style={{ color: "#94a3b8" }}>Connecting to NexAI cognitive engine telemetry...</p>
        </div>
      ) : (
        analytics && (
          <>
            {/* Metrics Overview Cards */}
            <div className="admin-stats-grid" style={{ marginBottom: "2rem" }}>
              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="stat-card-title">Total User Queries</span>
                  <div className="stat-card-icon" style={{ background: "rgba(37, 99, 235, 0.15)", color: "var(--primary-400)" }}>
                    <Bot size={20} />
                  </div>
                </div>
                <div className="stat-card-value">{analytics.totalQueries ?? 0}</div>
                <div className="stat-card-note">Inbound financial customer prompts</div>
              </div>

              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="stat-card-title">Assistant Responses</span>
                  <div className="stat-card-icon" style={{ background: "rgba(16, 185, 129, 0.15)", color: "#10b981" }}>
                    <Sparkles size={20} />
                  </div>
                </div>
                <div className="stat-card-value">{analytics.totalResponses ?? 0}</div>
                <div className="stat-card-note">Synthesized guidance messages</div>
              </div>

              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="stat-card-title">Firewall Interceptions</span>
                  <div className="stat-card-icon" style={{ background: "rgba(225, 29, 72, 0.15)", color: "#e11d48" }}>
                    <AlertOctagon size={20} />
                  </div>
                </div>
                <div className="stat-card-value">{analytics.blockedRequests ?? 0}</div>
                <div className="stat-card-note">Prompt injections neutralized</div>
              </div>

              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="stat-card-title">Average Latency</span>
                  <div className="stat-card-icon" style={{ background: "rgba(245, 158, 11, 0.15)", color: "#f59e0b" }}>
                    <Clock size={20} />
                  </div>
                </div>
                <div className="stat-card-value">{analytics.estimatedAvgLatencyMs ?? 20} ms</div>
                <div className="stat-card-note">
                  {analytics.isLiveLLM ? "Live LLM Cloud Inference" : "Ultra-fast Deterministic Dispatch"}
                </div>
              </div>
            </div>

            {/* Provider and Engine Architecture Details */}
            <div className="admin-panels-grid">
              <div className="admin-table-card" style={{ padding: "1.5rem" }}>
                <h3 style={{ fontSize: "1.125rem", fontWeight: 600, color: "#f8fafc", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <Cpu size={20} color="var(--primary-400)" /> Active Cognitive Provider
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255, 255, 255, 0.06)", paddingBottom: "0.75rem" }}>
                    <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}>Provider Type</span>
                    <span className={`admin-badge ${analytics.isLiveLLM ? "badge-active" : "badge-under-review"}`}>
                      {analytics.isLiveLLM ? "Live Generative LLM" : "Deterministic Rule Engine"}
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255, 255, 255, 0.06)", paddingBottom: "0.75rem" }}>
                    <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}>Model / Subsystem</span>
                    <span style={{ color: "#f8fafc", fontWeight: 600, fontSize: "0.875rem" }}>
                      {analytics.modelName || "NexBank Rule System v4.2"}
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255, 255, 255, 0.06)", paddingBottom: "0.75rem" }}>
                    <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}>Health & Availability</span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", color: "#10b981", fontWeight: 500, fontSize: "0.875rem" }}>
                      <ShieldCheck size={16} /> {analytics.providerAvailability || "Operational"}
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}>Fallback Redundancy</span>
                    <span style={{ color: "#38bdf8", fontSize: "0.875rem" }}>
                      Automatic Local Fallback Configured
                    </span>
                  </div>
                </div>
              </div>

              {/* Security Boundary & Guardrails */}
              <div className="admin-table-card" style={{ padding: "1.5rem" }}>
                <h3 style={{ fontSize: "1.125rem", fontWeight: 600, color: "#f8fafc", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <ShieldCheck size={20} color="#10b981" /> Guardrails & Safety Architecture
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", fontSize: "0.875rem", color: "#cbd5e1" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#10b981" }} />
                    <span><strong>Pre-flight Prompt Inspection:</strong> Scans inputs for DAN / jailbreak attacks.</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#10b981" }} />
                    <span><strong>Scoped Banking Sandbox:</strong> NexAI cannot unilaterally execute transactions.</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#10b981" }} />
                    <span><strong>Zero Secret Exposure:</strong> Customer passwords and CVVs are strictly blocked.</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: "#10b981" }} />
                    <span><strong>Deterministic Fallback:</strong> Always resilient even during cloud API outages.</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Query Types Breakdown and Daily Usage */}
            <div className="admin-panels-grid admin-panels-grid--compact">
              {/* Daily Queries */}
              <div className="admin-table-card" style={{ padding: "1.5rem" }}>
                <h3 style={{ fontSize: "1.125rem", fontWeight: 600, color: "#f8fafc", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <BarChart2 size={20} color="var(--primary-400)" /> Query Volume (Last 7 Days)
                </h3>
                {analytics.dailyUsage?.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "2rem", color: "#64748b" }}>
                    No recorded conversational prompts in this window.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                    {analytics.dailyUsage?.map((d) => (
                      <div key={d.date} style={{ display: "flex", alignItems: "center", gap: "1rem" }}>
                        <span style={{ width: "90px", fontSize: "0.8125rem", color: "#94a3b8" }}>{d.date}</span>
                        <div style={{ flex: 1, background: "rgba(255, 255, 255, 0.06)", height: "10px", borderRadius: "5px", overflow: "hidden" }}>
                          <div
                            style={{
                              width: `${Math.min(100, (d.queries / Math.max(1, analytics.totalQueries)) * 100 * 2)}%`,
                              background: "var(--primary-gradient)",
                              height: "100%",
                              borderRadius: "5px"
                            }}
                          />
                        </div>
                        <span style={{ fontSize: "0.8125rem", fontWeight: 600, color: "#f8fafc", minWidth: "30px", textAlign: "right" }}>
                          {d.queries}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Categorical Distribution */}
              <div className="admin-table-card" style={{ padding: "1.5rem" }}>
                <h3 style={{ fontSize: "1.125rem", fontWeight: 600, color: "#f8fafc", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <Layers size={20} color="#38bdf8" /> Intent & Category Breakdown
                </h3>
                {analytics.queryTypes?.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "2rem", color: "#64748b" }}>
                    No categorized conversational intents recorded yet.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                    {analytics.queryTypes?.map((q) => (
                      <div key={q.type} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255, 255, 255, 0.04)", paddingBottom: "0.5rem" }}>
                        <span style={{ fontSize: "0.875rem", color: "#cbd5e1" }}>{q.type}</span>
                        <span className="admin-badge badge-active">{q.count} responses</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
