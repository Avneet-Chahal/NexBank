
import calculator from "../../src/examples/commonjs/interestCalculator.cjs";

const { calculateCompoundInterest } = calculator;

describe("Compound Interest Calculator", () => {
  test("1. Calculates quarterly compound interest correctly", () => {
    const result = calculateCompoundInterest(10000, 10, 2, 4);
    expect(result.maturityAmount).toBe(12184.03);
  });

  test("2. Uses quarterly compounding by default", () => {
    const result = calculateCompoundInterest(10000, 10, 2);
    expect(result.compoundingFrequency).toBe("Quarterly (4x/yr)");
  });

  test("3. Calculates annual compounding correctly", () => {
    const result = calculateCompoundInterest(10000, 10, 2, 1);
    expect(result.maturityAmount).toBe(12100);
  });

  test("4. Rejects zero principal", () => {
    expect(() => calculateCompoundInterest(0, 10, 2)).toThrow();
  });

  test("5. Rejects zero interest rate", () => {
    expect(() => calculateCompoundInterest(10000, 0, 2)).toThrow();
  });
});
