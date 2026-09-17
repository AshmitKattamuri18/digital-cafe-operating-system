// QR Management request schemas (Zod).
// All mutations are OWNER-only. restaurantId never accepted from client.

const { z } = require('zod');

const UUID = () => z.string().uuid('Invalid ID format');

// The regeneration endpoint takes no body — the server derives the table
// from the authenticated owner + URL param. Using an explicit empty schema
// keeps the validator middleware consistent with other modules.
const regenerateBodySchema = z
  .object({})
  .strict();

const tableIdParam = z.object({ id: UUID() });

module.exports = { regenerateBodySchema, tableIdParam };
