const express = require('express');
const router = express.Router();
const tableController = require('../controllers/table.controller');
const staffController = require('../controllers/table.staff.controller');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/auth').requireRole;
const validate = require('../middleware/validate');
const { updateTableStatusSchema, tableIdParamSchema } = require('../validators/table.validator');

// Staff: list all tables (OWNER + KITCHEN)
router.get('/', requireAuth, requireRole('OWNER', 'KITCHEN'), staffController.listTables);

// Staff: single table lookup by UUID ID (OWNER + KITCHEN)
// Regex constraint ensures only UUID-format IDs match this route.
// Non-UUID strings (e.g., QR tokens) fall through to the public route below.
router.get(
  '/:id([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})',
  requireAuth,
  requireRole('OWNER', 'KITCHEN'),
  validate({ params: tableIdParamSchema }),
  staffController.getTable
);

// Staff: manual status update (OWNER + KITCHEN)
router.patch(
  '/:id/status',
  requireAuth,
  requireRole('OWNER', 'KITCHEN'),
  validate({ params: tableIdParamSchema, body: updateTableStatusSchema }),
  staffController.updateTableStatus
);

// Public: resolve table by QR token (customer flow — no auth)
router.get('/:qrToken', tableController.resolveTable);

// Public: table status by QR token (customer flow — no auth)
router.get('/:qrToken/status', tableController.getTableStatus);

module.exports = router;
