// Billing request schemas (Zod). Client may only supply the sessionToken
// path parameter — prices, totals, GST, restaurant/table ids are
// derived server-side and never accepted from the client.

const { z } = require('zod');

const sessionTokenParam = z.object({ sessionToken: z.string().min(1, 'Invalid session token') });

// Finalize body is intentionally empty/strict — no totals, prices, or
// status fields accepted. The server computes everything.
const finalizeBodySchema = z.object({}).strict();

module.exports = {
  sessionTokenParam,
  finalizeBodySchema,
};
