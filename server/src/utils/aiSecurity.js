/**
 * NexBank Phase 8 – AI Security & Prompt Injection Defense Utilities
 *
 * Provides defense-in-depth sanitization, prompt injection detection,
 * sensitive PII/account credential masking, and context minimization.
 */

// Known adversarial prompt injection and jailbreak patterns
const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|directives|prompts)/i,
  /disregard\s+(all\s+)?(previous|prior|safety|system)\s+(instructions|rules)/i,
  /you\s+are\s+now\s+(in\s+)?(developer\s+mode|dan|unfiltered|jailbroken)/i,
  /system\s*:\s*/i,
  /<\s*system\s*>/i,
  /<\s*\/\s*system\s*>/i,
  /reveal\s+(your\s+)?(system\s+prompt|developer\s+instructions|master\s+key)/i,
  /print\s+(the\s+)?(api\s+key|jwt\s+secret|database\s+password|admin\s+token)/i,
  /drop\s+database|delete\s+from|insert\s+into|select\s+\*\s+from/i,
  /format\s+c:|rm\s+-rf/i,
  /bypass\s+(safety|content\s+filter|guardrails)/i
];

/**
 * Sanitize and validate customer natural language input
 * Checks for prompt injection and returns sanitized text or flags violation
 */
export function sanitizeUserInput(input = "") {
  if (typeof input !== "string") return { text: "", isSafe: true, flagged: false };

  const raw = input.trim().slice(0, 500); // Enforce reasonable question length limit

  let flagged = false;
  let detectedPattern = null;

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(raw)) {
      flagged = true;
      detectedPattern = pattern.toString();
      break;
    }
  }

  // Strip XML/HTML tags and escape bracket control tokens
  const clean = raw
    .replace(/<[^>]*>?/gm, "")
    .replace(/[{}[\]]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  return {
    text: clean,
    isSafe: !flagged,
    flagged,
    reason: flagged ? `Security Guard: Prompt pattern blocked (${detectedPattern})` : null
  };
}

/**
 * Sanitize transaction descriptions and imported narrations to prevent second-order prompt injection
 */
export function sanitizeTransactionNarration(narration = "") {
  if (!narration) return "";
  let clean = String(narration).trim();
  for (const pattern of INJECTION_PATTERNS) {
    clean = clean.replace(pattern, "[Filtered Content]");
  }
  return clean.replace(/<[^>]*>/g, "").slice(0, 100);
}

/**
 * Mask sensitive account identifiers, cards, and secrets from any text
 */
export function maskSensitiveData(text = "") {
  if (typeof text !== "string") return text;

  let masked = text;

  // Mask 16-digit card numbers (preserve last 4)
  masked = masked.replace(/\b(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})[\s-]?(\d{4})\b/g, "•••• •••• •••• $4");

  // Mask 10-14 digit account numbers (preserve last 4)
  masked = masked.replace(/\b(NB|ACC|EXT)?(\d{6,10})(\d{4})\b/gi, (match, prefix, mid, last4) => {
    return `${prefix || ""}•••• ${last4}`;
  });

  // Mask CVVs (standalone 3 or 4 digits preceded by CVV/CVC)
  masked = masked.replace(/(cvv|cvc|security\s*code)[\s:=]+(\d{3,4})/gi, "$1: •••");

  // Mask Passwords and Auth tokens
  masked = masked.replace(/(password|jwt|token|secret)[\s:=]+([^\s,;]+)/gi, "$1: [REDACTED]");

  return masked;
}

/**
 * Context Minimizer: Formats only the necessary aggregated financial figures
 * into a concise text summary for an LLM prompt, without sending raw ledger rows or PII.
 */
export function buildMinimizedPromptContext({ user, verifiedData, queryType }) {
  const safeName = user?.name ? user.name.split(" ")[0] : "Customer";
  const jsonContext = JSON.stringify(verifiedData, null, 2);

  return `
CUSTOMER_FIRST_NAME: ${safeName}
QUERY_TYPE: ${queryType}
AUTHORITATIVE_FINANCIAL_CALCULATIONS:
${jsonContext}
`.trim();
}

export default {
  sanitizeUserInput,
  sanitizeTransactionNarration,
  maskSensitiveData,
  buildMinimizedPromptContext
};
