import React, { useState } from "react";
import apiClient from "../../services/apiClient";
import "./publicComponents.css";

/**
 * ContactForm Component
 * 
 * Public contact inquiry form backed by the support-ticket inquiry endpoint.
 */
export function ContactForm() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    category: "General Inquiry",
    subject: "",
    message: ""
  });

  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null); // { success: boolean, message: string, inquiryId?: string }

  const validate = () => {
    const errs = {};

    if (!formData.name.trim() || formData.name.trim().length < 2) {
      errs.name = "Full name is required (minimum 2 characters).";
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      errs.email = "Email address is required.";
    } else if (!emailRegex.test(formData.email.trim())) {
      errs.email = "Please enter a valid email address.";
    }

    if (!formData.subject.trim() || formData.subject.trim().length < 3) {
      errs.subject = "Subject is required (minimum 3 characters).";
    }

    if (!formData.message.trim() || formData.message.trim().length < 10) {
      errs.message = "Message must be at least 10 characters long.";
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));

    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validate()) return;

    setIsSubmitting(true);
    setSubmitResult(null);

    try {
      const response = await apiClient.post("/tickets/inquiry", formData);
      const data = response.data;
      if (data.success === false) {
        throw new Error(data.error?.message || data.message || "Failed to submit your inquiry.");
      }

      setSubmitResult({
        success: true,
        message: data.message || "Your inquiry has been submitted successfully.",
        inquiryId:
          data.data?.referenceNumber ||
          data.data?.inquiryId ||
          data.data?.ticketId ||
          null
      });

      setFormData({
        name: "",
        email: "",
        category: "General Inquiry",
        subject: "",
        message: ""
      });
    } catch (err) {
      setSubmitResult({
        success: false,
        message: err.message || "Unable to submit your inquiry. Please try again."
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="nex-contact-form-wrap">
      {submitResult && (
        <div
          className={`nex-contact-alert ${
            submitResult.success ? "nex-contact-alert--success" : "nex-contact-alert--error"
          }`}
          role="alert"
        >
          <div className="nex-contact-alert__icon">
            {submitResult.success ? (
              <svg viewBox="0 0 20 20" fill="currentColor" width="20" height="20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" fill="currentColor" width="20" height="20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
            )}
          </div>
          <div className="nex-contact-alert__body">
            <h4 className="nex-contact-alert__title">
              {submitResult.success ? "Inquiry Registered Successfully" : "Submission Failed"}
            </h4>
            <p className="nex-contact-alert__text">{submitResult.message}</p>
            {submitResult.inquiryId && (
              <p className="nex-contact-alert__ref">
                Reference ID: <strong>{submitResult.inquiryId}</strong>
              </p>
            )}
          </div>
        </div>
      )}

      <form className="nex-contact-form" onSubmit={handleSubmit} noValidate>
        <div className="nex-contact-form__row">
          <div className="nex-form-group">
            <label htmlFor="contact-name" className="nex-form-label">
              Full Name <span className="nex-required">*</span>
            </label>
            <input
              id="contact-name"
              type="text"
              name="name"
              className={`nex-form-input ${errors.name ? "nex-form-input--error" : ""}`}
              placeholder="Enter your name"
              value={formData.name}
              onChange={handleChange}
              disabled={isSubmitting}
            />
            {errors.name && <span className="nex-form-error">{errors.name}</span>}
          </div>

          <div className="nex-form-group">
            <label htmlFor="contact-email" className="nex-form-label">
              Email Address <span className="nex-required">*</span>
            </label>
            <input
              id="contact-email"
              type="email"
              name="email"
              className={`nex-form-input ${errors.email ? "nex-form-input--error" : ""}`}
              placeholder="Enter your email address"
              value={formData.email}
              onChange={handleChange}
              disabled={isSubmitting}
            />
            {errors.email && <span className="nex-form-error">{errors.email}</span>}
          </div>
        </div>

        <div className="nex-contact-form__row nex-contact-form__row--single">
          <div className="nex-form-group">
            <label htmlFor="contact-category" className="nex-form-label">
              What is this about?
            </label>
            <select
              id="contact-category"
              name="category"
              className="nex-form-select"
              value={formData.category}
              onChange={handleChange}
              disabled={isSubmitting}
            >
              <option value="General Inquiry">General Inquiry</option>
              <option value="Account Verification">Demo account access</option>
              <option value="Transaction Query">Demo transaction question</option>
              <option value="Technical Bug">Technical issue</option>
            </select>
          </div>
        </div>

        <div className="nex-form-group">
          <label htmlFor="contact-subject" className="nex-form-label">
            Subject <span className="nex-required">*</span>
          </label>
          <input
            id="contact-subject"
            type="text"
            name="subject"
            className={`nex-form-input ${errors.subject ? "nex-form-input--error" : ""}`}
            placeholder="Brief summary of your inquiry"
            value={formData.subject}
            onChange={handleChange}
            disabled={isSubmitting}
          />
          {errors.subject && <span className="nex-form-error">{errors.subject}</span>}
        </div>

        <div className="nex-form-group">
          <label htmlFor="contact-message" className="nex-form-label">
            Detailed Message <span className="nex-required">*</span>
          </label>
          <textarea
            id="contact-message"
            name="message"
            rows="5"
            className={`nex-form-textarea ${errors.message ? "nex-form-input--error" : ""}`}
            placeholder="Describe your question or issue in the NexBank demo."
            value={formData.message}
            onChange={handleChange}
            disabled={isSubmitting}
          />
          {errors.message && <span className="nex-form-error">{errors.message}</span>}
        </div>

        <div className="nex-contact-form__submit-wrap">
          <button
            type="submit"
            id="contact-submit-btn"
            className="nex-btn nex-btn--primary nex-btn--lg"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <span className="nex-btn-spinner" />
                <span>Submitting Inquiry...</span>
              </>
            ) : (
              <>
                <span>Send Message</span>
                <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
                  <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
                </svg>
              </>
            )}
          </button>
          <span className="nex-contact-form__note">
            A reference ID is shown after successful submission. Do not include passwords or real financial details.
          </span>
        </div>
      </form>
    </div>
  );
}

export default ContactForm;
