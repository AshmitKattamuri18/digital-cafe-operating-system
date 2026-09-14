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
} = require('../validators/customer.validator');
const customerController = require('../controllers/customer.controller');

const router = Router();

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

module.exports = router;
