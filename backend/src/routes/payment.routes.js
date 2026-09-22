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
  sessionTokenParam,
  initiateBodySchema,
  verifyBodySchema,
  cancelBodySchema,
  failBodySchema,
} = require('../validators/payment.validator');

const paymentController = require('../controllers/payment.controller');

const router = Router();

// ---------------------------------------------------------
// Customer: initiate payment
// POST /api/payment/session/:sessionToken
// ---------------------------------------------------------

router.post(
  '/session/:sessionToken',
  validate({
    params: sessionTokenParam,
    body: initiateBodySchema,
  }),
  asyncHandler(paymentController.initiatePayment)
);

// ---------------------------------------------------------
// Customer: verify payment
// POST /api/payment/session/:sessionToken/verify
// ---------------------------------------------------------

router.post(
  '/session/:sessionToken/verify',
  validate({
    params: sessionTokenParam,
    body: verifyBodySchema,
  }),
  asyncHandler(paymentController.verifyPayment)
);

// ---------------------------------------------------------
// Customer: cancel payment
// POST /api/payment/session/:sessionToken/cancel/:paymentId
// ---------------------------------------------------------

const cancelParams = sessionTokenParam.merge(paymentIdParam);

router.post(
  '/session/:sessionToken/cancel/:paymentId',
  validate({
    params: cancelParams,
    body: cancelBodySchema,
  }),
  asyncHandler(paymentController.cancelPayment)
);

// ---------------------------------------------------------
// Customer: mark payment failed
// POST /api/payment/session/:sessionToken/fail/:paymentId
// ---------------------------------------------------------

const failParams = sessionTokenParam.merge(paymentIdParam);

router.post(
  '/session/:sessionToken/fail/:paymentId',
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

// ---------------------------------------------------------
// Customer: get payment status by session token
// GET /api/payment/session/:sessionToken/status
// ---------------------------------------------------------

router.get(
  '/session/:sessionToken/status',
  validate({
    params: sessionTokenParam,
  }),
  asyncHandler(paymentController.getPaymentStatusBySession)
);

module.exports = router;
