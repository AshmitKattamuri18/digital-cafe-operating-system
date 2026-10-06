// Customer HTTP layer — public endpoints (no staff JWT).
// The sessionToken in the body/query is the customer credential; every
// ownership check happens inside customer.service.js.

const customerService = require('../services/customer.service');
const { successResponse } = require('../utils/apiResponse');

async function listAvailableTables(req, res) {
  const tables = await customerService.listAvailableTables();
  return successResponse(res, {
    message: 'Available tables',
    tables,
    count: tables.length,
  });
}

async function startSession(req, res) {
  const { created, session } = await customerService.startSession(req.body);
  return successResponse(res, { message: created ? 'Session started' : 'Session resumed', session }, created ? 201 : 200);
}

async function getSession(req, res) {
  const session = await customerService.getSessionContext(req.params.sessionToken);
  return successResponse(res, { message: 'Session context', session });
}

async function getMenu(req, res) {
  const categories = await customerService.getMenu({ categoryId: req.query.categoryId });
  const itemCount = categories.reduce((n, c) => n + c.items.length, 0);
  return successResponse(res, { message: 'Menu', categories, count: itemCount });
}

async function createOrder(req, res) {
  const order = await customerService.createOrder({ sessionToken: req.body.sessionToken, items: req.body.items });
  return successResponse(res, { message: 'Order placed', order }, 201);
}

async function listOrders(req, res) {
  const { orders, billing } = await customerService.listSessionOrders(
    req.query.sessionToken
  );

  return successResponse(res, {
    message: 'Session orders',
    orders,
    billing,
    count: orders.length,
  });
}

async function getOrder(req, res) {
  const order = await customerService.getSessionOrder(req.query.sessionToken, req.params.id);
  return successResponse(res, { message: 'Order details', order });
}

async function createWaiterRequest(req, res) {
  const { sessionToken, type, message } = req.body;
  const request = await customerService.createWaiterRequest({ sessionToken, type, message });
  return successResponse(res, { message: 'Waiter request created', request }, 201);
}

async function listWaiterRequests(req, res) {
  const requests = await customerService.listSessionWaiterRequests(req.query.sessionToken);
  return successResponse(res, { message: 'Session waiter requests', requests, count: requests.length });
}

module.exports = { listAvailableTables, startSession, getSession, getMenu, createOrder, listOrders, getOrder, createWaiterRequest, listWaiterRequests };
