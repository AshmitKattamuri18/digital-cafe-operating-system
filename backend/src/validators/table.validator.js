const { z } = require('zod');

const TABLE_STATUSES = ['AVAILABLE', 'OCCUPIED', 'ORDERING', 'PREPARING', 'READY', 'PAYMENT_PENDING', 'PAID'];

const listTablesQuerySchema = z.object({
  status: z.string().optional(),
}).strict();

const tableIdParamSchema = z.object({
  id: z.string().uuid('Invalid table ID format'),
}).strict();

const updateTableStatusSchema = z.object({
  status: z.enum(TABLE_STATUSES),
}).strict();

module.exports = {
  listTablesQuerySchema,
  tableIdParamSchema,
  updateTableStatusSchema,
  TABLE_STATUSES,
};
