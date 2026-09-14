// Shared rate limiters. Only login is limited for now — add per-module
// limiters here (not inline in routes) so policy stays in one place.

const rateLimit = require('express-rate-limit');

// 100 attempts / 15 min per IP: generous for dev/testing, stops brute force.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many login attempts. Try again later.' },
});

// Customer order placement: per-minute cap stops order spam / retry storms.
const orderLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many order attempts. Please wait a moment.' },
});

// Customer session/menu reads: generous cap, still abuse-resistant.
const customerLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please wait a moment.' },
});

module.exports = { loginLimiter, orderLimiter, customerLimiter };
