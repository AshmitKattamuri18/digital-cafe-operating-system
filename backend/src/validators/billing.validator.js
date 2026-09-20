const { z } = require('zod');

// Billing endpoints identify the dining session by its UUID.
// Prices, totals, GST, restaurant/table IDs, and bill data are
// always derived server-side.

const sessionIdParam = z.object({
  sessionId: z.string().uuid('Invalid session id'),
});

// Finalize body is intentionally empty/strict.
// The server calculates all billing values.
const finalizeBodySchema = z.object({}).strict();

module.exports = {
  sessionIdParam,
  finalizeBodySchema,
};
