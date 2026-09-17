// Owner analytics routes — mounted at /api/analytics.
// All routes require OWNER role via JWT. Single-café: restaurantId
// always comes from req.user, never from the request.

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const { analyticsQuerySchema } = require('../validators/analytics.validator');
const analyticsController = require('../controllers/analytics.controller');

const router = Router();

// All analytics routes: authenticate + require OWNER role
router.use(requireAuth, requireRole('OWNER'));

// Helper to attach query validation to a route handler
const withQuery = (handler) => [
  validate({ query: analyticsQuerySchema }),
  asyncHandler(handler),
];

router.get('/overview', ...withQuery(analyticsController.getOverview));
router.get('/sales', ...withQuery(analyticsController.getSales));
router.get('/orders', ...withQuery(analyticsController.getOrders));
router.get('/menu-performance', ...withQuery(analyticsController.getMenuPerformance));
router.get('/expenses', ...withQuery(analyticsController.getExpenses));
router.get('/reports', ...withQuery(analyticsController.getReports));

module.exports = router;
