// Kitchen request schemas (Zod). Bodies carry ONLY the fields the client may
// set — prices, totals, ownership and history are never accepted from clients.

const { z } = require('zod');

const uuidParam = z.object({ id: z.string().uuid('Invalid id format') });

const ORDER_STATUSES = [
  'ORDER_PLACED',
  'KITCHEN_RECEIVED',
  'PREPARING',
  'READY',
  'SERVED',
  'PAID',
];

const QUEUES = ['all', 'new', 'preparing', 'ready', 'served', 'delayed'];

const ordersQuerySchema = z
  .object({
    // comma-separated real enums, e.g. ?status=ORDER_PLACED,PREPARING
    status: z.string().optional(),
    // UI queue shortcut, e.g. ?queue=new
    queue: z.enum(QUEUES).optional(),
  })
  .strict();

const statusUpdateSchema = z
  .object({
    status: z.enum(ORDER_STATUSES),
  })
  .strict();

const requestsQuerySchema = z
  .object({
    status: z.string().optional(), // comma-separated real enums
  })
  .strict();

const requestActionSchema = z
  .object({
    action: z.enum(['acknowledge', 'resolve']),
  })
  .strict();

module.exports = {
  uuidParam,
  ORDER_STATUSES,
  QUEUES,
  ordersQuerySchema,
  statusUpdateSchema,
  requestsQuerySchema,
  requestActionSchema,
};
