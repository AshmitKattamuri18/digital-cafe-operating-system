// Payment routes — mounted at /api/payments by routes/index.js.
// Customer endpoints are public (sessionToken is the credential).
// Staff endpoints reuse JWT authentication + role authorization.

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const { z } = require('zod');
const {
  sessionTokenParam,
  paymentIdParam,
  billIdParam,
  initiateBodySchema,
  verifyBodySchema,
  cancelBodySchema,
  failBodySchema,
} = require('../validators/payment.validator');
const paymentController = require('../controllers/payment.controller');

const router = Router();

// Customer: payment initiation & verification (public, sessionToken-based)
router.post(
  '/session/:sessionToken',
  validate({ params: sessionTokenParam, body: initiateBodySchema }),
  asyncHandler(paymentController.initiatePayment)
);

router.post(
  '/session/:sessionToken/verify',
  validate({ params: sessionTokenParam, body: verifyBodySchema }),
  asyncHandler(paymentController.verifyPayment)
);

// cancel/fail routes need BOTH sessionToken AND paymentId validated.
// validate({ params }) overwrites params on each call, so merge the
// two schemas into one so both are validated together.
const cancelParams = sessionTokenParam.merge(paymentIdParam);
const failParams = sessionTokenParam.merge(paymentIdParam);

router.post(
  '/session/:sessionToken/cancel/:paymentId',
  validate({ params: cancelParams, body: cancelBodySchema }),
  asyncHandler(paymentController.cancelPayment)
);

router.post(
  '/session/:sessionToken/fail/:paymentId',
  validate({ params: failParams, body: failBodySchema }),
  asyncHandler(paymentController.failPayment)
);

// Staff: payment lookup (authenticated, any staff role)
router.get(
  '/bill/:billId',
  requireAuth,
  requireRole('OWNER', 'KITCHEN'),
  validate({ params: billIdParam }),
  asyncHandler(paymentController.getPaymentByBill)
);

router.get(
  '/:id',
  requireAuth,
  requireRole('OWNER', 'KITCHEN'),
  validate({ params: { id: z.string().uuid('Invalid payment id') } }),
  asyncHandler(paymentController.getPayment)
);

module.exports = router;