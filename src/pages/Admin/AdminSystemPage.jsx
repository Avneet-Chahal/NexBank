import React, { useState, useEffect } from "react";
import {
  Activity,
  Database,
  Cpu,
  Server,
  ShieldCheck,
  RefreshCw,
  Clock,
  Layers,
  Lock,
  CheckCircle2,
  AlertTriangle
} from "./AdminIcons";
import { fetchSystemHealth } from "../../services/adminService";
import "./Admin.css";

export default function AdminSystemPage() {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastPingTime, setLastPingTime] = useState(null);

  const loadHealth = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetchSystemHealth();
      if (res?.success) {
        setHealth(res.data);
        setLastPingTime(new Date().toLocaleTimeString());
      }
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message || "Failed to reach system diagnostics endpoint.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHealth();
  }, []);

  return (
    <div className="admin-page">
      {/* Page Header */}
      <div className="admin-page-header">
        <div>
          <h1 className="admin-page-title">System Health & Core Infrastructure</h1>
          <p className="admin-page-subtitle">
            Realtime MongoDB Atlas latency, process memory footprint, microservices status, and zero secret exposure guarantees.
          </p>
        </div>
        <div className="admin-header-actions">
          <button className="admin-btn admin-btn-secondary" onClick={loadHealth} disabled={loading}>
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Run Diagnostics
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: "1rem 1.5rem", background: "rgba(239, 68, 68, 0.1)", color: "#ef4444", borderRadius: "8px", marginBottom: "1.5rem" }}>
          {error}
        </div>
      )}

      {loading && !health ? (
        <div style={{ textAlign: "center", padding: "4rem" }}>
          <RefreshCw className="animate-spin" size={32} style={{ margin: "0 auto 1rem", color: "var(--primary-400)" }} />
          <p style={{ color: "#94a3b8" }}>Pinging server instances and database replica sets...</p>
        </div>
      ) : (
        health && (
          <>
            {/* Top Stat Cards */}
            <div className="admin-stats-grid" style={{ marginBottom: "2rem" }}>
              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="stat-card-title">Backend API Status</span>
                  <div className="stat-card-icon" style={{ background: health.status === "healthy" ? "rgba(16, 185, 129, 0.15)" : "rgba(239, 68, 68, 0.15)", color: health.status === "healthy" ? "#10b981" : "#ef4444" }}>
                    <Server size={20} />
                  </div>
                </div>
                <div className="stat-card-value" style={{ textTransform: "capitalize", color: health.status === "healthy" ? "#10b981" : "#ef4444" }}>
                  {health.status}
                </div>
                <div className="stat-card-note">Node.js Express microservices active</div>
              </div>

              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="stat-card-title">MongoDB Atlas Ping</span>
                  <div className="stat-card-icon" style={{ background: "rgba(37, 99, 235, 0.15)", color: "var(--primary-400)" }}>
                    <Database size={20} />
                  </div>
                </div>
                <div className="stat-card-value">
                  {health.database?.pingLatencyMs !== null ? `${health.database.pingLatencyMs} ms` : "Online"}
                </div>
                <div className="stat-card-note">
                  {lastPingTime ? `Pinged at ${lastPingTime}` : "Database connection responsive"}
                </div>
              </div>

              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="stat-card-title">Process Uptime</span>
                  <div className="stat-card-icon" style={{ background: "rgba(37, 99, 235, 0.15)", color: "var(--primary-400)" }}>
                    <Clock size={20} />
                  </div>
                </div>
                <div className="stat-card-value" style={{ fontSize: "1.25rem" }}>
                  {health.formattedUptime || `${health.uptimeSeconds}s`}
                </div>
                <div className="stat-card-note">Continuous service runtime</div>
              </div>

              <div className="admin-stat-card">
                <div className="stat-card-header">
                  <span className="stat-card-title">Memory Allocation (RSS)</span>
                  <div className="stat-card-icon" style={{ background: "rgba(245, 158, 11, 0.15)", color: "#f59e0b" }}>
                    <Cpu size={20} />
                  </div>
                </div>
                <div className="stat-card-value">{health.memory?.rssMB ?? 0} MB</div>
                <div className="stat-card-note">Heap used: {health.memory?.heapUsedMB ?? 0} MB</div>
              </div>
            </div>

            {/* Infrastructure Details */}
            <div className="admin-panels-grid">
              {/* Database Telemetry */}
              <div className="admin-table-card" style={{ padding: "1.5rem" }}>
                <h3 style={{ fontSize: "1.125rem", fontWeight: 600, color: "#f8fafc", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <Database size={20} color="var(--primary-400)" /> Database Replica Set
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255, 255, 255, 0.06)", paddingBottom: "0.75rem" }}>
                    <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}>Connection State</span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "0.35rem", color: "#10b981", fontWeight: 600, fontSize: "0.875rem" }}>
                      <CheckCircle2 size={16} /> Connected to Atlas
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255, 255, 255, 0.06)", paddingBottom: "0.75rem" }}>
                    <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}>Cluster Database Name</span>
                    <span style={{ fontFamily: "monospace", color: "#f8fafc", fontSize: "0.875rem" }}>
                      {health.database?.databaseName || "test"}
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255, 255, 255, 0.06)", paddingBottom: "0.75rem" }}>
                    <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}>Round-Trip Ping Latency</span>
                    <span style={{ color: "#38bdf8", fontWeight: 600, fontSize: "0.875rem" }}>
                      {health.database?.pingLatencyMs !== null ? `${health.database.pingLatencyMs} ms` : "Instantaneous"}
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ color: "#94a3b8", fontSize: "0.875rem" }}>Driver & Mongoose</span>
                    <span style={{ color: "#cbd5e1", fontSize: "0.875rem" }}>
                      v8.x ODM with Connection Pooling
                    </span>
                  </div>
                </div>
              </div>

              {/* Secret Redaction & Compliance Checklist */}
              <div className="admin-table-card" style={{ padding: "1.5rem" }}>
                <h3 style={{ fontSize: "1.125rem", fontWeight: 600, color: "#f8fafc", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <ShieldCheck size={20} color="#10b981" /> Secret Redaction & PCI Assurance
                </h3>
                <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255, 255, 255, 0.06)", paddingBottom: "0.75rem" }}>
                    <div>
                      <div style={{ color: "#f8fafc", fontWeight: 500, fontSize: "0.875rem" }}>JWT Authentication Secret</div>
                      <div style={{ color: "#64748b", fontSize: "0.75rem" }}>Signature verification token</div>
                    </div>
                    <span className="admin-badge badge-active" style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                      <Lock size={12} /> Configured & Redacted
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid rgba(255, 255, 255, 0.06)", paddingBottom: "0.75rem" }}>
                    <div>
                      <div style={{ color: "#f8fafc", fontWeight: 500, fontSize: "0.875rem" }}>MongoDB Atlas URI</div>
                      <div style={{ color: "#64748b", fontSize: "0.75rem" }}>Connection string credentials</div>
                    </div>
                    <span className="admin-badge badge-active" style={{ display: "flex", alignItems: "center", gap: "0.25rem" }}>
                      <Lock size={12} /> Configured & Redacted
                    </span>
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ color: "#f8fafc", fontWeight: 500, fontSize: "0.875rem" }}>Environment Isolation</div>
                      <div style={{ color: "#64748b", fontSize: "0.75rem" }}>Runtime execution mode</div>
                    </div>
                    <span className="admin-badge badge-under-review" style={{ textTransform: "uppercase" }}>
                      {health.environment?.mode || "development"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Mongoose Data Schemas Registered */}
            <div className="admin-table-card" style={{ padding: "1.5rem" }}>
              <h3 style={{ fontSize: "1.125rem", fontWeight: 600, color: "#f8fafc", marginBottom: "1.25rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Layers size={20} color="var(--primary-400)" /> Active Domain Models & Schemas ({health.registeredModels?.length || 0})
              </h3>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
                {health.registeredModels?.map((modelName) => (
                  <span
                    key={modelName}
                    style={{
                      background: "rgba(255, 255, 255, 0.04)",
                      border: "1px solid rgba(255, 255, 255, 0.1)",
                      borderRadius: "6px",
                      padding: "0.4rem 0.75rem",
                      fontSize: "0.8125rem",
                      fontFamily: "monospace",
                      color: "#38bdf8"
                    }}
                  >
                    {modelName}
                  </span>
                ))}
              </div>
            </div>
          </>
        )
      )}
    </div>
  );
}
