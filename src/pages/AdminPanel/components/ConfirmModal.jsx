import React, { useState, useEffect } from "react";
import styles from "../AdminPanel.module.css";

/**
 * Reusable confirmation modal for sensitive administrative actions
 * (e.g., user suspension, role change, account freeze/closure, ledger reversal).
 */
export function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = "Confirm Action",
  variant = "danger",
  requireReason = false,
  reasonLabel = "Administrative Reason",
  reasonPlaceholder = "Enter audit reason for this action...",
  initialReason = "",
  isSubmitting = false,
  onConfirm,
  onCancel
}) {
  const [reason, setReason] = useState(initialReason);
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    if (isOpen) {
      setReason(initialReason || "");
      setValidationError("");
    }
  }, [isOpen, initialReason]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (requireReason && !reason.trim()) {
      setValidationError("An administrative reason is required for audit logging.");
      return;
    }
    onConfirm(reason.trim());
  };

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-labelledby="ap-confirm-title">
      <div className={styles.modalDialog}>
        <div className={styles.modalHeader}>
          <h3 id="ap-confirm-title" className={styles.modalTitle}>{title}</h3>
          <button type="button" className={styles.iconBtn} onClick={onCancel} aria-label="Close modal" disabled={isSubmitting}>
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className={styles.modalBody}>
            <p style={{ margin: 0, lineHeight: 1.5 }}>{message}</p>

            {(requireReason || reasonLabel) && (
              <div className={styles.formGroup}>
                <label className={styles.formLabel}>
                  {reasonLabel} {requireReason ? "*" : "(Optional)"}
                </label>
                <textarea
                  className={styles.textarea}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    if (validationError) setValidationError("");
                  }}
                  placeholder={reasonPlaceholder}
                  disabled={isSubmitting}
                />
                {validationError && (
                  <span style={{ color: "#dc2626", fontSize: "0.78rem", fontWeight: 500 }}>
                    {validationError}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className={styles.modalFooter}>
            <button type="button" className={styles.btnSecondary} onClick={onCancel} disabled={isSubmitting}>
              Cancel
            </button>
            <button
              type="submit"
              className={variant === "danger" ? styles.btnDanger : styles.btnPrimary}
              disabled={isSubmitting}
            >
              {isSubmitting ? "Processing..." : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default ConfirmModal;
