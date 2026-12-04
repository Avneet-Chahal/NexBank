import React, { useState } from "react";
import { changePassword } from "../../services/securityService";

export function ChangePasswordForm({ onPasswordChanged }) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message: '' }

  // Password rule checks
  const ruleMinLength = newPassword.length >= 8;
  const ruleUppercase = /[A-Z]/.test(newPassword);
  const ruleLowercase = /[a-z]/.test(newPassword);
  const ruleNumber = /[0-9]/.test(newPassword);
  const ruleSpecial = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(newPassword);
  const isMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const passedRulesCount = [ruleMinLength, ruleUppercase, ruleLowercase, ruleNumber, ruleSpecial].filter(Boolean).length;
  
  const getStrengthLabel = () => {
    if (newPassword.length === 0) return { label: "", color: "" };
    if (passedRulesCount <= 2) return { label: "Weak", color: "var(--color-danger, #ef4444)", percent: 30 };
    if (passedRulesCount === 3 || passedRulesCount === 4) return { label: "Moderate", color: "var(--color-warning, #f59e0b)", percent: 70 };
    return { label: "Strong & Secure", color: "var(--color-success, #10b981)", percent: 100 };
  };

  const strength = getStrengthLabel();
  const isFormValid =
    currentPassword.length > 0 &&
    passedRulesCount === 5 &&
    isMatch &&
    currentPassword !== newPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isFormValid) return;

    setIsLoading(true);
    setFeedback(null);

    try {
      const response = await changePassword({
        currentPassword,
        newPassword,
        confirmPassword
      });

      setFeedback({
        type: "success",
        message: response.message || "Your password has been changed successfully. All previous sessions have been securely invalidated."
      });

      // Clear input fields
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");

      if (onPasswordChanged) {
        onPasswordChanged();
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message: err.message || "Failed to update password. Please verify your current password."
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="nex-security-card nex-change-password-card">
      <div className="nex-security-card__header">
        <div>
          <h3 className="nex-security-card__title">Change Account Password</h3>
          <p className="nex-security-card__subtitle">
            Update your credentials regularly to safeguard your account against unauthorized access.
          </p>
        </div>
      </div>

      {feedback && (
        <div className={`nex-security-banner nex-security-banner--${feedback.type}`}>
          <div className="nex-security-banner__icon">
            {feedback.type === "success" ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                <polyline points="22 4 12 14.01 9 11.01" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            )}
          </div>
          <div className="nex-security-banner__text">{feedback.message}</div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="nex-password-form">
        {/* Current Password */}
        <div className="nex-form-group">
          <label className="nex-form-label" htmlFor="currentPassword">Current Password</label>
          <div className="nex-password-input-wrap">
            <input
              id="currentPassword"
              type={showCurrent ? "text" : "password"}
              className="nex-form-input"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              required
              autoComplete="current-password"
            />
            <button
              type="button"
              className="nex-password-toggle-btn"
              onClick={() => setShowCurrent(!showCurrent)}
              tabIndex="-1"
              aria-label="Toggle password visibility"
            >
              {showCurrent ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {/* New Password */}
        <div className="nex-form-group">
          <label className="nex-form-label" htmlFor="newPassword">New Password</label>
          <div className="nex-password-input-wrap">
            <input
              id="newPassword"
              type={showNew ? "text" : "password"}
              className="nex-form-input"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Create strong new password"
              required
              autoComplete="new-password"
            />
            <button
              type="button"
              className="nex-password-toggle-btn"
              onClick={() => setShowNew(!showNew)}
              tabIndex="-1"
              aria-label="Toggle password visibility"
            >
              {showNew ? "Hide" : "Show"}
            </button>
          </div>

          {/* Strength Meter Bar */}
          {newPassword.length > 0 && (
            <div className="nex-strength-meter">
              <div className="nex-strength-bar-bg">
                <div
                  className="nex-strength-bar-fill"
                  style={{
                    width: `${strength.percent}%`,
                    backgroundColor: strength.color
                  }}
                />
              </div>
              <span className="nex-strength-label" style={{ color: strength.color }}>
                {strength.label}
              </span>
            </div>
          )}
        </div>

        {/* Confirm Password */}
        <div className="nex-form-group">
          <label className="nex-form-label" htmlFor="confirmPassword">Confirm New Password</label>
          <input
            id="confirmPassword"
            type="password"
            className="nex-form-input"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-type new password"
            required
            autoComplete="new-password"
          />
          {confirmPassword.length > 0 && !isMatch && (
            <span className="nex-form-hint nex-form-hint--error">Passwords do not match.</span>
          )}
          {currentPassword && newPassword && currentPassword === newPassword && (
            <span className="nex-form-hint nex-form-hint--error">
              New password cannot be the same as your current password.
            </span>
          )}
        </div>

        {/* Password Requirements Checklist */}
        <div className="nex-password-checklist">
          <div className="nex-checklist-title">Password Requirements:</div>
          <ul className="nex-checklist-items">
            <li className={ruleMinLength ? "passed" : ""}>
              <span className="bullet">{ruleMinLength ? "✓" : "○"}</span> At least 8 characters
            </li>
            <li className={ruleUppercase ? "passed" : ""}>
              <span className="bullet">{ruleUppercase ? "✓" : "○"}</span> 1 uppercase letter (A-Z)
            </li>
            <li className={ruleLowercase ? "passed" : ""}>
              <span className="bullet">{ruleLowercase ? "✓" : "○"}</span> 1 lowercase letter (a-z)
            </li>
            <li className={ruleNumber ? "passed" : ""}>
              <span className="bullet">{ruleNumber ? "✓" : "○"}</span> 1 numeric digit (0-9)
            </li>
            <li className={ruleSpecial ? "passed" : ""}>
              <span className="bullet">{ruleSpecial ? "✓" : "○"}</span> 1 special character (!@#$%^&*)
            </li>
          </ul>
        </div>

        <div className="nex-form-actions">
          <button
            type="submit"
            className="nex-btn nex-btn--primary"
            disabled={!isFormValid || isLoading}
          >
            {isLoading ? (
              <span className="nex-btn-loading">
                <span className="nex-spinner" /> Updating Password...
              </span>
            ) : (
              "Update Password"
            )}
          </button>
        </div>
      </form>
    </div>
  );
}

export default ChangePasswordForm;
