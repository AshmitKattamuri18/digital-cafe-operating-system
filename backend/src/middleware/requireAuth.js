// requireAuth — shared authentication gate for all staff endpoints.
// Expects `Authorization: Bearer <token>`, verifies the JWT, then loads the
// user from the DB (so disabling an account takes effect immediately, even for
// already-issued tokens) and attaches a SAFE user object to req.user.
// Failures → 401. Never attaches passwordHash.

const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { verifyToken } = require('../utils/jwt');

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      throw new AppError('Authentication required. Send "Authorization: Bearer <token>".', 401);
    }

    let claims;
    try {
      claims = verifyToken(token);
    } catch (err) {
      if (err && err.name === 'TokenExpiredError') {
        throw new AppError('Session expired. Please log in again.', 401);
      }
      throw new AppError('Invalid token.', 401);
    }

    const user = await prisma.user.findUnique({ where: { id: claims.userId } });
    if (!user || !user.isActive) {
      throw new AppError('Account is disabled or no longer exists.', 401);
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      restaurantId: user.restaurantId,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = requireAuth;
