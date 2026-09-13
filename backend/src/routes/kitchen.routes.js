// Kitchen routes — mounted at /api/kitchen by routes/index.js.
// OWNER is included alongside KITCHEN: owners oversee the pass and already
// join the kitchen socket room. Real customer traffic is unauthenticated and
// can never reach these endpoints (requireAuth first, role second).

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const {
  uuidParam,
  ordersQuerySchema,
  statusUpdateSchema,
  requestsQuerySchema,
  requestActionSchema,
} = require('../validators/kitchen.validator');
const kitchenController = require('../controllers/kitchen.controller');

const router = Router();

router.use(requireAuth, requireRole('KITCHEN', 'OWNER'));

router.get('/orders', validate({ query: ordersQuerySchema }), asyncHandler(kitchenController.listOrders));
router.get(
  '/orders/:id',
  validate({ params: uuidParam }),
  asyncHandler(kitchenController.getOrder)
);
router.patch(
  '/orders/:id/status',
  validate({ params: uuidParam, body: statusUpdateSchema }),
  asyncHandler(kitchenController.changeStatus)
);

router.get(
  '/requests',
  validate({ query: requestsQuerySchema }),
  asyncHandler(kitchenController.listRequests)
);
router.patch(
  '/requests/:id',
  validate({ params: uuidParam, body: requestActionSchema }),
  asyncHandler(kitchenController.updateRequest)
);

module.exports = router;
