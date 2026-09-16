// Payment request schemas (Zod). Client may only supply payment method and
// optional provider reference. Amounts, totals, bill/session/table IDs are
// never accepted from the client.

const { z } = require('zod');

const sessionTokenParam = z.object({
  sessionToken: z.string().min(1, 'Invalid session token'),
});

const paymentIdParam = z.object({
  paymentId: z.string().uuid('Invalid payment id'),
});

const billIdParam = z.object({
  billId: z.string().uuid('Invalid bill id'),
});

const initiateBodySchema = z
  .object({
    method: z.enum(['UPI', 'CARD', 'CASH']).optional(),
    providerReference: z.string().max(200).optional(),
  })
  .strict();

const verifyBodySchema = z
  .object({
    transactionId: z.string().min(1, 'transactionId is required').max(200).optional(),
  })
  .strict();

const cancelBodySchema = z.object({}).strict();

const failBodySchema = z
  .object({
    reason: z.string().max(500).optional(),
  })
  .strict();

module.exports = {
  sessionTokenParam,
  paymentIdParam,
  billIdParam,
  initiateBodySchema,
  verifyBodySchema,
  cancelBodySchema,
  failBodySchema,
};