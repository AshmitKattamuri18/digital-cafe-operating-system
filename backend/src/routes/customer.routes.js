// Customer routes — mounted at /api/customer by routes/index.js.
// PUBLIC: no requireAuth here. The dining sessionToken (opaque, server-issued)
// authorizes each call, scoped to its own session inside the service.

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { customerLimiter, orderLimiter } = require('../middleware/rateLimit');
const {
  sessionStartSchema,
  sessionTokenParam,
  menuQuerySchema,
  orderCreateSchema,
  sessionOrdersQuerySchema,
  orderIdParam,
  sessionTokenQuery,
  waiterRequestCreateSchema,
  waiterRequestListQuerySchema,
} = require('../validators/customer.validator');
const customerController = require('../controllers/customer.controller');

const router = Router();

router.get(
  '/tables',
  asyncHandler(customerController.listAvailableTables)
);

router.post(
  '/session',
  customerLimiter,
  validate({ body: sessionStartSchema }),
  asyncHandler(customerController.startSession)
);
router.get(
  '/session/:sessionToken',
  validate({ params: sessionTokenParam }),
  asyncHandler(customerController.getSession)
);

router.get('/menu', validate({ query: menuQuerySchema }), asyncHandler(customerController.getMenu));

router.post(
  '/orders',
  orderLimiter,
  validate({ body: orderCreateSchema }),
  asyncHandler(customerController.createOrder)
);
router.get(
  '/orders',
  validate({ query: sessionOrdersQuerySchema }),
  asyncHandler(customerController.listOrders)
);
router.get(
  '/orders/:id',
  validate({ params: orderIdParam, query: sessionTokenQuery }),
  asyncHandler(customerController.getOrder)
);

// Waiter requests — customer-facing. sessionToken in body (create) or
// query (list) is the sole authority; ownership comes from the verified
// DiningSession row.
router.post(
  '/waiter-requests',
  customerLimiter,
  validate({ body: waiterRequestCreateSchema }),
  asyncHandler(customerController.createWaiterRequest)
);
router.get(
  '/waiter-requests',
  validate({ query: waiterRequestListQuerySchema }),
  asyncHandler(customerController.listWaiterRequests)
);

module.exports = router;
