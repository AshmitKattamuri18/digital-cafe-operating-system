const { z } = require('zod');

// Billing endpoints identify the dining session by its sessionToken (UUID).
// Prices, totals, GST, restaurant/table IDs, and bill data are
// always derived server-side.

const sessionTokenParam = z.object({
  sessionToken: z.string().uuid('Invalid session token'),
});

// Finalize body is intentionally empty/strict.
// The server calculates all billing values.
const finalizeBodySchema = z.object({}).strict();

// Staff: view bill by ID
const billIdParam = z.object({
  id: z.string().uuid('Invalid bill id'),
});

module.exports = {
  sessionTokenParam,
  finalizeBodySchema,
  billIdParam,
};
