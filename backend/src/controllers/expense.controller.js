// Owner expense management HTTP layer — thin, delegates to expense.service.js.

const expenseService = require('../services/expense.service');
const { successResponse } = require('../utils/apiResponse');
const { emitToOwner } = require('../sockets/emitters');
const { SOCKET_EVENTS } = require('../sockets/events');

// ---- expenses ------------------------------------------------------------

async function createExpense(req, res) {
  const expense = await expenseService.createExpense({
    restaurantId: req.user.restaurantId,
    ...req.body,
  });
  emitToOwner(SOCKET_EVENTS.EXPENSE_CREATED, { expense });
  emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});
  return successResponse(res, { expense }, 201);
}

async function listExpenses(req, res) {
  const expenses = await expenseService.listExpenses({
    restaurantId: req.user.restaurantId,
    category: req.query.category,
    fromDate: req.query.fromDate,
    toDate: req.query.toDate,
  });
  return successResponse(res, { expenses });
}

async function getExpense(req, res) {
  const expense = await expenseService.getExpense({
    restaurantId: req.user.restaurantId,
    expenseId: req.params.id,
  });
  return successResponse(res, { expense });
}

async function updateExpense(req, res) {
  const expense = await expenseService.updateExpense({
    restaurantId: req.user.restaurantId,
    expenseId: req.params.id,
    data: req.body,
  });
  emitToOwner(SOCKET_EVENTS.EXPENSE_UPDATED, { expense });
  emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});
  return successResponse(res, { expense });
}

async function deleteExpense(req, res) {
  await expenseService.deleteExpense({
    restaurantId: req.user.restaurantId,
    expenseId: req.params.id,
  });
  emitToOwner(SOCKET_EVENTS.EXPENSE_DELETED, { expenseId: req.params.id });
  emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});
  return successResponse(res, { message: 'Expense deleted.' });
}

module.exports = {
  createExpense,
  listExpenses,
  getExpense,
  updateExpense,
  deleteExpense,
};
