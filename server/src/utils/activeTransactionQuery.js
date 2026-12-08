export function getActiveTransactionQuery() {
  return {
    status: { $not: /^(cancelled|failed|reversed|reverted)$/i },
    isReversed: { $ne: true }
  };
}
