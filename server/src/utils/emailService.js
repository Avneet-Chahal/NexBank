/**
 * NexBank – Brevo Transactional Email Service
 *
 * Uses Brevo REST API: POST https://api.brevo.com/v3/smtp/email
 * - Backend-only API key (BREVO_API_KEY)
 * - Configurable sender identity (BREVO_SENDER_EMAIL, BREVO_SENDER_NAME, BREVO_REPLY_TO)
 * - Timeout & safe error handling (never logs API keys, OTPs, or sensitive payloads)
 */

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const DEFAULT_SENDER_NAME = "NexBank Security & Customer Relations";
const REQUEST_TIMEOUT_MS = 10000;

/**
 * Determines which HTTPS email provider to use: 'gas' (Google Apps Script) or 'brevo'.
 */
export function getActiveEmailProvider() {
  const explicit = (process.env.EMAIL_PROVIDER || "").trim().toLowerCase();
  if (explicit === "gas" || explicit === "brevo") return explicit;
  if ((process.env.GAS_EMAIL_URL || "").trim()) return "gas";
  return "brevo";
}

/**
 * Escapes dynamic text before embedding into HTML email templates
 * to prevent HTML/XSS injection.
 */
function escapeHtml(value = "") {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isValidEmail(email = "") {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

/**
 * Reads and validates Brevo configuration from backend environment variables.
 */
export function getBrevoConfig() {
  const apiKey = (process.env.BREVO_API_KEY || "").trim();
  const senderEmail = (process.env.BREVO_SENDER_EMAIL || "").trim();
  const senderName = (process.env.BREVO_SENDER_NAME || DEFAULT_SENDER_NAME).trim();
  const replyTo = (process.env.BREVO_REPLY_TO || "").trim();

  if (!apiKey) {
    return { valid: false, reason: "BREVO_API_KEY is not configured" };
  }
  if (!isValidEmail(senderEmail)) {
    return { valid: false, reason: "BREVO_SENDER_EMAIL is missing or invalid" };
  }
  if (replyTo && !isValidEmail(replyTo)) {
    return { valid: false, reason: "BREVO_REPLY_TO is invalid" };
  }

  return {
    valid: true,
    apiKey,
    senderEmail,
    senderName,
    replyTo: replyTo || null
  };
}

/**
 * Reads and validates Google Apps Script HTTPS email relay configuration.
 */
export function getGasConfig() {
  const url = (process.env.GAS_EMAIL_URL || "").trim();
  const secret = (process.env.GAS_EMAIL_SECRET || "").trim();
  const senderName = (process.env.BREVO_SENDER_NAME || DEFAULT_SENDER_NAME).trim();

  if (!url || !url.startsWith("https://")) {
    return { valid: false, reason: "GAS_EMAIL_URL is missing or invalid" };
  }
  if (!secret) {
    return { valid: false, reason: "GAS_EMAIL_SECRET is not configured" };
  }

  return { valid: true, url, secret, senderName };
}

/**
 * Verifies active email provider configuration safely for /api/health (never exposes secrets).
 */
export async function verifyEmailConfig() {
  const provider = getActiveEmailProvider();
  if (provider === "gas") {
    const cfg = getGasConfig();
    if (!cfg.valid) {
      return { configured: false, verified: false, provider: "Google Apps Script (HTTPS)", reason: cfg.reason };
    }
    return { configured: true, verified: true, provider: "Google Apps Script (HTTPS)" };
  }

  const cfg = getBrevoConfig();
  if (!cfg.valid) {
    return { configured: false, verified: false, provider: "Brevo", reason: cfg.reason };
  }
  return { configured: true, verified: true, provider: "Brevo" };
}

/**
 * Sends email via Google Apps Script Web App over HTTPS (port 443, no SMTP required).
 */
async function sendViaGas({ to, subject, htmlContent, textContent, replyTo }) {
  if (!isValidEmail(to)) {
    return { sent: false, reason: "Invalid or missing recipient email address" };
  }

  const cfg = getGasConfig();
  if (!cfg.valid) {
    return { sent: false, reason: cfg.reason };
  }

  if (replyTo && !isValidEmail(replyTo)) {
    return { sent: false, reason: "Invalid reply-to email address" };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(cfg.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({
        secret: cfg.secret,
        to: String(to).trim(),
        senderName: cfg.senderName,
        subject,
        htmlBody: htmlContent,
        textBody: textContent,
        ...(replyTo ? { replyTo: String(replyTo).trim() } : {})
      }),
      signal: controller.signal
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || data?.success !== true) {
      const errMsg = data?.error || `Apps Script relay rejected request (HTTP ${response.status})`;
      console.error(`[EMAIL][GAS] Delivery rejected: ${errMsg}`);
      return { sent: false, reason: errMsg, statusCode: response.status };
    }

    const messageId = data.messageId || `gas-${Date.now()}`;
    console.log(`[EMAIL][GAS] Email delivered via HTTPS relay (ID: ${messageId})`);
    return { sent: true, messageId };
  } catch (err) {
    const isTimeout = err?.name === "AbortError";
    const reason = isTimeout ? "Apps Script relay request timed out" : err?.message || "Network error";
    console.error(`[EMAIL][GAS] Request failed: ${reason}`);
    return { sent: false, reason };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Unified transactional email dispatcher (selects Google Apps Script HTTPS or Brevo API)
 */
async function sendTransactionalEmail(params) {
  const provider = getActiveEmailProvider();
  if (provider === "gas") {
    return sendViaGas(params);
  }
  return sendViaBrevo(params);
}

/**
 * Core Brevo transactional email sender with AbortController timeout.
 */
async function sendViaBrevo({ to, toName, subject, htmlContent, textContent, replyTo }) {
  if (!isValidEmail(to)) {
    return { sent: false, reason: "Invalid or missing recipient email address" };
  }

  const cfg = getBrevoConfig();
  if (!cfg.valid) {
    return { sent: false, reason: cfg.reason };
  }

  const effectiveReplyTo = replyTo || cfg.replyTo;
  if (effectiveReplyTo && !isValidEmail(effectiveReplyTo)) {
    return { sent: false, reason: "Invalid reply-to email address" };
  }

  const payload = {
    sender: {
      name: cfg.senderName,
      email: cfg.senderEmail
    },
    to: [
      {
        email: String(to).trim(),
        ...(toName ? { name: String(toName).trim() } : {})
      }
    ],
    subject,
    htmlContent,
    textContent
  };

  if (effectiveReplyTo) {
    payload.replyTo = { email: String(effectiveReplyTo).trim() };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(BREVO_API_URL, {
      method: "POST",
      headers: {
        "api-key": cfg.apiKey,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      const errMsg = data?.message || data?.code || `Brevo API rejected request (HTTP ${response.status})`;
      console.error(`[EMAIL][BREVO] Delivery rejected (HTTP ${response.status}): ${errMsg}`);
      return { sent: false, reason: errMsg, statusCode: response.status };
    }

    if (!data?.messageId) {
      console.error("[EMAIL][BREVO] Unexpected response without messageId.");
      return { sent: false, reason: "Brevo API did not return a messageId confirmation" };
    }

    console.log(`[EMAIL][BREVO] Email accepted for delivery (MessageID: ${data.messageId})`);
    return { sent: true, messageId: data.messageId };
  } catch (err) {
    const isTimeout = err?.name === "AbortError";
    const reason = isTimeout ? "Brevo API request timed out" : err?.message || "Network error";
    console.error(`[EMAIL][BREVO] Request failed: ${reason}`);
    return { sent: false, reason };
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Sends Welcome / Account Registration confirmation email
 */
export async function sendRegistrationEmail({ to, name, accountNumber, accountType }) {
  const rawName = (name || "Customer").trim();
  const safeName = escapeHtml(rawName);
  const safeAccountNumber = accountNumber ? escapeHtml(accountNumber) : null;
  const safeAccountType = accountType ? escapeHtml(accountType) : "Savings Account";

  const subject = "Welcome to NexBank | Your Account Has Been Successfully Created";

  const textContent = `Dear ${rawName},

Welcome to NexBank!

We are delighted to confirm that your registration has been successfully completed.${
    accountNumber ? `\nAccount Number: ${accountNumber}` : ""
  }
Account Type: ${accountType || "Savings Account"}

Your NexBank digital banking journey starts here. You can now access convenient digital banking services, monitor your accounts, and manage your transactions securely.

Security Reminder:
- Never share your password or One-Time Password (OTP).
- NexBank will never ask you to disclose your password or OTP over email or telephone.
- Contact our support team immediately if you did not initiate this registration.

Warm regards,
NexBank Customer Relations Team
Secure Banking. Smarter Tomorrow.`;

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#f3f4f6;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
    <tr>
      <td style="background:#0f172a;padding:26px 32px;">
        <div style="font-size:22px;font-weight:700;color:#ffffff;">NexBank</div>
        <div style="font-size:12px;color:#94a3b8;margin-top:4px;letter-spacing:0.04em;text-transform:uppercase;">Secure Banking. Smarter Tomorrow.</div>
      </td>
    </tr>
    <tr>
      <td style="padding:32px;">
        <h1 style="margin:0 0 18px;font-size:20px;font-weight:700;color:#0f172a;">Your NexBank Account Is Ready</h1>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#374151;">Dear <strong>${safeName}</strong>,</p>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#374151;">Welcome to <strong>NexBank</strong>! We are delighted to confirm that your registration has been successfully completed and your account is now active.</p>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
          <tr>
            <td style="padding:16px 20px;">
              ${
                safeAccountNumber
                  ? `<div style="font-size:13px;color:#64748b;margin-bottom:6px;">Account Number: <strong style="color:#0f172a;font-family:monospace;">${safeAccountNumber}</strong></div>`
                  : ""
              }
              <div style="font-size:13px;color:#64748b;">Account Type: <strong style="color:#0f172a;">${safeAccountType}</strong></div>
            </td>
          </tr>
        </table>

        <div style="margin:20px 0;padding:16px 20px;background:#fefce8;border-left:4px solid #eab308;border-radius:6px;">
          <div style="font-size:14px;font-weight:700;color:#854d0e;margin-bottom:8px;">Security Reminder</div>
          <ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.6;color:#713f12;">
            <li>Never share your password or One-Time Password (OTP).</li>
            <li>NexBank will never ask for your password or OTP via email or phone.</li>
            <li>Contact our support team immediately if you did not initiate this registration.</li>
          </ul>
        </div>

        <p style="margin:14px 0 0;font-size:14px;line-height:1.6;color:#111827;">
          Warm regards,<br/>
          <strong>NexBank Customer Relations Team</strong>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendTransactionalEmail({ to, toName: rawName, subject, htmlContent, textContent });
}

/**
 * Sends 6-digit Two-Factor Authentication (2FA) Login OTP email
 */
export async function sendLoginOtpEmail({
  to,
  name,
  otp,
  expiresInMinutes = 5,
  timestamp,
  deviceInfo,
  ipAddress
}) {
  if (!otp) {
    return { sent: false, reason: "Missing OTP" };
  }

  const rawName = (name || "Customer").trim();
  const safeName = escapeHtml(rawName);
  const safeOtp = escapeHtml(otp);
  const signInTime = timestamp || new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
  const safeTime = escapeHtml(signInTime);
  const safeDevice = escapeHtml(deviceInfo || "Web Browser");
  const safeIp = escapeHtml(ipAddress || "127.0.0.1");

  const subject = "NexBank Security Verification | Your Login OTP";

  const textContent = `Dear ${rawName},

We received a login verification request for your NexBank account.

Your One-Time Password (OTP): ${otp}

This OTP expires in ${expiresInMinutes} minutes and can only be used once.

Login Details:
- Time: ${signInTime}
- Device: ${deviceInfo || "Web Browser"}
- IP Address: ${ipAddress || "127.0.0.1"}

Security Warning:
Never share this OTP with anyone, including anyone claiming to represent NexBank. If you did not attempt to sign in, ignore this message and contact NexBank support.

Warm regards,
NexBank Security Team`;

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px 12px;background-color:#f3f4f6;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e5e7eb;">
    <tr>
      <td style="background:#0f172a;padding:26px 32px;">
        <div style="font-size:22px;font-weight:700;color:#ffffff;">NexBank</div>
        <div style="font-size:12px;color:#94a3b8;margin-top:4px;letter-spacing:0.04em;text-transform:uppercase;">Two-Factor Login Verification</div>
      </td>
    </tr>
    <tr>
      <td style="padding:32px;">
        <h1 style="margin:0 0 18px;font-size:20px;font-weight:700;color:#0f172a;">Verify Your Identity</h1>
        <p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:#374151;">Dear <strong>${safeName}</strong>,</p>
        <p style="margin:0 0 18px;font-size:15px;line-height:1.65;color:#374151;">Use the One-Time Password (OTP) below to complete your sign-in to NexBank:</p>

        <div style="margin:22px 0;padding:20px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;text-align:center;">
          <div style="font-size:12px;font-weight:600;color:#166534;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">Login Verification OTP</div>
          <div style="font-size:34px;font-weight:800;letter-spacing:0.22em;color:#065f46;font-family:monospace;">${safeOtp}</div>
          <div style="font-size:13px;color:#15803d;margin-top:8px;">Expires in <strong>${expiresInMinutes} minutes</strong> &bull; Single-use only</div>
        </div>

        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
          <tr>
            <td style="padding:14px 18px;font-size:13px;line-height:1.6;color:#475569;">
              <div><strong>Time:</strong> ${safeTime}</div>
              <div><strong>Device:</strong> ${safeDevice}</div>
              <div><strong>IP Address:</strong> ${safeIp}</div>
            </td>
          </tr>
        </table>

        <div style="margin:20px 0;padding:14px 18px;background:#fef2f2;border-left:4px solid #dc2626;border-radius:6px;">
          <div style="font-size:13.5px;font-weight:700;color:#991b1b;margin-bottom:4px;">Security Warning</div>
          <p style="margin:0;font-size:13px;line-height:1.6;color:#7f1d1d;">
            Never share this OTP with anyone. NexBank staff will never ask for your OTP. If you did not initiate this login, contact NexBank support immediately.
          </p>
        </div>

        <p style="margin:18px 0 0;font-size:14px;line-height:1.6;color:#111827;">
          Warm regards,<br/>
          <strong>NexBank Security Team</strong>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return sendTransactionalEmail({ to, toName: rawName, subject, htmlContent, textContent });
}

/**
 * Sends Login Confirmation security notification
 */
export async function sendLoginEmail({ to, name, timestamp }) {
  const safeName = escapeHtml(name || "Customer");
  const signInTime = escapeHtml(timestamp || new Date().toLocaleString());
  const subject = "NexBank Security Alert — New Sign-In Detected";
  const textContent = `Hello ${name || "Customer"}, a new sign-in to your NexBank account was detected at ${signInTime}.`;
  const htmlContent = `<p>Hello <strong>${safeName}</strong>,</p><p>A new sign-in to your NexBank account was detected at <strong>${signInTime}</strong>.</p><p>Warm regards,<br/><strong>NexBank Security Team</strong></p>`;

  return sendTransactionalEmail({ to, toName: name, subject, htmlContent, textContent });
}

/**
 * Sends a new support ticket notification to the designated NexBank administrator.
 * The customer's email is set as reply-to so the admin can respond directly.
 */
export async function sendSupportTicketAdminEmail({
  to,
  customerName,
  customerEmail,
  accountNumber,
  ticketId,
  category,
  subject,
  description,
  transactionReference,
  priority
}) {
  const adminEmail = String(to || "").trim();
  const rawCustomerName = String(customerName || "NexBank Customer").trim();
  const rawCustomerEmail = String(customerEmail || "").trim();
  const safeCustomerName = escapeHtml(rawCustomerName);
  const safeCustomerEmail = escapeHtml(rawCustomerEmail || "Not provided");
  const safeAccountNumber = escapeHtml(accountNumber || "Not provided");
  const safeTicketId = escapeHtml(ticketId || "Unavailable");
  const safeCategory = escapeHtml(category || "General Inquiry");
  const safeSubject = escapeHtml(subject || "Support ticket");
  const safeDescription = escapeHtml(description || "No description provided");
  const safeTransactionReference = escapeHtml(transactionReference || "Not provided");
  const safePriority = escapeHtml(priority || "Normal");

  if (!isValidEmail(adminEmail)) {
    return { sent: false, reason: "Designated administrator email is missing or invalid" };
  }

  const emailSubject = `New NexBank Support Ticket ${ticketId || "Unavailable"} — ${subject || "Support ticket"}`;
  const textContent = `New NexBank support ticket received.

Ticket ID: ${ticketId || "Unavailable"}
Priority: ${priority || "Normal"}
Category: ${category || "General Inquiry"}
Subject: ${subject || "Support ticket"}

Customer: ${rawCustomerName}
Customer Email: ${rawCustomerEmail || "Not provided"}
Account Number: ${accountNumber || "Not provided"}
Transaction Reference: ${transactionReference || "Not provided"}

Issue Description:
${description || "No description provided"}

Reply to this email to contact the customer.`;

  const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /></head>
<body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#0f172a;">
  <div style="max-width:680px;margin:24px auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
    <div style="padding:24px;background:#0f172a;color:#ffffff;">
      <h1 style="margin:0;font-size:22px;">New NexBank Support Ticket</h1>
      <p style="margin:8px 0 0;color:#cbd5e1;">A customer submitted a new issue for review.</p>
    </div>
    <div style="padding:24px;">
      <p style="margin-top:0;"><strong>Ticket:</strong> ${safeTicketId}</p>
      <p><strong>Priority:</strong> ${safePriority}</p>
      <p><strong>Category:</strong> ${safeCategory}</p>
      <p><strong>Subject:</strong> ${safeSubject}</p>
      <hr style="border:0;border-top:1px solid #e2e8f0;margin:20px 0;" />
      <p><strong>Submitted by:</strong> ${safeCustomerName}</p>
      <p><strong>Customer Email:</strong> ${safeCustomerEmail}</p>
      <p><strong>Account Number:</strong> ${safeAccountNumber}</p>
      <p><strong>Transaction Reference:</strong> ${safeTransactionReference}</p>
      <h2 style="font-size:16px;margin-top:24px;">Issue Description</h2>
      <div style="padding:14px;border-left:4px solid #2563eb;background:#eff6ff;border-radius:8px;white-space:pre-wrap;">${safeDescription}</div>
      <p style="margin-top:24px;color:#475569;font-size:13px;">Reply to this email to contact the customer directly.</p>
    </div>
  </div>
</body>
</html>`;

  return sendTransactionalEmail({
    to: adminEmail,
    toName: "NexBank Administrator",
    subject: emailSubject,
    htmlContent,
    textContent,
    replyTo: isValidEmail(rawCustomerEmail) ? rawCustomerEmail : null
  });
}

export default {
  getBrevoConfig,
  verifyEmailConfig,
  sendRegistrationEmail,
  sendLoginOtpEmail,
  sendLoginEmail,
  sendSupportTicketAdminEmail
};
