// Analytics HTTP layer — thin, delegates to analytics.service.js.
// All endpoints are OWNER-only; restaurantId is always from req.user.

const analyticsService = require('../services/analytics.service');
const { successResponse } = require('../utils/ApiResponse');

async function getOverview(req, res) {
  const data = await analyticsService.getOverview({
    restaurantId: req.user.restaurantId,
    fromDate: req.query.fromDate,
    toDate: req.query.toDate,
  });
  return successResponse(res, { overview: data });
}

async function getSales(req, res) {
  const data = await analyticsService.getSales({
    restaurantId: req.user.restaurantId,
    fromDate: req.query.fromDate,
    toDate: req.query.toDate,
  });
  return successResponse(res, { sales: data });
}

async function getOrders(req, res) {
  const data = await analyticsService.getOrders({
    restaurantId: req.user.restaurantId,
    fromDate: req.query.fromDate,
    toDate: req.query.toDate,
  });
  return successResponse(res, { orders: data });
}

async function getMenuPerformance(req, res) {
  const data = await analyticsService.getMenuPerformance({
    restaurantId: req.user.restaurantId,
    fromDate: req.query.fromDate,
    toDate: req.query.toDate,
  });
  return successResponse(res, { menuPerformance: data });
}

async function getExpenses(req, res) {
  const data = await analyticsService.getExpenses({
    restaurantId: req.user.restaurantId,
    fromDate: req.query.fromDate,
    toDate: req.query.toDate,
  });
  return successResponse(res, { expenses: data });
}

async function getReports(req, res) {
  const data = await analyticsService.getReports({
    restaurantId: req.user.restaurantId,
    fromDate: req.query.fromDate,
    toDate: req.query.toDate,
  });
  return successResponse(res, { report: data });
}

module.exports = {
  getOverview,
  getSales,
  getOrders,
  getMenuPerformance,
  getExpenses,
  getReports,
};
