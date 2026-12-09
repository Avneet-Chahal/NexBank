import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  analyzeNexShieldTransactions,
  fetchNexShieldAssessments,
  fetchNexShieldSummary
} from "../../services/nexShieldService";
import { formatCurrency } from "../../services/dashboardService";
import "./NexShield.css";

const RISK_LEVELS = ["high", "medium", "low"];
const TRANSACTION_CLASS_LABELS = {
  consumer_expense: "Consumer spending",
  consumer_income: "Income",
  transfer: "Transfers",
  savings_goal_allocation: "Savings allocations",
  other: "Other transactions"
};

const REASON_LABELS = {
  amount_deviation: "Amount pattern",
  frequency_24h_deviation: "24-hour frequency",
  frequency_7d_deviation: "7-day frequency",
  unusual_transaction_time: "Timing pattern"
};

function formatDate(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(date);
}

function getTransaction(assessment) {
  return assessment?.transaction && typeof assessment.transaction === "object"
    ? assessment.transaction
    : null;
}

function RiskIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="M12 3 21 19H3L12 3Z" />
      <path d="M12 9v4m0 3h.01" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8h.01" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
      <path d="M12 3 20 6v5.5c0 4.5-3.1 7.6-8 9.5-4.9-1.9-8-5-8-9.5V6l8-3Z" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function SparkIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" />
      <path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" />
    </svg>
  );
}

function AssessmentCard({ assessment }) {
  const transaction = getTransaction(assessment);
  const reasons = Array.isArray(assessment.reasons) ? assessment.reasons : [];
  const title = transaction?.title || transaction?.description || transaction?.category || "Ledger transaction";
  const transactionRef = transaction?.transactionId || assessment.transactionId;
  const score = Number(assessment.riskScore);
  const scorePercent = Number.isFinite(score) ? Math.min(100, Math.max(0, score)) : 0;
  const amount = transaction?.amount;
  const formattedAmount = amount !== null && amount !== undefined && Number.isFinite(Number(amount))
    ? formatCurrency(Number(amount))
    : "Unavailable";

  return (
    <article className={`nexshield-assessment nexshield-assessment--${assessment.riskLevel}`}>
      <div className="nexshield-assessment__main">
        <div className="nexshield-assessment__title-row">
          <div className="nexshield-assessment__identity">
            <h3>{title}</h3>
            <span className="nexshield-assessment__reference">
              ID: {transactionRef || "Transaction reference unavailable"}
            </span>
          </div>
          <span className={`nexshield-risk-pill nexshield-risk-pill--${assessment.riskLevel}`}>
            {assessment.riskLevel} risk
          </span>
        </div>
        <div className="nexshield-assessment__meta">
          <span><small>Date</small>{formatDate(transaction?.date || assessment.assessedAt)}</span>
          <span><small>Category</small>{transaction?.category || "Uncategorized"}</span>
          <strong><small>Amount</small>{formattedAmount}</strong>
        </div>
        <div className="nexshield-score-row">
          <div className="nexshield-score-copy">
            <span>Anomaly score</span>
            <strong>{Number.isFinite(score) ? score.toFixed(1) : "—"}<small> / 100</small></strong>
          </div>
          <div
            className="nexshield-score-track"
            role="img"
            aria-label={`Anomaly score ${Number.isFinite(score) ? score.toFixed(1) : "unavailable"} out of 100; not a fraud probability`}
          >
            <span
              className={`nexshield-score-fill nexshield-score-fill--${assessment.riskLevel}`}
              style={{ width: `${scorePercent}%` }}
            />
          </div>
        </div>
      </div>
      <details className="nexshield-assessment__reasons">
        <summary>
          <span>Detection explanation</span>
          <span className="nexshield-assessment__reasons-toggle" aria-hidden="true">⌄</span>
        </summary>
        {reasons.length ? (
          <ul>
            {reasons.map((reason, index) => (
              <li key={`${reason.code}-${index}`}>
                <span>{REASON_LABELS[reason.code] || reason.code.replaceAll("_", " ")}</span>
                <small>{reason.explanation || "A measurable deviation from comparable transaction history was detected."}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p>No material feature deviations were returned for this transaction.</p>
        )}
      </details>
    </article>
  );
}

export function NexShieldPage() {
  const [summary, setSummary] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [analysisError, setAnalysisError] = useState("");
  const [analysisStatus, setAnalysisStatus] = useState("");
  const [analysisUnscoredTransactions, setAnalysisUnscoredTransactions] = useState([]);

  const loadDashboard = useCallback(async () => {
    setError("");
    const [summaryResult, assessmentsResult] = await Promise.all([
      fetchNexShieldSummary(),
      fetchNexShieldAssessments({ limit: 100 })
    ]);

    if (!summaryResult?.success || !summaryResult.data) {
      throw new Error("NexShield summary data is unavailable.");
    }
    if (!assessmentsResult?.success || !Array.isArray(assessmentsResult.data)) {
      throw new Error("NexShield assessment data is unavailable.");
    }
    setSummary(summaryResult.data);
    setAssessments(assessmentsResult.data);
  }, []);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    Promise.all([
      fetchNexShieldSummary(),
      fetchNexShieldAssessments({ limit: 100 })
    ])
      .then(([summaryResult, assessmentsResult]) => {
        if (!active) return;
        if (!summaryResult?.success || !summaryResult.data) {
          throw new Error("NexShield summary data is unavailable.");
        }
        if (!assessmentsResult?.success || !Array.isArray(assessmentsResult.data)) {
          throw new Error("NexShield assessment data is unavailable.");
        }
        setSummary(summaryResult.data);
        setAssessments(assessmentsResult.data);
      })
      .catch((loadError) => {
        if (active) setError(loadError.message || "Unable to load NexShield data.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  const levels = summary?.levels || {};
  const riskCounts = useMemo(() => Object.fromEntries(
    RISK_LEVELS.map((level) => [level, Number(levels[level]?.count) || 0])
  ), [levels]);
  const assessmentTotal = Number(summary?.totalAssessments) || 0;
  const flaggedCount = riskCounts.high + riskCounts.medium;
  const historyCount = Number(summary?.eligibleHistoryCount) || 0;
  const requiredHistory = Number(summary?.requiredHistoryCount) || 0;
  const remainingHistory = Math.max(0, requiredHistory - historyCount);
  const historyReady = requiredHistory > 0 && historyCount >= requiredHistory;
  const unscoredClassSummary = useMemo(() => {
    const groups = new Map();
    for (const transaction of analysisUnscoredTransactions) {
      const current = groups.get(transaction.transactionClass) || {
        transactionClass: transaction.transactionClass,
        count: 0,
        available: transaction.availableClassHistory,
        required: transaction.requiredClassHistory
      };
      current.count += 1;
      groups.set(transaction.transactionClass, current);
    }
    return [...groups.values()];
  }, [analysisUnscoredTransactions]);
  const historyPercent = requiredHistory
    ? Math.min(100, (historyCount / requiredHistory) * 100)
    : 0;
  const riskDistribution = RISK_LEVELS.map((level) => ({
    level,
    count: riskCounts[level],
    percent: assessmentTotal ? (riskCounts[level] / assessmentTotal) * 100 : 0
  }));
  const mediumRisk = riskDistribution.find(({ level }) => level === "medium");
  const riskColors = { high: "#ef4444", medium: "#f59e0b", low: "#10b981" };
  let donutPosition = 0;
  const riskDonutBackground = `conic-gradient(${riskDistribution.map(({ level, percent }) => {
    const start = donutPosition;
    donutPosition += percent;
    return `${riskColors[level]} ${start}% ${donutPosition}%`;
  }).join(", ")})`;

  const handleAnalyze = async () => {
    if (isAnalyzing) return;
    setIsAnalyzing(true);
    setAnalysisError("");
    setAnalysisStatus("");
    setAnalysisUnscoredTransactions([]);
    try {
      const result = await analyzeNexShieldTransactions();
      if (!result?.success || !result.data) {
        throw new Error(result?.error?.message || "NexShield could not complete the analysis.");
      }

      if (result.status === "insufficient_history") {
        setAnalysisStatus("insufficient_history");
        setSummary((current) => ({
          ...(current || {}),
          eligibleHistoryCount: result.data.eligibleHistoryCount,
          requiredHistoryCount: result.data.requiredHistoryCount
        }));
      } else if (result.status === "insufficient_class_history") {
        setAnalysisStatus("insufficient_class_history");
        setAnalysisUnscoredTransactions(result.data.unscoredTransactions || []);
      } else if (result.status === "scored") {
        setAnalysisStatus("scored");
        setAnalysisUnscoredTransactions(result.data.unscoredTransactions || []);
      } else {
        throw new Error("NexShield returned an unsupported analysis status.");
      }
      await loadDashboard();
    } catch (analyzeError) {
      setAnalysisError(analyzeError.message || "Analysis failed. Please try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const sortedAssessments = useMemo(() => [...assessments].sort((a, b) => {
    const levelOrder = { high: 0, medium: 1, low: 2 };
    const riskOrder = (levelOrder[a.riskLevel] ?? 3) - (levelOrder[b.riskLevel] ?? 3);
    return riskOrder || Number(b.riskScore || 0) - Number(a.riskScore || 0);
  }), [assessments]);

  const renderContent = () => {
    if (isLoading) {
      return (
        <div className="nexshield-state-card" role="status">
          <span className="nexshield-spinner" />
          <h2>Loading your risk overview</h2>
          <p>Retrieving your authenticated NexBank ledger assessments.</p>
        </div>
      );
    }
    if (error) {
      return (
        <div className="nexshield-state-card nexshield-state-card--error" role="alert">
          <RiskIcon />
          <h2>NexShield is temporarily unavailable</h2>
          <p>{error}</p>
          <button type="button" className="nexshield-button nexshield-button--secondary" onClick={() => {
            setIsLoading(true);
            loadDashboard().catch((loadError) => setError(loadError.message || "Unable to load NexShield data."))
              .finally(() => setIsLoading(false));
          }}>
            Try again
          </button>
        </div>
      );
    }

    return (
      <>
        <section className="nexshield-progress" aria-live="polite">
          <div className="nexshield-progress__copy">
            <span className="nexshield-eyebrow">PERSONAL HISTORY READINESS</span>
            <div className="nexshield-progress__metrics">
              <div><strong>{historyCount.toLocaleString("en-IN")}</strong><span>Eligible transactions</span></div>
              <div><strong>{requiredHistory ? requiredHistory.toLocaleString("en-IN") : "—"}</strong><span>Minimum required</span></div>
              <span className={`nexshield-readiness-badge ${historyReady ? "nexshield-readiness-badge--ready" : ""}`}>
                {historyReady && <span aria-hidden="true">✓</span>}
                {requiredHistory ? historyReady ? "Requirement met" : "More history needed" : "Requirement unavailable"}
              </span>
            </div>
            {requiredHistory > 0 && !historyReady && (
              <p>{remainingHistory} more {remainingHistory === 1 ? "transaction is" : "transactions are"} needed before this model can assess your history.</p>
            )}
          </div>
          <div className="nexshield-progress__visual">
            <div className="nexshield-progress__track">
              <span
                style={{ width: `${historyPercent}%` }}
                role="progressbar"
                aria-label="Eligible transaction history readiness"
                aria-valuemin="0"
                aria-valuemax="100"
                aria-valuenow={Math.round(historyPercent)}
              />
            </div>
            <span>{requiredHistory ? `${Math.round(historyPercent)}% of minimum history` : "Minimum history unavailable"}</span>
          </div>
        </section>

        {analysisStatus === "insufficient_history" && (
          <div className="nexshield-notice nexshield-notice--info" role="status">
            <span className="nexshield-notice__icon">i</span>
            <div>
              <strong>More transaction history is needed</strong>
              <p>Analysis returned no new scores because the eligible history is below the required minimum. No placeholder assessments were created.</p>
            </div>
          </div>
        )}
        {analysisStatus === "insufficient_class_history" && (
          <div className="nexshield-notice nexshield-notice--info" role="status">
            <span className="nexshield-notice__icon">i</span>
            <div>
              <strong>More comparable history is needed</strong>
              <p>No transaction class had enough comparable history to fit its own model. No risk scores were assigned.</p>
              <ul>
                {unscoredClassSummary.map((group) => (
                  <li key={group.transactionClass}>
                    {TRANSACTION_CLASS_LABELS[group.transactionClass] || "Other transactions"}: {group.available} of {group.required} comparable records required ({group.count} not scored).
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {analysisStatus === "scored" && (
          <div className="nexshield-notice nexshield-notice--success" role="status">
            <span className="nexshield-notice__icon">✓</span>
            <div>
              <strong>Analysis complete</strong>
              <p>Risk assessments were generated from your eligible transaction history and saved to your NexShield assessment record.</p>
            </div>
          </div>
        )}
        {analysisStatus === "scored" && unscoredClassSummary.length > 0 && (
          <div className="nexshield-notice nexshield-notice--info" role="status">
            <span className="nexshield-notice__icon">i</span>
            <div>
              <strong>{analysisUnscoredTransactions.length} transaction{analysisUnscoredTransactions.length === 1 ? "" : "s"} not scored</strong>
              <p>These transaction classes have too few comparable records. Sparse history is not treated as suspicious.</p>
              <ul>
                {unscoredClassSummary.map((group) => (
                  <li key={group.transactionClass}>
                    {TRANSACTION_CLASS_LABELS[group.transactionClass] || "Other transactions"}: {group.available} of {group.required} comparable records required ({group.count} not scored).
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {analysisError && (
          <div className="nexshield-notice nexshield-notice--error" role="alert">
            <span className="nexshield-notice__icon">!</span>
            <div><strong>Analysis could not be completed</strong><p>{analysisError}</p></div>
          </div>
        )}

        <section className="nexshield-kpis" aria-label="Risk overview">
          <article className="nexshield-kpi nexshield-kpi--total">
            <span className="nexshield-kpi__icon"><SparkIcon /></span>
            <span className="nexshield-kpi__label">Transactions Analysed</span>
            <strong>{assessmentTotal.toLocaleString("en-IN")}</strong>
            <small>Saved model assessments</small>
          </article>
          <article className="nexshield-kpi nexshield-kpi--high">
            <span className="nexshield-kpi__icon"><RiskIcon /></span>
            <span className="nexshield-kpi__label">High Risk</span>
            <strong>{riskCounts.high.toLocaleString("en-IN")}</strong>
            <small>Requires your review</small>
          </article>
          <article className="nexshield-kpi nexshield-kpi--medium">
            <span className="nexshield-kpi__icon"><RiskIcon /></span>
            <span className="nexshield-kpi__label">Medium Risk</span>
            <strong>{riskCounts.medium.toLocaleString("en-IN")}</strong>
            <small>Unusual patterns detected</small>
          </article>
          <article className="nexshield-kpi nexshield-kpi--low">
            <span className="nexshield-kpi__icon"><span className="nexshield-check">✓</span></span>
            <span className="nexshield-kpi__label">Low Risk</span>
            <strong>{riskCounts.low.toLocaleString("en-IN")}</strong>
            <small>Within observed patterns</small>
          </article>
        </section>

        <section className="nexshield-insights-grid">
          <article className="nexshield-panel nexshield-distribution">
            <div className="nexshield-panel__heading">
              <div className="nexshield-panel__title">
                <span className="nexshield-panel__icon" aria-hidden="true"><SparkIcon /></span>
                <div><span className="nexshield-eyebrow">ASSESSMENT BREAKDOWN</span><h2>Risk Distribution</h2></div>
              </div>
              <span className="nexshield-panel__total">{assessmentTotal.toLocaleString("en-IN")} assessments</span>
            </div>
            {assessmentTotal === 0 ? (
              <div className="nexshield-inline-empty">
                <p>No risk assessments have been saved yet.</p>
                <span>Run an analysis once your eligible history reaches the required minimum.</span>
              </div>
            ) : (
              <div className="nexshield-distribution__content">
                <div className="nexshield-distribution__donut-wrap">
                  <div
                    className="nexshield-distribution__donut"
                    style={{ background: riskDonutBackground }}
                    role="img"
                    aria-label={riskDistribution.map(({ level, count, percent }) => `${level} risk: ${count} assessments, ${percent.toFixed(0)} percent`).join(", ")}
                  >
                    <div className="nexshield-distribution__donut-center">
                      <strong>{mediumRisk.percent.toFixed(0)}%</strong>
                      <span>Medium Risk</span>
                    </div>
                  </div>
                </div>
                <div className="nexshield-distribution__legend">
                  {riskDistribution.map(({ level, count, percent }) => {
                    return (
                      <div className={`nexshield-distribution__item nexshield-distribution__item--${level}`} key={level}>
                        <span><i className={`nexshield-dot nexshield-dot--${level}`} />{level} risk</span>
                        <strong>{count.toLocaleString("en-IN")}</strong>
                        <small>{percent.toFixed(0)}%</small>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </article>

          <article className="nexshield-panel nexshield-flagged-summary">
            <div className="nexshield-panel__heading">
              <div className="nexshield-panel__title">
                <span className="nexshield-panel__icon nexshield-panel__icon--review" aria-hidden="true"><RiskIcon /></span>
                <div><span className="nexshield-eyebrow">REVIEW QUEUE</span><h2>Flagged transactions</h2></div>
              </div>
              <span className="nexshield-panel__total">{flaggedCount.toLocaleString("en-IN")} to review</span>
            </div>
            <div className="nexshield-flagged-summary__breakdown">
              <span><i className="nexshield-dot nexshield-dot--high" /><strong>{riskCounts.high.toLocaleString("en-IN")}</strong>High risk</span>
              <span><i className="nexshield-dot nexshield-dot--medium" /><strong>{riskCounts.medium.toLocaleString("en-IN")}</strong>Medium risk</span>
            </div>
            <p className="nexshield-flagged-summary__note">Review recommendations only. Transactions are never automatically blocked or rejected.</p>
          </article>
        </section>

        <section className="nexshield-assessments-section">
          <div className="nexshield-section-heading">
            <span className="nexshield-section-heading__mark" aria-hidden="true"><ShieldIcon /></span>
            <div className="nexshield-section-heading__copy">
              <span className="nexshield-eyebrow">LEDGER-BASED DETECTION</span>
              <h2>Transaction assessments</h2>
              <p>Scores and explanations from the current model version.</p>
            </div>
            <span className="nexshield-section-count">{assessments.length} shown</span>
          </div>
          {sortedAssessments.length === 0 ? (
            <div className="nexshield-state-card nexshield-state-card--compact">
              <div className="nexshield-empty-mark"><SparkIcon /></div>
              <h3>{remainingHistory > 0 ? "Assessment history is not available yet" : "No assessments to display"}</h3>
              <p>
                {remainingHistory > 0
                  ? `There are ${historyCount} eligible completed transactions. ${remainingHistory} more are needed before the model can produce genuine assessments.`
                  : "No saved assessments were returned for your active ledger transactions."}
              </p>
            </div>
          ) : (
            <div className="nexshield-assessment-list">
              {sortedAssessments.map((assessment) => (
                <AssessmentCard key={assessment._id || `${assessment.transactionId}-${assessment.assessedAt}`} assessment={assessment} />
              ))}
            </div>
          )}
        </section>
      </>
    );
  };

  return (
    <div className="nexshield-page">
      <header className="nexshield-header">
        <div className="nexshield-header__copy">
          <div className="nexshield-breadcrumb"><span>Security &amp; Intelligence</span><b>/</b><strong>NexShield AI</strong></div>
          <div className="nexshield-title-line">
            <span className="nexshield-title-icon" aria-hidden="true"><ShieldIcon /></span>
            <h1>NexShield AI</h1>
          </div>
          <p>Transaction risk analysis grounded in your authenticated NexBank ledger.</p>
        </div>
        <div className="nexshield-header__actions">
          <span className="nexshield-model-tag">{summary?.modelVersion || "Isolation Forest"}</span>
          <button
            type="button"
            className="nexshield-button"
            onClick={handleAnalyze}
            disabled={isLoading || isAnalyzing}
          >
            {isAnalyzing ? <span className="nexshield-button__spinner" /> : <SparkIcon />}
            {isAnalyzing ? "Analyzing ledger…" : "Analyze Transactions"}
          </button>
        </div>
      </header>

      <div className="nexshield-transparency">
        <span className="nexshield-transparency__icon"><InfoIcon /></span>
        <div>
          <strong>Decision support only</strong>
          <p>Isolation Forest anomaly scores highlight statistical outliers in comparable transaction history. Scores are not fraud probabilities and never block, reject, or alter a transaction.</p>
        </div>
      </div>

      {renderContent()}
    </div>
  );
}

export default NexShieldPage;
