function calculateCompoundInterest(principal, annualRatePercent, years, compoundingFrequency = 4) {
  if (!principal || principal <= 0) throw new Error("Principal must be a positive number.");
  if (!annualRatePercent || annualRatePercent <= 0) throw new Error("Annual rate must be a positive number.");
  if (!years || years <= 0) throw new Error("Tenure must be at least 1 year.");

  const maturityAmount = principal * Math.pow(1 + (annualRatePercent / 100) / compoundingFrequency, compoundingFrequency * years);
  const totalInterestEarned = maturityAmount - principal;

  return {
    principal: Number(principal.toFixed(2)),
    annualRate: `${annualRatePercent}%`,
    tenureYears: years,
    compoundingFrequency: compoundingFrequency === 4 ? "Quarterly (4x/yr)" : `${compoundingFrequency}x/year`,
    totalInterestEarned: Number(totalInterestEarned.toFixed(2)),
    maturityAmount: Number(maturityAmount.toFixed(2))
  };
}

module.exports = { calculateCompoundInterest };
