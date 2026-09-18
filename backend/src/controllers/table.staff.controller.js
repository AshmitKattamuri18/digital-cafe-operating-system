const { successResponse } = require('../utils/ApiResponse');
const validate = require('../middleware/validate');
const { listTablesQuerySchema, tableIdParamSchema, updateTableStatusSchema } = require('../validators/table.validator');
const staffService = require('../services/table.staff.service');

// ---------------------------------------------------------------------------
// GET /api/tables — list all tables for the authenticated staff user's restaurant
// ---------------------------------------------------------------------------

async function listTables(req, res) {
  const { status } = req.validated.query;
  const tables = await staffService.listTables(req.user.restaurantId, { status });
  return successResponse(res, { tables });
}

// ---------------------------------------------------------------------------
// GET /api/tables/:id — single table with session context
// ---------------------------------------------------------------------------

async function getTable(req, res) {
  const table = await staffService.getTableById(req.validated.params.id, req.user.restaurantId);
  return successResponse(res, { table });
}

// ---------------------------------------------------------------------------
// PATCH /api/tables/:id/status — manual staff status update with strict invariants
// ---------------------------------------------------------------------------

async function updateTableStatus(req, res) {
  const { id } = req.validated.params;
  const { status } = req.validated.body;
  const result = await staffService.updateTableStatus(id, req.user.restaurantId, status);
  return successResponse(res, { table: result, message: 'Table status updated.' });
}

module.exports = {
  listTables,
  getTable,
  updateTableStatus,
};
