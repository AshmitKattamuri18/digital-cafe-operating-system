// Billing routes — mounted at /api/billing by routes/index.js.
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
  finalizeBodySchema,
} = require('../validators/billing.validator');
const billingController = require('../controllers/billing.controller');

const router = Router();

// Customer: running bill & finalization (public, sessionToken-based)
router.get(
  '/session/:sessionToken',
  validate({ params: sessionTokenParam }),
  asyncHandler(billingController.getRunningBill)
);

router.post(
  '/session/:sessionToken/finalize',
  validate({ params: sessionTokenParam, body: finalizeBodySchema }),
  asyncHandler(billingController.finalizeBill)
);

// Staff: view bill by id (authenticated, any staff role)
router.get(
  '/:id',
  requireAuth,
  requireRole('OWNER', 'KITCHEN'),
  validate({ params: { id: z.string().uuid('Invalid bill id') } }),
  asyncHandler(billingController.getBill)
);

module.exports = router;
