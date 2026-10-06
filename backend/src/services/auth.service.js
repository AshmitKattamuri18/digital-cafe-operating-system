// Auth business logic.
// Uses the live PostgreSQL schema through Prisma.
// Staff accounts only: OWNER / KITCHEN.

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
    restaurantId: user.restaurant_id,
  };
}

async function login(email, password) {
  const user = await prisma.users.findUnique({
    where: {
      email: String(email).trim().toLowerCase(),
    },
  });

  // Generic response prevents user enumeration.
  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  const matches = await bcrypt.compare(password, user.password_hash);

  if (!matches) {
    throw new AppError('Invalid email or password.', 401);
  }

  const token = signToken({
    userId: user.id,
    role: user.role,
    restaurantId: user.restaurant_id,
  });

  return {
    token,
    user: toSafeUser(user),
  };
}

module.exports = {
  login,
  toSafeUser,
};