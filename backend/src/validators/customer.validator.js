// Customer request schemas (Zod). Bodies accept ONLY what the client may
// say — sessionToken, item ids, quantities, notes. Prices, totals, statuses,
// restaurant/table ids are never accepted (strict rejection) and are always
// derived server-side from the validated session + database menu.

const { z } = require('zod');
const { MAX_QTY_PER_ITEM, MAX_ITEMS_PER_ORDER, MAX_NOTE_LENGTH } = require('../config/constants');

// QR/table context: the printed QR encodes the table number; reprinted or
// rotated QRs may carry the unguessable qrToken instead. Exactly one required.
const sessionStartSchema = z
  .object({
    qrToken: z.string().min(1, 'qrToken must not be empty').optional(),
    tableNumber: z.number().int().min(1).max(100).optional(),
  })
  .strict()
  .refine((d) => Number(!!d.qrToken) + Number(d.tableNumber !== undefined) === 1, {
    message: 'Provide exactly one of qrToken or tableNumber',
  });

const sessionTokenParam = z.object({ sessionToken: z.string().min(1, 'Invalid session token') });

const menuQuerySchema = z.object({ categoryId: z.string().uuid('Invalid category id').optional() }).strict();

const orderItemSchema = z
  .object({
    menuItemId: z.string().uuid('Invalid menu item id'),
    quantity: z.number().int().min(1, 'Quantity must be at least 1').max(MAX_QTY_PER_ITEM),
    notes: z.string().max(MAX_NOTE_LENGTH, 'Note too long').optional(),
  })
  .strict();

const orderCreateSchema = z
  .object({
    sessionToken: z.string().min(1, 'sessionToken is required'),
    items: z.array(orderItemSchema).min(1, 'Order must contain at least one item').max(MAX_ITEMS_PER_ORDER),
  })
  .strict();

const sessionOrdersQuerySchema = z.object({ sessionToken: z.string().min(1, 'sessionToken is required') }).strict();

const orderIdParam = z.object({ id: z.string().uuid('Invalid order id') });
const sessionTokenQuery = z.object({ sessionToken: z.string().min(1, 'sessionToken is required') }).strict();

// Waiter request schemas. Strict — clients supply only sessionToken + type
// (+ optional message). restaurantId/tableId/status/timestamps are derived
// server-side from the verified dining session.
const WAITER_REQUEST_TYPES = ['WAITER', 'PAYMENT_ASSISTANCE'];

const waiterRequestCreateSchema = z
  .object({
    sessionToken: z.string().min(1, 'sessionToken is required'),
    type: z.enum(WAITER_REQUEST_TYPES, { errorMap: () => ({ message: 'Invalid waiter request type' }) }),
    message: z.string().max(MAX_NOTE_LENGTH, 'Message too long').optional(),
  })
  .strict();

const waiterRequestListQuerySchema = z.object({ sessionToken: z.string().min(1, 'sessionToken is required') }).strict();

module.exports = {
  sessionStartSchema,
  sessionTokenParam,
  menuQuerySchema,
  orderCreateSchema,
  sessionOrdersQuerySchema,
  orderIdParam,
  sessionTokenQuery,
  waiterRequestCreateSchema,
  waiterRequestListQuerySchema,
  WAITER_REQUEST_TYPES,
};
