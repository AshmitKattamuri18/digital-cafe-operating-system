const { z } = require('zod');



const listTablesQuerySchema = z.object({
  status: z.string().optional(),
}).strict();

const tableIdParamSchema = z.object({
  id: z.string().uuid('Invalid table ID format'),
}).strict();


module.exports = {
  listTablesQuerySchema,
  tableIdParamSchema,
};
