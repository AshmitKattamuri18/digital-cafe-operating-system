const { successResponse } = require('../utils/apiResponse');
const validate = require('../middleware/validate');
const { listTablesQuerySchema, tableIdParamSchema } = require('../validators/table.validator');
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



module.exports = {
  listTables,
  getTable,
};
