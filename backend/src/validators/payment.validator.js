const { z } = require('zod');

const sessionIdParam = z.object({
  sessionId: z.string().uuid('Invalid session id'),
});

const paymentIdParam = z.object({
  paymentId: z.string().uuid('Invalid payment id'),
});

const paymentRouteIdParam = z.object({
  id: z.string().uuid('Invalid payment id'),
});

const billIdParam = z.object({
  billId: z.string().uuid('Invalid bill id'),
});

const paymentIdBody = z.object({
  paymentId: z.string().uuid('Invalid payment id'),
});

const initiateBodySchema = z
  .object({
    method: z
      .enum(['UPI', 'CARD', 'CASH'])
      .optional()
      .default('UPI'),
  })
  .strict();

const verifyBodySchema = z
  .object({
    paymentId: z.string().uuid('Invalid payment id'),
    transactionId: z
      .string()
      .min(1, 'transactionId cannot be empty')
      .max(100, 'transactionId is too long')
      .optional(),
  })
  .strict();

const cancelBodySchema = z.object({}).strict();

const failBodySchema = z.object({}).strict();

module.exports = {
  sessionIdParam,
  paymentIdParam,
  paymentRouteIdParam,
  billIdParam,
  paymentIdBody,
  initiateBodySchema,
  verifyBodySchema,
  cancelBodySchema,
  failBodySchema,
};