// Owner expense management request schemas (Zod).
// All mutations are OWNER-only. restaurantId never accepted from client.

const { z } = require('zod');

const UUID = () => z.string().uuid('Invalid ID format');

// ---- expense bodies -------------------------------------------------------

const EXPENSE_CATEGORIES = [
  'INGREDIENTS',
  'ELECTRICITY',
  'GAS',
  'STAFF_SALARY',
  'RENT',
  'PACKAGING',
  'MAINTENANCE',
  'OTHER',
];

const expenseCreateSchema = z
  .object({
    description: z.string().min(1, 'Description is required').max(300, 'Description too long'),
    category: z.enum(EXPENSE_CATEGORIES, { errorMap: () => ({ message: 'Invalid expense category' }) }),
    amount: z.number().positive('Amount must be positive').max(10_000_000, 'Amount too high'),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD'),
  })
  .strict();

const expenseUpdateSchema = z
  .object({
    description: z.string().min(1).max(300).optional(),
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    amount: z.number().positive().max(10_000_000).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

const expenseIdParam = z.object({ id: UUID() });

// ---- query ---------------------------------------------------------------

const expensesQuerySchema = z
  .object({
    category: z.enum(EXPENSE_CATEGORIES).optional(),
    fromDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    toDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

module.exports = {
  expenseCreateSchema,
  expenseUpdateSchema,
  expenseIdParam,
  expensesQuerySchema,
  EXPENSE_CATEGORIES,
};
