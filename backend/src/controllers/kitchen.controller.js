// Kitchen HTTP layer — thin, delegates to kitchen.service.js.

const kitchenService = require('../services/kitchen.service');
const { successResponse } = require('../utils/ApiResponse');

async function listOrders(req, res) {
  const orders = await kitchenService.listOrders({
    restaurantId: req.user.restaurantId,
    statusCsv: req.query.status,
    queue: req.query.queue,
  });
  return successResponse(res, { message: 'Kitchen orders', orders, count: orders.length });
}

async function getOrder(req, res) {
  const order = await kitchenService.getOrder({
    restaurantId: req.user.restaurantId,
    orderId: req.params.id,
  });
  return successResponse(res, { message: 'Order details', order });
}

async function changeStatus(req, res) {
  // req.body carries ONLY { status } (Zod-strict) — totals, prices and
  // ownership always come from the database inside the service.
  const order = await kitchenService.changeOrderStatus({
    restaurantId: req.user.restaurantId,
    orderId: req.params.id,
    newStatus: req.body.status,
    user: req.user,
  });
  return successResponse(res, { message: `Order ${order.status}`, order });
}

async function listRequests(req, res) {
  const requests = await kitchenService.listRequests({
    restaurantId: req.user.restaurantId,
    statusCsv: req.query.status,
  });
  return successResponse(res, { message: 'Waiter requests', requests, count: requests.length });
}

async function updateRequest(req, res) {
  const request = await kitchenService.updateRequest({
    restaurantId: req.user.restaurantId,
    requestId: req.params.id,
    action: req.body.action,
  });
  return successResponse(res, { message: `Request ${request.status}`, request });
}

module.exports = { listOrders, getOrder, changeStatus, listRequests, updateRequest };
