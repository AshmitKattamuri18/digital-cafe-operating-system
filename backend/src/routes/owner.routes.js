// Owner dashboard routes — mounted at /api/owner by routes/index.js.
// All routes require OWNER role via JWT. Single-café system: restaurantId
// always comes from req.user, never from the request.

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const {
  ordersQuerySchema,
  billsQuerySchema,
  sessionsQuerySchema,
} = require('../validators/owner.validator');
const ownerController = require('../controllers/owner.controller');

const router = Router();

// All owner routes: authenticate + require OWNER role
router.use(requireAuth, requireRole('OWNER'));

// Dashboard snapshot
router.get(
  '/dashboard',
  asyncHandler(ownerController.getDashboard)
);

// Tables with active session info
router.get(
  '/tables',
  asyncHandler(ownerController.listTables)
);

// Dining sessions
router.get(
  '/sessions',
  validate({ query: sessionsQuerySchema }),
  asyncHandler(ownerController.listSessions)
);

// Orders (supports status, tableNumber filters)
router.get(
  '/orders',
  validate({ query: ordersQuerySchema }),
  asyncHandler(ownerController.listOrders)
);

// Bills + payment status
router.get(
  '/bills',
  validate({ query: billsQuerySchema }),
  asyncHandler(ownerController.listBills)
);

module.exports = router;
