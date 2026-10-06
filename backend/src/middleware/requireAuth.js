const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { verifyToken } = require('../utils/jwt');

async function requireAuth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');

    if (scheme !== 'Bearer' || !token) {
      throw new AppError(
        'Authentication required. Send "Authorization: Bearer <token>".',
        401
      );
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

    const user = await prisma.users.findUnique({
      where: { id: claims.userId },
    });

    if (!user) {
      throw new AppError('Account is disabled or no longer exists.', 401);
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      restaurantId: user.restaurant_id,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = requireAuth;
