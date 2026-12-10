import { getClientIp } from "../utils/securityUtils.js";

/**
 * In-memory sliding window rate limiter
 */
function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 20, message = "Too many requests. Please try again later." }) {
  const requests = new Map(); // key -> [timestamps]

  // Periodic cleanup every 5 minutes
  setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of requests.entries()) {
      const valid = timestamps.filter((t) => now - t < windowMs);
      if (valid.length === 0) {
        requests.delete(key);
      } else {
        requests.set(key, valid);
      }
    }
  }, 5 * 60 * 1000).unref();

  return (req, res, next) => {
    // Bypass in test environments if header explicitly opts out
    if (process.env.NODE_ENV === "test" && req.headers["x-bypass-ratelimit"]) {
      return next();
    }

    const ip = getClientIp(req);
    const key = `${ip}:${req.path}`;
    const now = Date.now();

    const timestamps = requests.get(key) || [];
    const validTimestamps = timestamps.filter((t) => now - t < windowMs);

    if (validTimestamps.length >= max) {
      const oldest = validTimestamps[0];
      const retryAfterSec = Math.ceil((oldest + windowMs - now) / 1000);
      res.setHeader("Retry-After", String(Math.max(1, retryAfterSec)));

      return res.status(429).json({
        success: false,
        error: {
          message,
          statusCode: 429,
          retryAfterSeconds: Math.max(1, retryAfterSec)
        },
        timestamp: new Date().toISOString()
      });
    }

    validTimestamps.push(now);
    requests.set(key, validTimestamps);
    next();
  };
}

export const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_LOGIN_MAX, 10) || 25,
  message: "Too many login attempts from this network. Please wait 15 minutes before trying again."
});

export const passwordResetRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_RESET_MAX, 10) || 10,
  message: "Too many password reset requests. Please wait 15 minutes before requesting again."
});

export const otpVerifyRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_OTP_VERIFY_MAX, 10) || 30,
  message: "Too many OTP verification attempts from this network. Please try again later."
});

export const otpResendRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_OTP_RESEND_MAX, 10) || 15,
  message: "Too many OTP resend requests from this network. Please wait before trying again."
});

export default { loginRateLimiter, passwordResetRateLimiter, otpVerifyRateLimiter, otpResendRateLimiter };
