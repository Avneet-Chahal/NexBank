import unittest
from datetime import datetime, timedelta, timezone

import numpy as np
from pydantic import ValidationError

from app.analyzer import (
    HIGH_RISK_THRESHOLD,
    MEDIUM_RISK_THRESHOLD,
    MIN_CLASS_HISTORY,
    MIN_HISTORY_TRANSACTIONS,
    MODEL_VERSION,
    _calibrate_anomaly_scores,
    analyze_user_history,
    extract_features,
)
from app.main import AnalyzeRequest, TransactionInput, analyze


def make_transactions(
    count: int,
    transaction_class: str = "consumer_expense",
    amount: float = 100,
    interval_days: int = 2,
    start: datetime | None = None,
    id_prefix: str = "txn",
) -> list[dict]:
    first_date = start or datetime(2026, 1, 1, 10, tzinfo=timezone.utc)
    return [
        {
            "id": f"{id_prefix}-{index}",
            "amount": amount + (index % 7) * 5,
            "date": (first_date + timedelta(days=index * interval_days)).isoformat(),
            "type": "income" if transaction_class == "consumer_income" else "expense",
            "category": "Income" if transaction_class == "consumer_income" else "Shopping",
            "transactionClass": transaction_class,
            "status": "Completed",
            "isReversed": False,
        }
        for index in range(count)
    ]


class NexShieldAnalyzerTests(unittest.TestCase):
    def test_v2_minimums_and_risk_cutoffs_remain_unchanged(self):
        self.assertEqual(MODEL_VERSION, "nexshield-isolation-forest-v2")
        self.assertEqual(MIN_HISTORY_TRANSACTIONS, 10)
        self.assertEqual(MIN_CLASS_HISTORY, 5)
        self.assertEqual(MEDIUM_RISK_THRESHOLD, 70)
        self.assertEqual(HIGH_RISK_THRESHOLD, 90)

    def test_insufficient_global_history_returns_no_assessments(self):
        result = analyze_user_history("user-1", make_transactions(9))

        self.assertEqual(result["status"], "insufficient_history")
        self.assertEqual(result["assessments"], [])
        self.assertEqual(result["unscoredTransactions"], [])
        self.assertEqual(result["eligibleHistoryCount"], 9)
        self.assertEqual(result["requiredHistoryCount"], 10)

    def test_ten_comparable_transactions_meet_global_and_class_minimums(self):
        result = analyze_user_history("user-1", make_transactions(10))

        self.assertEqual(result["status"], "scored")
        self.assertEqual(result["eligibleHistoryCount"], 10)
        self.assertEqual(result["requiredHistoryCount"], 10)
        self.assertEqual(len(result["assessments"]), 10)
        self.assertEqual(result["unscoredTransactions"], [])

    def test_salary_with_sparse_income_history_is_not_scored_as_suspicious(self):
        transactions = make_transactions(10)
        salary = {
            "id": "salary",
            "amount": 50000,
            "date": "2026-03-01T10:00:00+00:00",
            "type": "income",
            "category": "Salary",
            "transactionClass": "consumer_income",
            "status": "Completed",
            "isReversed": False,
        }
        transactions.append(salary)

        result = analyze_user_history("user-1", transactions)
        salary_result = next(
            item for item in result["unscoredTransactions"]
            if item["transactionId"] == "salary"
        )

        self.assertEqual(result["status"], "scored")
        self.assertNotIn("salary", {item["transactionId"] for item in result["assessments"]})
        self.assertEqual(salary_result["availableClassHistory"], 1)
        self.assertEqual(salary_result["requiredClassHistory"], MIN_CLASS_HISTORY)
        self.assertIn("No risk score was assigned", salary_result["explanation"])

    def test_category_changes_do_not_change_normal_shopping_assessments(self):
        ordinary = make_transactions(10)
        renamed_category = [dict(item) for item in ordinary]
        renamed_category[-1]["category"] = "Rare One-off Label"

        ordinary_result = analyze_user_history("user-1", ordinary)
        renamed_result = analyze_user_history("user-1", renamed_category)
        ordinary_scores = {
            item["transactionId"]: (item["riskScore"], item["riskLevel"])
            for item in ordinary_result["assessments"]
        }
        renamed_scores = {
            item["transactionId"]: (item["riskScore"], item["riskLevel"])
            for item in renamed_result["assessments"]
        }

        self.assertEqual(ordinary_scores, renamed_scores)
        matrix, details = extract_features(renamed_category)
        self.assertEqual(matrix.shape[0], 10)
        self.assertTrue(all("categoryFrequency" not in item for item in details))
        self.assertTrue(all("transactionTypeFrequency" not in item for item in details))
        self.assertTrue(all("transactionClassFrequency" not in item for item in details))

    def test_amount_baselines_are_calculated_within_each_transaction_class(self):
        expenses = make_transactions(8, amount=100)
        incomes = make_transactions(6, "consumer_income", amount=50000)
        matrix, details = extract_features(expenses + incomes)
        income_details = [item for item in details if item["transactionClass"] == "consumer_income"]
        expense_details = [item for item in details if item["transactionClass"] == "consumer_expense"]

        self.assertEqual(matrix.shape[0], 14)
        self.assertEqual(income_details[0]["amountBaseline"], float(np.median([item["amount"] for item in incomes])))
        self.assertEqual(expense_details[0]["amountBaseline"], float(np.median([item["amount"] for item in expenses])))
        self.assertGreater(income_details[0]["amountBaseline"], expense_details[0]["amountBaseline"])

    def test_unusually_small_amount_retains_comparable_amount_evidence(self):
        transactions = make_transactions(10)
        transactions[-1]["amount"] = 1
        _, details = extract_features(transactions)
        smallest = next(item for item in details if item["id"] == transactions[-1]["id"])
        other_deviations = [item["amountDeviation"] for item in details if item["id"] != smallest["id"]]

        self.assertLess(smallest["amount"], smallest["amountBaseline"])
        self.assertGreater(smallest["amountDeviation"], max(other_deviations))

    def test_burst_frequency_is_measured_within_its_transaction_class(self):
        transactions = make_transactions(7, interval_days=4)
        burst_start = datetime(2026, 2, 1, 10, tzinfo=timezone.utc)
        transactions.extend(
            make_transactions(3, start=burst_start, interval_days=0)
        )
        for index, transaction in enumerate(transactions[-3:]):
            transaction["id"] = f"burst-{index}"

        _, details = extract_features(transactions)
        burst_counts = [item["count24h"] for item in details if item["id"].startswith("burst-")]
        baseline_counts = [item["count24h"] for item in details if not item["id"].startswith("burst-")]

        self.assertEqual(burst_counts, [1.0, 2.0, 3.0])
        self.assertGreater(max(burst_counts), max(baseline_counts))

    def test_imported_record_without_explicit_test_marker_remains_eligible(self):
        transactions = make_transactions(10)
        imported = dict(transactions[-1])
        imported.update(
            {
                "id": "imported-test-title",
                "title": "Import Test Transaction",
                "description": "test row",
                "sourceType": "imported",
                "sourceReference": "statement-ref",
                "importBatch": "batch-id",
            }
        )
        transactions[-1] = imported

        result = analyze_user_history("user-1", transactions)

        self.assertEqual(result["eligibleHistoryCount"], 10)
        self.assertIn(
            "imported-test-title",
            {item["transactionId"] for item in result["assessments"]},
        )

    def test_sparse_classes_are_reported_without_scores(self):
        transactions = make_transactions(6, id_prefix="expense")
        transactions.extend(make_transactions(2, "transfer", id_prefix="transfer"))
        transactions.extend(make_transactions(2, "savings_goal_allocation", id_prefix="savings"))
        result = analyze_user_history("user-1", transactions)

        unscored = {item["transactionId"] for item in result["unscoredTransactions"]}
        assessed = {item["transactionId"] for item in result["assessments"]}

        self.assertEqual(result["status"], "scored")
        self.assertEqual(len(unscored), 4)
        self.assertEqual(len(assessed), 6)
        self.assertFalse(unscored & assessed)
        self.assertTrue(all(
            item["availableClassHistory"] < item["requiredClassHistory"]
            for item in result["unscoredTransactions"]
        ))

    def test_all_sparse_classes_return_explicit_class_history_status(self):
        transactions = (
            make_transactions(3, id_prefix="expense")
            + make_transactions(3, "consumer_income", id_prefix="income")
            + make_transactions(2, "transfer", id_prefix="transfer")
            + make_transactions(2, "savings_goal_allocation", id_prefix="savings")
        )
        result = analyze_user_history("user-1", transactions)

        self.assertEqual(result["status"], "insufficient_class_history")
        self.assertEqual(result["assessments"], [])
        self.assertEqual(len(result["unscoredTransactions"]), 10)

    def test_calibrated_scores_follow_isolation_forest_margin_not_rank(self):
        decision_scores = np.asarray([0.06, 0.02, -0.01, -0.05], dtype=float)
        calibrated = _calibrate_anomaly_scores(decision_scores)

        self.assertTrue(np.all(np.isfinite(calibrated)))
        self.assertTrue(np.all((calibrated >= 0) & (calibrated < 100)))
        self.assertGreater(calibrated[2], calibrated[1])
        self.assertGreater(calibrated[3], calibrated[2])
        self.assertEqual(calibrated[0], 0)

    def test_assessment_reasons_use_readable_measurable_explanations(self):
        transactions = make_transactions(10)
        transactions[-1]["amount"] = 1
        result = analyze_user_history("user-1", transactions)
        amount_reasons = [
            reason
            for assessment in result["assessments"]
            for reason in assessment["reasons"]
            if reason["code"] == "amount_deviation"
        ]

        self.assertTrue(all(reason.get("explanation") for reason in amount_reasons))
        self.assertTrue(all("robust_z" not in reason["explanation"] for reason in amount_reasons))
        self.assertTrue(all("₹" in reason["explanation"] for reason in amount_reasons))

    def test_api_uses_v2_minimum_and_accounts_for_sparse_classes(self):
        transactions = make_transactions(14)
        payload = AnalyzeRequest(
            userId="user-1",
            minimumHistory=10,
            transactions=[TransactionInput(**transaction) for transaction in transactions],
        )

        result = analyze(payload)

        self.assertEqual(result["status"], "scored")
        self.assertEqual(result["modelVersion"], MODEL_VERSION)
        self.assertEqual(result["requiredHistoryCount"], 10)
        self.assertEqual(
            len(result["assessments"]) + len(result["unscoredTransactions"]),
            14,
        )

    def test_api_rejects_a_configured_minimum_below_ten(self):
        with self.assertRaises(ValidationError):
            AnalyzeRequest(userId="user-1", minimumHistory=9, transactions=[])


if __name__ == "__main__":
    unittest.main()
