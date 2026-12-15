
import { describe, test, expect } from "@jest/globals";

import {
  calculateSavingsGoalProgress
} from "../../src/services/financialInsightsCalculations.js";

describe("Savings Goals Module - Jest Tests", () => {

  // Test 1: Calculate normal savings progress
  test("should calculate savings progress correctly", () => {
    const result = calculateSavingsGoalProgress({
      targetAmount: 10000,
      savedAmount: 2500,
      createdAt: "2026-01-01",
      targetDate: "2027-01-01"
    }, new Date("2026-06-01"));

    expect(result.percentage).toBe(25);
    expect(result.status).toBe("Behind Schedule");
  });

  // Test 2: Identify completed savings goal
  test("should identify a completed savings goal", () => {
    const result = calculateSavingsGoalProgress({
      targetAmount: 1000,
      savedAmount: 1000,
      createdAt: "2026-01-01",
      targetDate: "2027-01-01"
    }, new Date("2026-06-01"));

    expect(result.isCompleted).toBe(true);
    expect(result.status).toBe("Completed");
  });

  // Test 3: Progress should not exceed 100%
  test("should cap savings progress at 100 percent", () => {
    const result = calculateSavingsGoalProgress({
      targetAmount: 1000,
      savedAmount: 1200,
      createdAt: "2026-01-01",
      targetDate: "2027-01-01"
    }, new Date("2026-06-01"));

    expect(result.percentage).toBe(100);
    expect(result.isCompleted).toBe(true);
  });

  // Test 4: Identify overdue savings goal
  test("should identify an overdue savings goal", () => {
    const result = calculateSavingsGoalProgress({
      targetAmount: 10000,
      savedAmount: 2000,
      createdAt: "2026-01-01",
      targetDate: "2026-05-01"
    }, new Date("2026-06-01"));

    expect(result.isOverdue).toBe(true);
    expect(result.status).toBe("Overdue");
  });

  // Test 5: Handle invalid target amount
  test("should handle zero target amount safely", () => {
    const result = calculateSavingsGoalProgress({
      targetAmount: 0,
      savedAmount: 500
    }, new Date("2026-06-01"));

    expect(result.targetAmount).toBe(0);
    expect(result.percentage).toBe(0);
    expect(result.status).toBe("On Track");
  });

});
