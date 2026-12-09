import math
import os
from collections import Counter, defaultdict
from datetime import datetime, timezone
from typing import Any

import numpy as np
from sklearn.ensemble import IsolationForest

MODEL_VERSION = "nexshield-isolation-forest-v2"
MIN_HISTORY_TRANSACTIONS = max(10, int(os.getenv("NEXSHIELD_MIN_HISTORY", "10")))
MIN_CLASS_HISTORY = 5
MEDIUM_RISK_THRESHOLD = float(os.getenv("NEXSHIELD_MEDIUM_RISK_THRESHOLD", "70"))
HIGH_RISK_THRESHOLD = float(os.getenv("NEXSHIELD_HIGH_RISK_THRESHOLD", "90"))


def _event_datetime(event: dict[str, Any]) -> datetime:
    value = event.get("date") or event.get("createdAt")
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, str):
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    else:
        raise ValueError("Each transaction must include a valid date.")

    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _robust_location_scale(values: np.ndarray) -> tuple[float, float]:
    location = float(np.median(values))
    mad = float(np.median(np.abs(values - location)))
    scale = 1.4826 * mad
    if scale <= 1e-9:
        scale = float(np.std(values))
    return location, max(scale, 1e-6)


def _rolling_counts(timestamps: list[float], window_seconds: float) -> np.ndarray:
    counts = np.zeros(len(timestamps), dtype=float)
    start = 0
    for index, timestamp in enumerate(timestamps):
        while start < index and timestamp - timestamps[start] > window_seconds:
            start += 1
        counts[index] = index - start + 1
    return counts


def _class_name(transaction: dict[str, Any]) -> str:
    value = str(transaction.get("transactionClass", "other")).strip().lower()
    if value in {
        "consumer_expense",
        "consumer_income",
        "transfer",
        "savings_goal_allocation",
    }:
        return value
    return "other"


def _extract_class_features(
    transactions: list[dict[str, Any]],
) -> tuple[np.ndarray, list[dict[str, Any]]]:
    ordered = sorted(
        transactions,
        key=lambda item: (_event_datetime(item).timestamp(), str(item.get("id", ""))),
    )
    datetimes = [_event_datetime(item) for item in ordered]
    timestamps = [item.timestamp() for item in datetimes]
    amounts = np.asarray([float(item["amount"]) for item in ordered], dtype=float)
    log_amounts = np.log1p(amounts)
    amount_baseline, amount_scale = _robust_location_scale(log_amounts)
    amount_z = (log_amounts - amount_baseline) / amount_scale
    amount_median = float(np.median(amounts))

    count_24h = _rolling_counts(timestamps, 24 * 60 * 60)
    count_7d = _rolling_counts(timestamps, 7 * 24 * 60 * 60)
    count_24h_baseline, count_24h_scale = _robust_location_scale(count_24h)
    count_7d_baseline, count_7d_scale = _robust_location_scale(count_7d)
    count_24h_z = (count_24h - count_24h_baseline) / count_24h_scale
    count_7d_z = (count_7d - count_7d_baseline) / count_7d_scale

    time_bucket_counts = Counter()
    timed_count = 0
    for event_time in datetimes:
        if event_time.hour or event_time.minute or event_time.second or event_time.microsecond:
            time_bucket_counts[(event_time.weekday(), event_time.hour)] += 1
            timed_count += 1
    has_timing_history = timed_count >= MIN_CLASS_HISTORY

    feature_rows = []
    explanations = []
    for index, (item, event_time) in enumerate(zip(ordered, datetimes)):
        has_time = int(
            has_timing_history
            and bool(event_time.hour or event_time.minute or event_time.second or event_time.microsecond)
        )
        hour_angle = 2 * math.pi * event_time.hour / 24
        weekday_angle = 2 * math.pi * event_time.weekday() / 7

        if has_time:
            time_bucket_count = time_bucket_counts[(event_time.weekday(), event_time.hour)]
            expected_bucket_count = timed_count / 168
            time_bucket_frequency = time_bucket_count / timed_count
            time_rarity = -math.log(max(time_bucket_frequency, 1 / (timed_count + 168)))
        else:
            time_bucket_count = 0
            expected_bucket_count = 0.0
            time_bucket_frequency = 0.0
            time_rarity = 0.0

        feature_rows.append(
            [
                float(log_amounts[index]),
                float(amount_z[index]),
                float(count_24h[index]),
                float(count_7d[index]),
                float(count_24h_z[index]),
                float(count_7d_z[index]),
                math.sin(hour_angle) * has_time,
                math.cos(hour_angle) * has_time,
                math.sin(weekday_angle) * has_time,
                math.cos(weekday_angle) * has_time,
                float(has_time),
                time_rarity,
            ]
        )
        explanations.append(
            {
                "id": str(item["id"]),
                "transactionClass": _class_name(item),
                "amount": float(amounts[index]),
                "amountBaseline": amount_median,
                "amountDeviation": abs(float(amount_z[index])),
                "count24h": float(count_24h[index]),
                "count24hBaseline": count_24h_baseline,
                "count24hDeviation": abs(float(count_24h_z[index])),
                "count7d": float(count_7d[index]),
                "count7dBaseline": count_7d_baseline,
                "count7dDeviation": abs(float(count_7d_z[index])),
                "timeBucketCount": int(time_bucket_count),
                "timeBucketFrequency": time_bucket_frequency,
                "expectedTimeBucketCount": expected_bucket_count,
                "timeRarity": time_rarity,
                "eventHour": event_time.hour,
                "eventWeekday": event_time.weekday(),
                "hasTime": has_time,
            }
        )

    return np.asarray(feature_rows, dtype=float), explanations


def extract_features(transactions: list[dict[str, Any]]) -> tuple[np.ndarray, list[dict[str, Any]]]:
    grouped: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for transaction in transactions:
        grouped[_class_name(transaction)].append(transaction)

    matrices = []
    details = []
    for transaction_class in sorted(grouped):
        matrix, class_details = _extract_class_features(grouped[transaction_class])
        matrices.append(matrix)
        details.extend(class_details)
    if not matrices:
        return np.empty((0, 12), dtype=float), []
    return np.vstack(matrices), details


def _risk_level(score: float) -> str:
    if score >= HIGH_RISK_THRESHOLD:
        return "high"
    if score >= MEDIUM_RISK_THRESHOLD:
        return "medium"
    return "low"


def _calibrate_anomaly_scores(decision_scores: np.ndarray) -> np.ndarray:
    """Map Isolation Forest margins to relative anomaly severity, not probability."""
    location, scale = _robust_location_scale(decision_scores)
    severity = np.maximum(0.0, (location - decision_scores) / scale)
    return 100 * severity / (1 + severity)


def _format_currency(value: float) -> str:
    return f"₹{value:,.2f}"


def _class_label(transaction_class: str) -> str:
    return {
        "consumer_expense": "consumer spending",
        "consumer_income": "income",
        "transfer": "transfer",
        "savings_goal_allocation": "savings allocation",
    }.get(transaction_class, "similar transactions")


def _class_activity_label(transaction_class: str) -> str:
    return {
        "consumer_expense": "consumer-spending",
        "consumer_income": "income",
        "transfer": "transfer",
        "savings_goal_allocation": "savings-allocation",
    }.get(transaction_class, "similar")


def _reasons(features: dict[str, Any], risk_level: str) -> list[dict[str, Any]]:
    if risk_level == "low":
        return []

    transaction_class = features["transactionClass"]
    comparable_label = _class_label(transaction_class)
    candidates = [
        {
            "code": "amount_deviation",
            "observed": features["amount"],
            "baseline": features["amountBaseline"],
            "deviation": features["amountDeviation"],
            "unit": "robust_standard_deviations",
            "explanation": (
                f"{_format_currency(features['amount'])} differs from the typical "
                f"{_format_currency(features['amountBaseline'])} amount for comparable {comparable_label} activity."
            ),
        },
        {
            "code": "frequency_24h_deviation",
            "observed": features["count24h"],
            "baseline": features["count24hBaseline"],
            "deviation": features["count24hDeviation"],
            "unit": "transactions_in_24_hours",
            "explanation": (
                f"There were {features['count24h']:.0f} comparable transactions in 24 hours; "
                f"the typical count is {features['count24hBaseline']:.1f} for {comparable_label}."
            ),
        },
        {
            "code": "frequency_7d_deviation",
            "observed": features["count7d"],
            "baseline": features["count7dBaseline"],
            "deviation": features["count7dDeviation"],
            "unit": "transactions_in_7_days",
            "explanation": (
                f"There were {features['count7d']:.0f} comparable transactions in 7 days; "
                f"the typical count is {features['count7dBaseline']:.1f} for {comparable_label}."
            ),
        },
    ]
    if features["hasTime"]:
        candidates.append(
            {
                "code": "unusual_transaction_time",
                "observed": features["timeBucketCount"],
                "baseline": features["expectedTimeBucketCount"],
                "deviation": features["timeRarity"],
                "unit": "transactions_in_weekday_hour_window",
                "explanation": (
                    f"This weekday and hour window appears in {features['timeBucketCount']} "
                    f"of {features['timedClassHistoryCount']} comparable {comparable_label} transactions."
                ),
            }
        )
    candidates = [reason for reason in candidates if reason["deviation"] > 0]
    candidates.sort(key=lambda reason: reason["deviation"], reverse=True)
    return candidates[:3]


def analyze_user_history(
    user_id: str,
    transactions: list[dict[str, Any]],
    minimum_history: int = MIN_HISTORY_TRANSACTIONS,
) -> dict[str, Any]:
    eligible = [
        item
        for item in transactions
        if str(item.get("status", "Completed")).lower() == "completed"
        and not item.get("isReversed", False)
        and str(item.get("status", "")).lower() not in {"reversed", "reverted", "cancelled", "failed"}
    ]
    if len(eligible) < minimum_history:
        return {
            "status": "insufficient_history",
            "userId": user_id,
            "modelVersion": MODEL_VERSION,
            "eligibleHistoryCount": len(eligible),
            "requiredHistoryCount": minimum_history,
            "assessments": [],
            "unscoredTransactions": [],
        }

    transactions_by_class: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for transaction in eligible:
        transactions_by_class[_class_name(transaction)].append(transaction)

    assessments = []
    unscored_transactions = []
    for transaction_class, class_transactions in sorted(transactions_by_class.items()):
        if len(class_transactions) < MIN_CLASS_HISTORY:
            unscored_transactions.extend(
                {
                    "transactionId": str(item["id"]),
                    "transactionClass": transaction_class,
                    "availableClassHistory": len(class_transactions),
                    "requiredClassHistory": MIN_CLASS_HISTORY,
                    "explanation": (
                        f"Only {len(class_transactions)} comparable {_class_activity_label(transaction_class)} "
                        f"transaction{'s' if len(class_transactions) != 1 else ''} "
                        f"{'are' if len(class_transactions) != 1 else 'is'} available; "
                        f"at least {MIN_CLASS_HISTORY} are needed. "
                        "No risk score was assigned."
                    ),
                }
                for item in class_transactions
            )
            continue

        matrix, feature_details = _extract_class_features(class_transactions)
        model = IsolationForest(
            n_estimators=200,
            contamination="auto",
            random_state=42,
            n_jobs=1,
        )
        model.fit(matrix)
        decision_scores = model.decision_function(matrix)
        risk_scores = _calibrate_anomaly_scores(decision_scores)
        ordered = sorted(
            class_transactions,
            key=lambda item: (_event_datetime(item).timestamp(), str(item.get("id", ""))),
        )
        for item, feature_detail, score in zip(ordered, feature_details, risk_scores):
            risk_score = float(np.clip(score, 0, 100))
            risk_level = _risk_level(risk_score)
            feature_detail["timedClassHistoryCount"] = sum(
                detail["hasTime"] for detail in feature_details
            )
            assessments.append(
                {
                    "transactionId": str(item["id"]),
                    "riskScore": round(risk_score, 2),
                    "riskLevel": risk_level,
                    "reasons": _reasons(feature_detail, risk_level),
                }
            )

    assessments.sort(key=lambda item: item["transactionId"])
    unscored_transactions.sort(key=lambda item: item["transactionId"])
    status = "scored" if assessments else "insufficient_class_history"
    return {
        "status": status,
        "userId": user_id,
        "modelVersion": MODEL_VERSION,
        "eligibleHistoryCount": len(eligible),
        "requiredHistoryCount": minimum_history,
        "minimumClassHistory": MIN_CLASS_HISTORY,
        "assessments": assessments,
        "unscoredTransactions": unscored_transactions,
    }
