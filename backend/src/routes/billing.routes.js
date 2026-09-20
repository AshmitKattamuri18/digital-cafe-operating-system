// Billing routes — mounted at /api/billing by routes/index.js.
//
// Customer billing endpoints use the dining session UUID.
// Staff endpoints reuse JWT authentication + role authorization.

const { Router } = require('express');

const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');

const { z } = require('zod');

const {
  sessionIdParam,
  finalizeBodySchema,
} = require('../validators/billing.validator');

const billingController = require('../controllers/billing.controller');

const router = Router();

// Customer: running bill
router.get(
  '/session/:sessionId',
  validate({ params: sessionIdParam }),
  asyncHandler(billingController.getRunningBill)
);

// Customer: finalize bill
router.post(
  '/session/:sessionId/finalize',
  validate({
    params: sessionIdParam,
    body: finalizeBodySchema,
  }),
  asyncHandler(billingController.finalizeBill)
);

// Staff: view bill by ID
router.get(
  '/:id',
  requireAuth,
  requireRole('OWNER', 'KITCHEN'),
  validate({
    params: {
      id: z.string().uuid('Invalid bill id'),
    },
  }),
  asyncHandler(billingController.getBill)
);

module.exports = router;
