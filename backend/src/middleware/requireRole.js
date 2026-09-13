// requireRole(...roles) — shared role gate. Always used AFTER requireAuth:
//   router.get('/owner/x', requireAuth, requireRole('OWNER'), controller);
// Authenticated-but-wrong-role → 403. Missing req.user (programmer error:
// requireAuth skipped) → 401.

const AppError = require('../utils/AppError');

const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) {
    return next(new AppError('Authentication required.', 401));
  }
  if (!roles.includes(req.user.role)) {
    return next(new AppError('Forbidden: insufficient role.', 403));
  }
  return next();
};

module.exports = requireRole;
