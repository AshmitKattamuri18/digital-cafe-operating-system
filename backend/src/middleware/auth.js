const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { error } = require('../utils/apiResponse');

// Verifies the JWT and attaches { sub, role, restaurantId } to req.user
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) return error(res, 401, 'NO_TOKEN', 'Authorization token required');

  try {
    req.user = jwt.verify(token, env.JWT_SECRET);
    next();
  } catch (err) {
    return error(res, 401, 'INVALID_TOKEN', 'Invalid or expired token');
  }
}

// Usage: requireRole('OWNER') or requireRole('OWNER', 'KITCHEN')
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return error(res, 401, 'NO_TOKEN', 'Authorization token required');
    if (!roles.includes(req.user.role)) {
      return error(res, 403, 'FORBIDDEN', 'You do not have access to this resource');
    }
    next();
  };
}

module.exports = { authenticate, requireRole };
