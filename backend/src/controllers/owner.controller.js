// Owner dashboard HTTP layer — thin, delegates to owner.service.js.

const ownerService = require('../services/owner.service');
const { successResponse } = require('../utils/ApiResponse');

// GET /api/owner/dashboard
async function getDashboard(req, res) {
  const data = await ownerService.getDashboard({ restaurantId: req.user.restaurantId });
  return successResponse(res, { dashboard: data });
}

// GET /api/owner/tables
async function listTables(req, res) {
  const tables = await ownerService.listTables({ restaurantId: req.user.restaurantId });
  return successResponse(res, { tables });
}

// GET /api/owner/sessions
async function listSessions(req, res) {
  const sessions = await ownerService.listSessions({
    restaurantId: req.user.restaurantId,
    statusCsv: req.query.status,
  });
  return successResponse(res, { sessions });
}

// GET /api/owner/orders
async function listOrders(req, res) {
  const orders = await ownerService.listOrders({
    restaurantId: req.user.restaurantId,
    statusCsv: req.query.status,
    tableNumber: req.query.tableNumber,
    sessionId: req.query.sessionId,
  });
  return successResponse(res, { orders });
}

// GET /api/owner/bills
async function listBills(req, res) {
  const bills = await ownerService.listBills({
    restaurantId: req.user.restaurantId,
    statusCsv: req.query.status,
    sessionId: req.query.sessionId,
  });
  return successResponse(res, { bills });
}

module.exports = {
  getDashboard,
  listTables,
  listSessions,
  listOrders,
  listBills,
};
