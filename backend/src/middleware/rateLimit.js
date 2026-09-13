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

module.exports = { loginLimiter };
