// Owner QR Management routes — mounted at /api/qr by routes/index.js.
// All routes require OWNER role via JWT. Single-café: restaurantId
// always comes from req.user, never from the request.

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const {
  regenerateBodySchema,
  tableIdParam,
} = require('../validators/qr.validator');
const qrController = require('../controllers/qr.controller');

const router = Router();

// All QR routes: authenticate + require OWNER role
router.use(requireAuth, requireRole('OWNER'));

// List all 20 tables' QR info
router.get('/', asyncHandler(qrController.listTableQrs));

// Single table's QR info
router.get(
  '/:id',
  validate({ params: tableIdParam }),
  asyncHandler(qrController.getTableQr)
);

// Regenerate a table's QR token
router.post(
  '/:id/regenerate',
  validate({ params: tableIdParam, body: regenerateBodySchema }),
  asyncHandler(qrController.regenerateTableQr)
);

module.exports = router;
