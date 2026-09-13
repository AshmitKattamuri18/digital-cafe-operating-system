// Auth HTTP layer — no business logic, delegates to auth.service.js.
// Logout: JWTs are stateless, so there is no server-side logout endpoint.
// Clients log out by discarding the stored token (see README).

const authService = require('../services/auth.service');
const { successResponse } = require('../utils/ApiResponse');

async function loginController(req, res) {
  const { email, password } = req.body;
  const { token, user } = await authService.login(email, password);
  return successResponse(res, { message: 'Login successful', token, user });
}

function meController(req, res) {
  // requireAuth already attached the safe user object.
  const { id, name, email, role, restaurantId } = req.user;
  return successResponse(res, {
    message: 'Current user',
    user: { id, name, email, role, restaurantId },
  });
}

module.exports = { loginController, meController };
