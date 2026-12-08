import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import {
  fetchDashboardData,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  calculateFinancialMetrics
} from "../services/dashboardService";
import { useAuth } from "./AuthContext";

/**
 * NexBank – Global Ledger Context
 * 
 * Provides:
 * - Single source of truth for authoritative balance, transactions, and metrics
 * - Automatic ledger calculation and update propagation
 * - Immediate optimistic/synchronized updates on income or expense recording
 */
export const LedgerContext = createContext(null);

export function LedgerProvider({ children }) {
  const { currentUser } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [recentActivities, setRecentActivities] = useState([]);
  const [dataSource, setDataSource] = useState("Loading...");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);

  const baseBalance = currentUser?.balance !== undefined ? currentUser.balance : 84250.75;

  const refreshLedger = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchDashboardData();
      if (data) {
        setTransactions(data.transactions || []);
        setRecentActivities(data.recentActivities || []);
        setDataSource(data.source || "Backend");
      }
    } catch (err) {
      console.warn("[LEDGER] Error refreshing transactions:", err.message);
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshLedger();

    const handleTxUpdate = () => refreshLedger();
    window.addEventListener("nexbank_transaction_updated", handleTxUpdate);
    return () => {
      window.removeEventListener("nexbank_transaction_updated", handleTxUpdate);
    };
  }, [refreshLedger]);

  const metrics = calculateFinancialMetrics(transactions, baseBalance);

  const recordTransaction = useCallback(async (payload) => {
    const created = await createTransaction(payload);
    await refreshLedger();
    return created;
  }, [refreshLedger]);

  const modifyTransaction = useCallback(async (id, updates) => {
    const updated = await updateTransaction(id, updates);
    await refreshLedger();
    return updated;
  }, [refreshLedger]);

  const removeTx = useCallback(async (id) => {
    const deleted = await deleteTransaction(id);
    await refreshLedger();
    return deleted;
  }, [refreshLedger]);

  const value = {
    transactions,
    recentActivities,
    metrics,
    authoritativeBalance: metrics.availableBalance,
    dataSource,
    isLoading,
    error,
    refreshLedger,
    recordTransaction,
    modifyTransaction,
    removeTx
  };

  return <LedgerContext.Provider value={value}>{children}</LedgerContext.Provider>;
}

export function useLedger() {
  const context = useContext(LedgerContext);
  if (!context) {
    throw new Error("useLedger must be used within a LedgerProvider");
  }
  return context;
}

export default LedgerContext;
