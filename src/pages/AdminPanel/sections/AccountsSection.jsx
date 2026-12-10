import React, { useEffect, useState, useCallback } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import {
  fetchAdminAccounts,
  updateAccountStatus,
  fetchAdminApplications,
  reviewAccountApplication,
  fetchAdminClosureRequests,
  reviewClosureRequest
} from "../../../services/adminService";
import ConfirmModal from "../components/ConfirmModal";
import styles from "../AdminPanel.module.css";

function formatINR(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(amount || 0));
}

function getStatusBadge(status) {
  if (status === "Active" || status === "Approved") return styles.badgeGreen;
  if (status === "Pending" || status === "Under Review" || status === "Dormant") return styles.badgeAmber;
  if (status === "Suspended" || status === "Rejected" || status === "Closed") return styles.badgeRed;
  return styles.badgeNeutral;
}

export function AccountsSection() {
  const { refreshTick } = useOutletContext() || {};
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "accounts";

  const [subTab, setSubTab] = useState(initialTab);
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    kind: null, // 'accountStatus' | 'application' | 'closure'
    item: null,
    action: ""
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t && ["accounts", "applications", "closures"].includes(t)) {
      setSubTab(t);
      setPage(1);
    }
    const q = searchParams.get("search");
    if (q !== null) {
      setSearch(q);
      setPage(1);
    }
  }, [searchParams]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      let res;
      if (subTab === "accounts") {
        res = await fetchAdminAccounts({
          search: search.trim() || undefined,
          status: statusFilter,
          accountType: typeFilter,
          page,
          limit: 15
        });
      } else if (subTab === "applications") {
        res = await fetchAdminApplications({
          search: search.trim() || undefined,
          status: statusFilter,
          page,
          limit: 15
        });
      } else {
        res = await fetchAdminClosureRequests({
          search: search.trim() || undefined,
          status: statusFilter,
          page,
          limit: 15
        });
      }
      if (res?.success) {
        setItems(res.data || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load account records.");
    } finally {
      setLoading(false);
    }
  }, [subTab, search, statusFilter, typeFilter, page]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const handleConfirm = async (reason) => {
    const { kind, item, action } = confirmState;
    if (!item) return;
    setSubmitting(true);
    setError("");
    setFeedback("");
    try {
      let res;
      if (kind === "accountStatus") {
        res = await updateAccountStatus(item._id, action, reason);
      } else if (kind === "application") {
        res = await reviewAccountApplication(item._id || item.applicationId, action, reason);
      } else if (kind === "closure") {
        res = await reviewClosureRequest(item._id || item.requestId, action, reason);
      }
      setFeedback(res?.message || "Administrative action completed.");
      setConfirmState({ isOpen: false, kind: null, item: null, action: "" });
      await loadData();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to execute action.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      {error && (
        <div className={styles.errorBanner}>
          <span>{error}</span>
          <button type="button" className={`${styles.btnSecondary} ${styles.btnSm}`} onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}
      {feedback && (
        <div className={styles.successBanner}>
          <span>{feedback}</span>
          <button type="button" className={`${styles.btnSecondary} ${styles.btnSm}`} onClick={() => setFeedback("")}>
            Dismiss
          </button>
        </div>
      )}

      {/* Sub-tabs */}
      <div className={styles.subTabs}>
        <button
          type="button"
          className={`${styles.subTabBtn} ${subTab === "accounts" ? styles.subTabBtnActive : ""}`}
          onClick={() => {
            setSubTab("accounts");
            setStatusFilter("all");
            setPage(1);
          }}
        >
          All Bank Accounts
        </button>
        <button
          type="button"
          className={`${styles.subTabBtn} ${subTab === "applications" ? styles.subTabBtnActive : ""}`}
          onClick={() => {
            setSubTab("applications");
            setStatusFilter("all");
            setPage(1);
          }}
        >
          Opening Applications
        </button>
        <button
          type="button"
          className={`${styles.subTabBtn} ${subTab === "closures" ? styles.subTabBtnActive : ""}`}
          onClick={() => {
            setSubTab("closures");
            setStatusFilter("all");
            setPage(1);
          }}
        >
          Closure Requests
        </button>
      </div>

      {/* Controls */}
      <div className={styles.controlsBar}>
        <div className={styles.searchInputWrap}>
          <span className={styles.searchInputIcon}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="15" height="15">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </span>
          <input
            type="search"
            className={`${styles.input} ${styles.inputWithIcon}`}
            placeholder={
              subTab === "accounts"
                ? "Search by account #, nickname, institution..."
                : "Search by application/request ID..."
            }
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className={styles.filtersRight}>
          <select
            className={styles.select}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Statuses</option>
            {subTab === "accounts" ? (
              <>
                <option value="Active">Active</option>
                <option value="Suspended">Suspended</option>
                <option value="Dormant">Dormant</option>
                <option value="Closed">Closed</option>
              </>
            ) : (
              <>
                <option value="Pending">Pending</option>
                <option value="Under Review">Under Review</option>
                <option value="Approved">Approved</option>
                <option value="Rejected">Rejected</option>
              </>
            )}
          </select>

          {subTab === "accounts" && (
            <select
              className={styles.select}
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">All Account Types</option>
              <option value="Savings Account">Savings Account</option>
              <option value="Current Account">Current Account</option>
              <option value="Salary Account">Salary Account</option>
            </select>
          )}

          <span className={styles.resultCount}>
            Showing {items.length} of {total}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className={styles.card}>
        <div className={styles.tableWrap}>
          {loading && items.length === 0 ? (
            <div className={styles.loadingBox}>
              <div className={styles.spinner} />
              Loading {subTab}...
            </div>
          ) : items.length === 0 ? (
            <div className={styles.emptyBox}>No records found.</div>
          ) : subTab === "accounts" ? (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Account Number</th>
                  <th>Customer</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Balance</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((acc) => (
                  <tr key={acc._id}>
                    <td>
                      <div className={`${styles.cellPrimary} ${styles.mono}`}>{acc.accountNumber}</div>
                      <div className={styles.cellSecondary}>
                        {acc.nickname || acc.institutionName || "NexBank"}
                      </div>
                    </td>
                    <td>
                      <div>{acc.user?.name || "—"}</div>
                      <div className={styles.cellSecondary}>{acc.user?.email || ""}</div>
                    </td>
                    <td>{acc.accountType}</td>
                    <td>
                      <span className={`${styles.badge} ${getStatusBadge(acc.accountStatus)}`}>
                        {acc.accountStatus}
                      </span>
                    </td>
                    <td className={styles.cellPrimary}>{formatINR(acc.balance)}</td>
                    <td>
                      <div className={styles.actionsCell}>
                        {acc.accountStatus !== "Closed" && (
                          <>
                            <button
                              type="button"
                              className={`${styles.btnSecondary} ${styles.btnSm}`}
                              onClick={() =>
                                setConfirmState({
                                  isOpen: true,
                                  kind: "accountStatus",
                                  item: acc,
                                  action: acc.accountStatus === "Suspended" ? "Active" : "Suspended"
                                })
                              }
                            >
                              {acc.accountStatus === "Suspended" ? "Unfreeze" : "Freeze"}
                            </button>
                            <button
                              type="button"
                              className={`${styles.btnSecondary} ${styles.btnSm}`}
                              onClick={() =>
                                setConfirmState({
                                  isOpen: true,
                                  kind: "accountStatus",
                                  item: acc,
                                  action: "Closed"
                                })
                              }
                            >
                              Close
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : subTab === "applications" ? (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Application ID</th>
                  <th>Applicant</th>
                  <th>Account Type</th>
                  <th>Initial Deposit</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((app) => (
                  <tr key={app._id}>
                    <td>
                      <div className={`${styles.cellPrimary} ${styles.mono}`}>{app.applicationId}</div>
                      <div className={styles.cellSecondary}>{app.occupation || "—"}</div>
                    </td>
                    <td>
                      <div>{app.user?.name || "—"}</div>
                      <div className={styles.cellSecondary}>{app.user?.email || ""}</div>
                    </td>
                    <td>{app.accountType}</td>
                    <td className={styles.cellPrimary}>{formatINR(app.initialDeposit)}</td>
                    <td>
                      <span className={`${styles.badge} ${getStatusBadge(app.status)}`}>
                        {app.status}
                      </span>
                    </td>
                    <td>
                      <div className={styles.actionsCell}>
                        {(app.status === "Pending" || app.status === "Under Review") && (
                          <>
                            <button
                              type="button"
                              className={`${styles.btnPrimary} ${styles.btnSm}`}
                              onClick={() =>
                                setConfirmState({
                                  isOpen: true,
                                  kind: "application",
                                  item: app,
                                  action: "Approved"
                                })
                              }
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className={`${styles.btnDanger} ${styles.btnSm}`}
                              onClick={() =>
                                setConfirmState({
                                  isOpen: true,
                                  kind: "application",
                                  item: app,
                                  action: "Rejected"
                                })
                              }
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Customer</th>
                  <th>Account #</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((req) => (
                  <tr key={req._id}>
                    <td className={`${styles.cellPrimary} ${styles.mono}`}>{req.requestId}</td>
                    <td>
                      <div>{req.user?.name || "—"}</div>
                      <div className={styles.cellSecondary}>{req.user?.email || ""}</div>
                    </td>
                    <td className={styles.mono}>{req.accountNumber}</td>
                    <td>{req.reason || "—"}</td>
                    <td>
                      <span className={`${styles.badge} ${getStatusBadge(req.status)}`}>
                        {req.status}
                      </span>
                    </td>
                    <td>
                      <div className={styles.actionsCell}>
                        {(req.status === "Pending" || req.status === "Under Review") && (
                          <>
                            <button
                              type="button"
                              className={`${styles.btnPrimary} ${styles.btnSm}`}
                              onClick={() =>
                                setConfirmState({
                                  isOpen: true,
                                  kind: "closure",
                                  item: req,
                                  action: "Approved"
                                })
                              }
                            >
                              Approve Closure
                            </button>
                            <button
                              type="button"
                              className={`${styles.btnDanger} ${styles.btnSm}`}
                              onClick={() =>
                                setConfirmState({
                                  isOpen: true,
                                  kind: "closure",
                                  item: req,
                                  action: "Rejected"
                                })
                              }
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className={styles.pagination}>
          <span>Page {page} of {totalPages}</span>
          <div className={styles.paginationBtns}>
            <button
              type="button"
              className={`${styles.btnSecondary} ${styles.btnSm}`}
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              className={`${styles.btnSecondary} ${styles.btnSm}`}
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={
          confirmState.kind === "accountStatus"
            ? `Set Account Status: ${confirmState.action}`
            : `${confirmState.action} ${confirmState.kind === "application" ? "Application" : "Closure Request"}`
        }
        message={
          confirmState.kind === "accountStatus"
            ? `Confirm updating account ${confirmState.item?.accountNumber} status to ${confirmState.action}.`
            : `Confirm marking ${confirmState.item?.applicationId || confirmState.item?.requestId} as ${confirmState.action}.`
        }
        confirmLabel={`Confirm ${confirmState.action}`}
        variant={
          confirmState.action === "Suspended" || confirmState.action === "Closed" || confirmState.action === "Rejected"
            ? "danger"
            : "primary"
        }
        requireReason={confirmState.action === "Suspended" || confirmState.action === "Closed" || confirmState.action === "Rejected"}
        reasonLabel="Administrative Remarks"
        isSubmitting={submitting}
        onConfirm={handleConfirm}
        onCancel={() => setConfirmState({ isOpen: false, kind: null, item: null, action: "" })}
      />
    </div>
  );
}

export default AccountsSection;
