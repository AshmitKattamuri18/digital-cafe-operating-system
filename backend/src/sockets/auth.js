// Socket authentication hook.
// - Staff clients send their JWT as handshake.auth.token (or an
//   Authorization: Bearer header) → verified, attached as socket.user.
// - Customer kiosks send no token → connected as guests (socket.user = null).
//   Table/session scoping for customers is NOT implemented here; a later step
//   will gate room:join on dining-session context. Guests must never be able
//   to join the staff-only `kitchen` / `owner` rooms (enforced in index.js).

const { verifyToken } = require('../utils/jwt');

function staffSocketAuth(socket, next) {
  const fromAuth = socket.handshake.auth && socket.handshake.auth.token;
  const fromHeader = socket.handshake.headers && socket.handshake.headers.authorization;
  const bearer = fromHeader && fromHeader.startsWith('Bearer ') ? fromHeader.slice(7) : null;
  const token = fromAuth || bearer || null;

  if (!token) {
    socket.user = null; // guest (customer kiosk) — allowed for now
    return next();
  }

  try {
    const claims = verifyToken(token);
    socket.user = { id: claims.userId, role: claims.role, restaurantId: claims.restaurantId };
    return next();
  } catch (err) {
    return next(new Error('Invalid socket token'));
  }
}

module.exports = { staffSocketAuth };
