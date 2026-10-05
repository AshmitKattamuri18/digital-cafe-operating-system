const { Router } = require('express');

const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');

const {
  sessionIdParam,
  paymentIdParam,
  paymentRouteIdParam,
  billIdParam,
  initiateBodySchema,
  cancelBodySchema,
  failBodySchema,
} = require('../validators/payment.validator');

const paymentController = require('../controllers/payment.controller');

const router = Router();

// ---------------------------------------------------------
// Customer: initiate payment
// POST /api/payment/session/:sessionId
// ---------------------------------------------------------

router.post(
  '/session/:sessionId',
  validate({
    params: sessionIdParam,
    body: initiateBodySchema,
  }),
  asyncHandler(paymentController.initiatePayment)
);

// ---------------------------------------------------------
// Customer: get payment status
// GET /api/payment/session/:sessionId/status
// ---------------------------------------------------------
router.get(
  '/session/:sessionId/status',
  validate({
    params: sessionIdParam,
  }),
  asyncHandler(paymentController.getPaymentStatus)
);

// ---------------------------------------------------------
// ---------------------------------------------------------
// Customer: cancel payment
// POST /api/payment/session/:sessionId/cancel/:paymentId
// ---------------------------------------------------------

const cancelParams = sessionIdParam.merge(paymentIdParam);

router.post(
  '/session/:sessionId/cancel/:paymentId',
  validate({
    params: cancelParams,
    body: cancelBodySchema,
  }),
  asyncHandler(paymentController.cancelPayment)
);

// ---------------------------------------------------------
// Customer: mark payment failed
// POST /api/payment/session/:sessionId/fail/:paymentId
// ---------------------------------------------------------

const failParams = sessionIdParam.merge(paymentIdParam);

router.post(
  '/session/:sessionId/fail/:paymentId',
  validate({
    params: failParams,
    body: failBodySchema,
  }),
  asyncHandler(paymentController.failPayment)
);

// ---------------------------------------------------------
// Staff: get payments for a bill
// GET /api/payment/bill/:billId
// ---------------------------------------------------------

router.get(
  '/bill/:billId',
  requireAuth,
  requireRole('OWNER', 'KITCHEN'),
  validate({
    params: billIdParam,
  }),
  asyncHandler(paymentController.getPaymentByBill)
);

// ---------------------------------------------------------
// Staff: get payment by ID
// GET /api/payment/:id
// ---------------------------------------------------------

router.get(
  '/:id',
  requireAuth,
  requireRole('OWNER', 'KITCHEN'),
  validate({
    params: paymentRouteIdParam,
  }),
  asyncHandler(paymentController.getPayment)
);
module.exports = router;