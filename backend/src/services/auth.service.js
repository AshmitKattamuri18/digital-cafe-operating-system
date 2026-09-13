// Auth business logic (thin: find user → check active → bcrypt → JWT).
// Controllers stay HTTP-only; both developers reuse this service shape.

const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { signToken } = require('../utils/jwt');

function toSafeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    restaurantId: user.restaurantId,
  };
}

async function login(email, password) {
  const user = await prisma.user.findUnique({
    where: { email: String(email).trim().toLowerCase() },
  });

  // One generic message for unknown-email AND wrong-password: never reveal
  // which half of the credential pair was wrong (user enumeration).
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }
  if (!user.isActive) {
    throw new AppError('This account has been disabled.', 403);
  }

  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signToken({
    userId: user.id,
    role: user.role,
    restaurantId: user.restaurantId,
  });

  return { token, user: toSafeUser(user) };
}

module.exports = { login, toSafeUser };
