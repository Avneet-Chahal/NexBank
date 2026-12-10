import React, { useEffect, useState, useCallback } from "react";
import { useOutletContext } from "react-router-dom";
import { fetchSystemHealth } from "../../../services/adminService";
import styles from "../AdminPanel.module.css";

export function SystemHealthSection() {
  const { refreshTick } = useOutletContext() || {};
  const [health, setHealth] = useState(null);
  const [lastCheckedAt, setLastCheckedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchSystemHealth();
      if (res?.success) {
        setHealth(res.data);
        setLastCheckedAt(new Date());
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load system health.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth();
  }, [loadHealth, refreshTick]);

  const db = health?.database || {};
  const mem = health?.memory || {};
  const env = health?.environment || {};

  return (
    <div>
      {error && (
        <div className={styles.errorBanner}>
          <span>{error}</span>
          <button type="button" className={`${styles.btnSecondary} ${styles.btnSm}`} onClick={loadHealth}>
            Retry
          </button>
        </div>
      )}

      {loading && !health ? (
        <div className={styles.loadingBox}>
          <div className={styles.spinner} />
          Probing server &amp; database health...
        </div>
      ) : (
        <>
          <div className={styles.kpiGrid}>
            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>System Status</span>
                <span className={styles.kpiIcon}>💚</span>
              </div>
              <div className={styles.kpiValue} style={{ textTransform: "capitalize" }}>
                {health?.status || "Unknown"}
              </div>
              <div className={styles.kpiSub}>
                Uptime: {health?.formattedUptime || "—"}
                {lastCheckedAt
                  ? ` • Checked ${lastCheckedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`
                  : ""}
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Database Connection</span>
                <span className={styles.kpiIcon}>🗄</span>
              </div>
              <div className={styles.kpiValue}>
                {db.connected ? "Connected" : "Offline"}
              </div>
              <div className={styles.kpiSub}>
                Ping: {db.pingLatencyMs != null ? `${db.pingLatencyMs} ms` : "N/A"} ({db.databaseName})
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Heap Memory Used</span>
                <span className={styles.kpiIcon}>🧠</span>
              </div>
              <div className={styles.kpiValue}>{mem.heapUsedMB ?? 0} MB</div>
              <div className={`${styles.kpiSub} ${styles.kpiSubMuted}`}>
                of {mem.heapTotalMB ?? 0} MB heap ({mem.rssMB ?? 0} MB RSS)
              </div>
            </div>

            <div className={styles.kpiCard}>
              <div className={styles.kpiTop}>
                <span className={styles.kpiLabel}>Runtime Environment</span>
                <span className={styles.kpiIcon}>⚡</span>
              </div>
              <div className={styles.kpiValue}>{health?.nodeVersion || "—"}</div>
              <div className={`${styles.kpiSub} ${styles.kpiSubMuted}`}>
                {health?.platform} ({health?.arch}) • {env.mode}
              </div>
            </div>
          </div>

          <div className={styles.twoColGrid}>
            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>Security &amp; Configuration Flags</h2>
                  <p className={styles.cardSubtitle}>Verified without exposing secret values</p>
                </div>
              </div>
              <div className={styles.cardBody}>
                <div className={styles.detailGrid}>
                  <div>
                    <div className={styles.detailLabel}>JWT_SECRET Configured</div>
                    <div className={styles.detailVal}>
                      <span className={`${styles.badge} ${env.hasJwtSecretConfigured ? styles.badgeGreen : styles.badgeRed}`}>
                        {env.hasJwtSecretConfigured ? "Configured" : "Missing"}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className={styles.detailLabel}>MONGO_URI Configured</div>
                    <div className={styles.detailVal}>
                      <span className={`${styles.badge} ${env.hasMongoUriConfigured ? styles.badgeGreen : styles.badgeRed}`}>
                        {env.hasMongoUriConfigured ? "Configured" : "Missing"}
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className={styles.detailLabel}>API Port</div>
                    <div className={`${styles.detailVal} ${styles.mono}`}>{env.port}</div>
                  </div>
                  <div>
                    <div className={styles.detailLabel}>Server Timestamp</div>
                    <div className={styles.detailVal}>
                      {health?.serverTime ? new Date(health.serverTime).toLocaleString("en-IN") : "—"}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            <section className={styles.card}>
              <div className={styles.cardHeader}>
                <div>
                  <h2 className={styles.cardTitle}>Registered Mongoose Models</h2>
                  <p className={styles.cardSubtitle}>{health?.registeredModels?.length ?? 0} active schemas</p>
                </div>
              </div>
              <div className={styles.cardBody}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45rem" }}>
                  {(health?.registeredModels || []).map((model) => (
                    <span key={model} className={`${styles.badge} ${styles.badgeNeutral}`}>
                      {model}
                    </span>
                  ))}
                </div>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

export default SystemHealthSection;
