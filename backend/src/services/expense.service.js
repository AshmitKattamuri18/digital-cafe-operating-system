// Owner expense management service.
// All values are server-derived. restaurantId always from req.user, never from client.

const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const AppError = require('../utils/AppError');

const EXPENSE_CATEGORIES = [
  'INGREDIENTS', 'ELECTRICITY', 'GAS', 'STAFF_SALARY',
  'RENT', 'PACKAGING', 'MAINTENANCE', 'OTHER',
];

const toNumber = (decimal) => (decimal == null ? null : Number(decimal));

// Serialiser — never exposes internal fields beyond what Expense model provides.
function toExpensePayload(expense) {
  return {
    id: expense.id,
    description: expense.description,
    category: expense.category,
    amount: toNumber(expense.amount),
    date: expense.date,
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
  };
}

// Guard: ensure the expense belongs to this restaurant, or 404.
async function resolveExpense(expenseId, restaurantId) {
  const expense = await prisma.expense.findFirst({
    where: { id: expenseId, restaurantId },
  });
  if (!expense) throw new AppError('Expense not found.', 404);
  return expense;
}

// ---- create ---------------------------------------------------------------

async function createExpense({ restaurantId, description, category, amount, date }) {
  // Service-level guard: validator only runs on HTTP paths.
  if (!EXPENSE_CATEGORIES.includes(category)) {
    throw new AppError('Invalid expense category.', 400);
  }
  if (amount === undefined || amount === null || amount <= 0) {
    throw new AppError('Amount must be a positive number.', 400);
  }
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new AppError('Date must be YYYY-MM-DD.', 400);
  }

  const expense = await prisma.expense.create({
    data: {
      restaurantId,
      description: description.trim(),
      category,
      amount: new Prisma.Decimal(amount.toFixed(2)),
      date: new Date(date),
    },
  });
  return toExpensePayload(expense);
}

// ---- list ----------------------------------------------------------------

async function listExpenses({ restaurantId, category, fromDate, toDate }) {
  const where = { restaurantId };
  if (category) where.category = category;
  if (fromDate || toDate) {
    where.date = {};
    if (fromDate) where.date.gte = new Date(fromDate);
    if (toDate) {
      // inclusive end date
      const [y, m, d] = toDate.split('-').map(Number);
      where.date.lte = new Date(y, m - 1, d, 23, 59, 59, 999);
    }
  }

  const expenses = await prisma.expense.findMany({
    where,
    orderBy: { date: 'desc' },
  });

  return expenses.map(toExpensePayload);
}

// ---- get one -------------------------------------------------------------

async function getExpense({ restaurantId, expenseId }) {
  const expense = await resolveExpense(expenseId, restaurantId);
  return toExpensePayload(expense);
}

// ---- update ---------------------------------------------------------------

async function updateExpense({ restaurantId, expenseId, data }) {
  await resolveExpense(expenseId, restaurantId);

  // Service-level guard: validator only runs on HTTP paths.
  if (data.category !== undefined && !EXPENSE_CATEGORIES.includes(data.category)) {
    throw new AppError('Invalid expense category.', 400);
  }
  if (data.amount !== undefined && (data.amount === undefined || data.amount === null || data.amount <= 0)) {
    throw new AppError('Amount must be a positive number.', 400);
  }
  if (data.date !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) {
    throw new AppError('Date must be YYYY-MM-DD.', 400);
  }

  const updateData = {};
  if (data.description !== undefined) updateData.description = data.description.trim();
  if (data.category !== undefined) updateData.category = data.category;
  if (data.amount !== undefined) updateData.amount = new Prisma.Decimal(data.amount.toFixed(2));
  if (data.date !== undefined) updateData.date = new Date(data.date);

  const expense = await prisma.expense.update({
    where: { id: expenseId },
    data: updateData,
  });
  return toExpensePayload(expense);
}

// ---- delete ---------------------------------------------------------------

async function deleteExpense({ restaurantId, expenseId }) {
  await resolveExpense(expenseId, restaurantId);
  await prisma.expense.delete({ where: { id: expenseId } });
}

module.exports = {
  createExpense,
  listExpenses,
  getExpense,
  updateExpense,
  deleteExpense,
};
