// Auth routes — mounted at /api/auth by routes/index.js.

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const validate = require('../middleware/validate');
const { loginLimiter } = require('../middleware/rateLimit');
const { loginSchema } = require('../validators/auth.validator');
const { loginController, meController } = require('../controllers/auth.controller');

const router = Router();

router.post('/login', loginLimiter, validate({ body: loginSchema }), asyncHandler(loginController));
router.get('/me', requireAuth, meController);

module.exports = router;
