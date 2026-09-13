// Minimal JWT helpers — claims carry only what downstream code needs.
// Secret + expiry come from env (config/env.js). Never hardcode either here.

const jwt = require('jsonwebtoken');
const env = require('../config/env');

function signToken({ userId, role, restaurantId }) {
  return jwt.sign({ userId, role, restaurantId }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

function verifyToken(token) {
  // Throws TokenExpiredError / JsonWebTokenError — callers map to 401.
  return jwt.verify(token, env.jwtSecret);
}

module.exports = { signToken, verifyToken };
