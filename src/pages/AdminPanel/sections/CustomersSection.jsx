import React, { useEffect, useState, useCallback } from "react";
import { useOutletContext, useSearchParams } from "react-router-dom";
import {
  fetchAdminUsers,
  fetchAdminUserDetails,
  createAdminUser,
  updateAdminUser,
  updateUserStatus,
  deleteAdminUser
} from "../../../services/adminService";
import { useAuth } from "../../../context/AuthContext";
import ConfirmModal from "../components/ConfirmModal";
import styles from "../AdminPanel.module.css";

function formatINR(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0
  }).format(Number(amount || 0));
}

function statusBadge(status) {
  if (status === "Active") return styles.badgeGreen;
  if (status === "Suspended") return styles.badgeAmber;
  if (status === "Deactivated") return styles.badgeRed;
  return styles.badgeNeutral;
}

const INITIAL_CREATE_FORM = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  role: "customer",
  accountStatus: "Active",
  mobile: ""
};

export function CustomersSection() {
  const { currentUser } = useAuth();
  const { refreshTick } = useOutletContext() || {};
  const [searchParams] = useSearchParams();

  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState(searchParams.get("search") || "");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState("desc");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Dossier modal
  const [dossier, setDossier] = useState(null);
  const [dossierLoading, setDossierLoading] = useState(false);

  // Add New User modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_CREATE_FORM);
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);

  // Edit / Update User modal
  const [editUser, setEditUser] = useState(null);
  const [editForm, setEditForm] = useState({
    name: "",
    email: "",
    mobile: "",
    role: "customer",
    accountStatus: "Active",
    reason: ""
  });
  const [editError, setEditError] = useState("");
  const [updating, setUpdating] = useState(false);

  // Confirm modal state (status toggle or soft delete)
  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    type: null,
    user: null,
    targetValue: ""
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const q = searchParams.get("search");
    if (q !== null) {
      setSearch(q);
      setPage(1);
    }
  }, [searchParams]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchAdminUsers({
        search: search.trim() || undefined,
        status: statusFilter,
        role: roleFilter,
        sortBy,
        sortOrder,
        page,
        limit: 12
      });
      if (res?.success) {
        setUsers(res.data || []);
        setTotal(res.total || 0);
        setTotalPages(res.totalPages || 1);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, roleFilter, sortBy, sortOrder, page]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers, refreshTick]);

  const handleSort = (field) => {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder("asc");
    }
    setPage(1);
  };

  const sortIndicator = (field) => {
    if (sortBy !== field) return "";
    return sortOrder === "asc" ? " ↑" : " ↓";
  };

  const handleOpenDossier = async (userId) => {
    setDossierLoading(true);
    setDossier({ loading: true });
    try {
      const res = await fetchAdminUserDetails(userId);
      if (res?.success) {
        setDossier(res.data);
      } else {
        setDossier(null);
      }
    } catch (err) {
      setError(err.response?.data?.error?.message || "Failed to load user dossier.");
      setDossier(null);
    } finally {
      setDossierLoading(false);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setCreateError("");
    setFeedback("");

    const cleanName = createForm.name.trim();
    const cleanEmail = createForm.email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setCreateError("Full name must be at least 2 characters.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setCreateError("Please enter a valid email address.");
      return;
    }
    if (!createForm.password || createForm.password.length < 8) {
      setCreateError("Password must be at least 8 characters and include uppercase, lowercase, number, and symbol.");
      return;
    }
    if (createForm.password !== createForm.confirmPassword) {
      setCreateError("Password and Confirm Password do not match.");
      return;
    }

    setCreating(true);
    try {
      const res = await createAdminUser({
        name: cleanName,
        email: cleanEmail,
        password: createForm.password,
        role: createForm.role,
        accountStatus: createForm.accountStatus,
        mobile: createForm.mobile.trim()
      });
      setFeedback(res?.message || "New user created successfully.");
      setCreateForm(INITIAL_CREATE_FORM);
      setCreateOpen(false);
      await loadUsers();
    } catch (err) {
      setCreateError(err.response?.data?.error?.message || err.message || "Failed to create user.");
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (u) => {
    setEditUser(u);
    setEditForm({
      name: u.name || "",
      email: u.email || "",
      mobile: u.mobile || "",
      role: u.role || "customer",
      accountStatus: u.accountStatus || "Active",
      reason: ""
    });
    setEditError("");
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editUser) return;
    setEditError("");
    setFeedback("");

    const cleanName = editForm.name.trim();
    const cleanEmail = editForm.email.trim().toLowerCase();

    if (cleanName.length < 2) {
      setEditError("Full name must be at least 2 characters.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEditError("Please enter a valid email address.");
      return;
    }

    setUpdating(true);
    try {
      const res = await updateAdminUser(editUser._id, {
        name: cleanName,
        email: cleanEmail,
        mobile: editForm.mobile.trim(),
        role: editForm.role,
        accountStatus: editForm.accountStatus,
        reason: editForm.reason.trim() || undefined
      });
      setFeedback(res?.message || "User updated successfully.");
      setEditUser(null);
      await loadUsers();
    } catch (err) {
      setEditError(err.response?.data?.error?.message || err.message || "Failed to update user.");
    } finally {
      setUpdating(false);
    }
  };

  const handleConfirmAction = async (reason) => {
    const { type, user, targetValue } = confirmState;
    if (!user) return;
    setSubmitting(true);
    setError("");
    setFeedback("");
    try {
      if (type === "status") {
        const res = await updateUserStatus(user._id, targetValue, reason);
        setFeedback(res?.message || `User status updated to ${targetValue}.`);
      } else if (type === "delete") {
        const res = await deleteAdminUser(user._id, reason);
        setFeedback(res?.message || `User '${user.name}' safely deactivated.`);
      }
      setConfirmState({ isOpen: false, type: null, user: null, targetValue: "" });
      await loadUsers();
    } catch (err) {
      setError(err.response?.data?.error?.message || err.message || "Administrative action failed.");
      setConfirmState({ isOpen: false, type: null, user: null, targetValue: "" });
    } finally {
      setSubmitting(false);
    }
  };

  const currentAdminId = currentUser?._id || currentUser?.id;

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

      {/* Search, Filters & Primary Actions */}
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
            placeholder="Search users by name, email, account #, mobile..."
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
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by role"
          >
            <option value="all">All Roles</option>
            <option value="customer">Customer</option>
            <option value="admin">Admin</option>
          </select>

          <select
            className={styles.select}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by account status"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Suspended">Suspended</option>
            <option value="Deactivated">Deactivated</option>
          </select>

          <button
            type="button"
            className={`${styles.btnSecondary} ${styles.btnSm}`}
            onClick={loadUsers}
            disabled={loading}
          >
            Refresh
          </button>

          <button
            type="button"
            className={`${styles.btnPrimary} ${styles.btnSm}`}
            onClick={() => {
              setCreateForm(INITIAL_CREATE_FORM);
              setCreateError("");
              setCreateOpen(true);
            }}
          >
            + Add New User
          </button>
        </div>
      </div>

      {/* Users Data Table */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <div>
            <h2 className={styles.cardTitle}>Manage Users</h2>
            <p className={styles.cardSubtitle}>
              Showing {users.length} of {total} registered users • Click column headers to sort
            </p>
          </div>
        </div>

        <div className={styles.tableWrap}>
          {loading && users.length === 0 ? (
            <div className={styles.loadingBox}>
              <div className={styles.spinner} />
              Loading registered users...
            </div>
          ) : users.length === 0 ? (
            <div className={styles.emptyBox}>No users match your search or filter criteria.</div>
          ) : (
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>User ID</th>
                  <th className={styles.sortableTh} onClick={() => handleSort("name")}>
                    Full Name{sortIndicator("name")}
                  </th>
                  <th className={styles.sortableTh} onClick={() => handleSort("email")}>
                    Email Address{sortIndicator("email")}
                  </th>
                  <th className={styles.sortableTh} onClick={() => handleSort("createdAt")}>
                    Registration Date{sortIndicator("createdAt")}
                  </th>
                  <th className={styles.sortableTh} onClick={() => handleSort("lastLoginAt")}>
                    Last Login{sortIndicator("lastLoginAt")}
                  </th>
                  <th className={styles.sortableTh} onClick={() => handleSort("role")}>
                    Role{sortIndicator("role")}
                  </th>
                  <th className={styles.sortableTh} onClick={() => handleSort("accountStatus")}>
                    Account Status{sortIndicator("accountStatus")}
                  </th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = currentAdminId && u._id === currentAdminId;
                  const nextStatus = u.accountStatus === "Active" ? "Suspended" : "Active";

                  return (
                    <tr key={u._id}>
                      <td className={`${styles.mono} ${styles.cellSecondary}`} title={u._id}>
                        {u._id ? u._id.slice(-8).toUpperCase() : "—"}
                      </td>
                      <td>
                        <div className={styles.cellPrimary}>{u.name}</div>
                        <div className={styles.cellSecondary}>{u.accountNumber || "—"}</div>
                      </td>
                      <td className={styles.cellSecondary}>{u.email}</td>
                      <td className={styles.cellSecondary}>
                        {u.createdAt
                          ? new Date(u.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                          : "—"}
                      </td>
                      <td className={styles.cellSecondary}>
                        {u.lastLoginAt
                          ? new Date(u.lastLoginAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                          : "Never"}
                      </td>
                      <td>
                        <span className={`${styles.badge} ${u.role === "admin" ? styles.badgeBlue : styles.badgeNeutral}`}>
                          {u.role}
                        </span>
                      </td>
                      <td>
                        <span className={`${styles.badge} ${statusBadge(u.accountStatus || "Active")}`}>
                          {u.accountStatus || "Active"}
                        </span>
                      </td>
                      <td>
                        <div className={styles.actionsCell}>
                          <button
                            type="button"
                            className={`${styles.btnSecondary} ${styles.btnSm}`}
                            onClick={() => handleOpenDossier(u._id)}
                          >
                            View
                          </button>

                          <button
                            type="button"
                            className={`${styles.btnSecondary} ${styles.btnSm}`}
                            onClick={() => openEditModal(u)}
                          >
                            Edit
                          </button>

                          {!isSelf && (
                            <>
                              <button
                                type="button"
                                className={`${styles.btnSecondary} ${styles.btnSm}`}
                                onClick={() =>
                                  setConfirmState({
                                    isOpen: true,
                                    type: "status",
                                    user: u,
                                    targetValue: nextStatus
                                  })
                                }
                              >
                                {u.accountStatus === "Active" ? "Suspend" : "Activate"}
                              </button>

                              {u.accountStatus !== "Deactivated" && (
                                <button
                                  type="button"
                                  className={`${styles.btnDanger} ${styles.btnSm}`}
                                  onClick={() =>
                                    setConfirmState({
                                      isOpen: true,
                                      type: "delete",
                                      user: u,
                                      targetValue: "Deactivated"
                                    })
                                  }
                                >
                                  Delete
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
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

      {/* Add New User Modal */}
      {createOpen && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="add-user-title">
          <div className={`${styles.modalDialog} ${styles.modalDialogWide}`}>
            <div className={styles.modalHeader}>
              <h3 id="add-user-title" className={styles.modalTitle}>Add New User</h3>
              <button type="button" className={styles.iconBtn} onClick={() => setCreateOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleCreateSubmit}>
              <div className={styles.modalBody}>
                {createError && (
                  <div className={styles.errorBanner} style={{ marginBottom: 0 }}>
                    <span>{createError}</span>
                  </div>
                )}

                <div className={styles.formGrid}>
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Full Name *</label>
                    <input
                      type="text"
                      className={styles.input}
                      required
                      minLength={2}
                      maxLength={100}
                      placeholder="e.g. Aarav Sharma"
                      value={createForm.name}
                      onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
                    />
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Email Address *</label>
                    <input
                      type="email"
                      className={styles.input}
                      required
                      placeholder="user@example.com"
                      value={createForm.email}
                      onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))}
                    />
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Password *</label>
                    <input
                      type="password"
                      className={styles.input}
                      required
                      minLength={8}
                      placeholder="Min 8 chars, A-Z, a-z, 0-9, symbol"
                      value={createForm.password}
                      onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))}
                    />
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Confirm Password *</label>
                    <input
                      type="password"
                      className={styles.input}
                      required
                      minLength={8}
                      placeholder="Re-enter password"
                      value={createForm.confirmPassword}
                      onChange={(e) => setCreateForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                    />
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Role</label>
                    <select
                      className={styles.select}
                      value={createForm.role}
                      onChange={(e) => setCreateForm((p) => ({ ...p, role: e.target.value }))}
                    >
                      <option value="customer">Customer</option>
                      <option value="admin">Admin (Designated Email Only)</option>
                    </select>
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Account Status</label>
                    <select
                      className={styles.select}
                      value={createForm.accountStatus}
                      onChange={(e) => setCreateForm((p) => ({ ...p, accountStatus: e.target.value }))}
                    >
                      <option value="Active">Active</option>
                      <option value="Suspended">Suspended</option>
                      <option value="Deactivated">Deactivated</option>
                    </select>
                  </div>

                  <div className={`${styles.formField} ${styles.formFieldFull}`}>
                    <label className={styles.formLabel}>Mobile Number (Optional)</label>
                    <input
                      type="text"
                      className={styles.input}
                      placeholder="e.g. 9876543210"
                      value={createForm.mobile}
                      onChange={(e) => setCreateForm((p) => ({ ...p, mobile: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={() => setCreateOpen(false)}
                  disabled={creating}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.btnPrimary} disabled={creating}>
                  {creating ? "Creating..." : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update User Modal */}
      {editUser && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="edit-user-title">
          <div className={`${styles.modalDialog} ${styles.modalDialogWide}`}>
            <div className={styles.modalHeader}>
              <h3 id="edit-user-title" className={styles.modalTitle}>Update User: {editUser.name}</h3>
              <button type="button" className={styles.iconBtn} onClick={() => setEditUser(null)}>
                ✕
              </button>
            </div>
            <form onSubmit={handleEditSubmit}>
              <div className={styles.modalBody}>
                {editError && (
                  <div className={styles.errorBanner} style={{ marginBottom: 0 }}>
                    <span>{editError}</span>
                  </div>
                )}

                <div className={styles.formGrid}>
                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Full Name *</label>
                    <input
                      type="text"
                      className={styles.input}
                      required
                      minLength={2}
                      maxLength={100}
                      value={editForm.name}
                      onChange={(e) => setEditForm((p) => ({ ...p, name: e.target.value }))}
                    />
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Email Address *</label>
                    <input
                      type="email"
                      className={styles.input}
                      required
                      value={editForm.email}
                      onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))}
                    />
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Role</label>
                    <select
                      className={styles.select}
                      value={editForm.role}
                      disabled={currentAdminId && editUser._id === currentAdminId}
                      onChange={(e) => setEditForm((p) => ({ ...p, role: e.target.value }))}
                    >
                      <option value="customer">Customer</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Account Status</label>
                    <select
                      className={styles.select}
                      value={editForm.accountStatus}
                      disabled={currentAdminId && editUser._id === currentAdminId}
                      onChange={(e) => setEditForm((p) => ({ ...p, accountStatus: e.target.value }))}
                    >
                      <option value="Active">Active</option>
                      <option value="Suspended">Suspended</option>
                      <option value="Deactivated">Deactivated</option>
                    </select>
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Mobile Number</label>
                    <input
                      type="text"
                      className={styles.input}
                      value={editForm.mobile}
                      onChange={(e) => setEditForm((p) => ({ ...p, mobile: e.target.value }))}
                    />
                  </div>

                  <div className={styles.formField}>
                    <label className={styles.formLabel}>Audit Reason (Optional)</label>
                    <input
                      type="text"
                      className={styles.input}
                      placeholder="Reason for update..."
                      value={editForm.reason}
                      onChange={(e) => setEditForm((p) => ({ ...p, reason: e.target.value }))}
                    />
                  </div>
                </div>
              </div>

              <div className={styles.modalFooter}>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={() => setEditUser(null)}
                  disabled={updating}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.btnPrimary} disabled={updating}>
                  {updating ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Dossier Modal */}
      {dossier && (
        <div className={styles.modalBackdrop} role="dialog" aria-modal="true">
          <div className={`${styles.modalDialog} ${styles.modalDialogWide}`}>
            <div className={styles.modalHeader}>
              <h3 className={styles.modalTitle}>User Dossier</h3>
              <button type="button" className={styles.iconBtn} onClick={() => setDossier(null)}>
                ✕
              </button>
            </div>
            <div className={styles.modalBody}>
              {dossierLoading || dossier.loading ? (
                <div className={styles.loadingBox}>
                  <div className={styles.spinner} />
                  Loading user profile...
                </div>
              ) : (
                <>
                  <div className={styles.detailGrid}>
                    <div>
                      <div className={styles.detailLabel}>Full Name</div>
                      <div className={styles.detailVal}>{dossier.user?.name}</div>
                    </div>
                    <div>
                      <div className={styles.detailLabel}>Email</div>
                      <div className={styles.detailVal}>{dossier.user?.email}</div>
                    </div>
                    <div>
                      <div className={styles.detailLabel}>Account Number</div>
                      <div className={`${styles.detailVal} ${styles.mono}`}>{dossier.user?.accountNumber || "—"}</div>
                    </div>
                    <div>
                      <div className={styles.detailLabel}>Status / Role</div>
                      <div className={styles.detailVal}>
                        {dossier.user?.accountStatus} • {dossier.user?.role}
                      </div>
                    </div>
                    <div>
                      <div className={styles.detailLabel}>Registered On</div>
                      <div className={styles.detailVal}>
                        {dossier.user?.createdAt
                          ? new Date(dossier.user.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                          : "—"}
                      </div>
                    </div>
                    <div>
                      <div className={styles.detailLabel}>Last Login</div>
                      <div className={styles.detailVal}>
                        {dossier.user?.lastLoginAt
                          ? new Date(dossier.user.lastLoginAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })
                          : "Never"}
                      </div>
                    </div>
                    <div>
                      <div className={styles.detailLabel}>Linked Accounts</div>
                      <div className={styles.detailVal}>{dossier.accounts?.length ?? 0}</div>
                    </div>
                    <div>
                      <div className={styles.detailLabel}>Activity Summary</div>
                      <div className={styles.detailVal}>
                        {dossier.summary?.txCount ?? 0} txns • {dossier.summary?.cardCount ?? 0} cards •{" "}
                        {dossier.summary?.ticketCount ?? 0} tickets
                      </div>
                    </div>
                  </div>

                  {dossier.accounts?.length > 0 && (
                    <div>
                      <div className={styles.formLabel} style={{ marginBottom: "0.45rem" }}>
                        Linked Bank Accounts
                      </div>
                      <table className={styles.table}>
                        <thead>
                          <tr>
                            <th>Account #</th>
                            <th>Type</th>
                            <th>Status</th>
                            <th>Balance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dossier.accounts.map((acc) => (
                            <tr key={acc._id}>
                              <td className={styles.mono}>{acc.accountNumber}</td>
                              <td>{acc.accountType}</td>
                              <td>
                                <span className={`${styles.badge} ${statusBadge(acc.accountStatus)}`}>
                                  {acc.accountStatus}
                                </span>
                              </td>
                              <td className={styles.cellPrimary}>{formatINR(acc.balance)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
            <div className={styles.modalFooter}>
              <button type="button" className={styles.btnSecondary} onClick={() => setDossier(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal (Suspend/Activate or Safe Delete) */}
      <ConfirmModal
        isOpen={confirmState.isOpen}
        title={
          confirmState.type === "delete"
            ? "Delete (Deactivate) User Account"
            : `${confirmState.targetValue === "Suspended" ? "Suspend" : "Activate"} User Account`
        }
        message={
          confirmState.type === "delete"
            ? `Are you sure you want to deactivate ${confirmState.user?.name} (${confirmState.user?.email})? Their login access will be revoked while preserving all financial transaction history and audit records.`
            : `Are you sure you want to mark ${confirmState.user?.name} (${confirmState.user?.email}) as ${confirmState.targetValue}? This action is logged to the security audit trail.`
        }
        confirmLabel={
          confirmState.type === "delete"
            ? "Confirm Deactivation"
            : `Confirm ${confirmState.targetValue}`
        }
        variant={confirmState.type === "delete" || confirmState.targetValue === "Suspended" ? "danger" : "primary"}
        requireReason={confirmState.type === "delete" || confirmState.targetValue === "Suspended"}
        isSubmitting={submitting}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmState({ isOpen: false, type: null, user: null, targetValue: "" })}
      />
    </div>
  );
}

export default CustomersSection;
