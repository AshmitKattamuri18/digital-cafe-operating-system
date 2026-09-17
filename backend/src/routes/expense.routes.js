// Owner expense management routes — mounted at /api/expenses by routes/index.js.
// All routes require OWNER role via JWT. Single-café: restaurantId
// always comes from req.user, never from the request.

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
const validate = require('../middleware/validate');
const {
  expenseCreateSchema,
  expenseUpdateSchema,
  expenseIdParam,
  expensesQuerySchema,
} = require('../validators/expense.validator');
const expenseController = require('../controllers/expense.controller');

const router = Router();

// All expense routes: authenticate + require OWNER role
router.use(requireAuth, requireRole('OWNER'));

// Expense CRUD
router.get(
  '/',
  validate({ query: expensesQuerySchema }),
  asyncHandler(expenseController.listExpenses)
);

router.get(
  '/:id',
  validate({ params: expenseIdParam }),
  asyncHandler(expenseController.getExpense)
);

router.post(
  '/',
  validate({ body: expenseCreateSchema }),
  asyncHandler(expenseController.createExpense)
);

router.patch(
  '/:id',
  validate({ params: expenseIdParam, body: expenseUpdateSchema }),
  asyncHandler(expenseController.updateExpense)
);

router.delete(
  '/:id',
  validate({ params: expenseIdParam }),
  asyncHandler(expenseController.deleteExpense)
);

module.exports = router;
