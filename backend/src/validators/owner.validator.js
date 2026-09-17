// Owner dashboard request schemas (Zod). All fields are read-only filters —
// no financial data, ownership, or status is accepted from the client.

const { z } = require('zod');

const ORDER_STATUSES = [
  'ORDER_PLACED',
  'KITCHEN_RECEIVED',
  'PREPARING',
  'READY',
  'SERVED',
  'PAID',
];

const BILL_STATUSES = ['UNPAID', 'PAYMENT_PENDING', 'PAID', 'CANCELLED'];

const uuidParam = z.object({ id: z.string().uuid('Invalid id format') });

// GET /owner/orders?status=&tableNumber=
const ordersQuerySchema = z
  .object({
    status: z.string().optional(), // comma-separated statuses, e.g. PREPARING,READY
    tableNumber: z.coerce.number().int().min(1).max(99).optional(),
    sessionId: z.string().uuid('Invalid session id').optional(),
  })
  .strict();

// GET /owner/bills?status=&sessionId=
const billsQuerySchema = z
  .object({
    status: z.string().optional(), // comma-separated statuses
    sessionId: z.string().uuid('Invalid session id').optional(),
  })
  .strict();

// GET /owner/sessions?status=ACTIVE,COMPLETED
const sessionsQuerySchema = z
  .object({
    status: z.string().optional(), // comma-separated DiningSessionStatus values
  })
  .strict();

module.exports = {
  ordersQuerySchema,
  billsQuerySchema,
  sessionsQuerySchema,
  ORDER_STATUSES,
  BILL_STATUSES,
  uuidParam,
};
