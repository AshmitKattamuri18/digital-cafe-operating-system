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
    method: z.enum(['UPI', 'CARD', 'CASH']).optional(),

    customerPhone: z
      .string()
      .regex(/^[6-9]\d{9}$/, 'Invalid Indian mobile number')
      .optional(),

    providerReference: z.string().max(200).optional(),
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
  cancelBodySchema,
  failBodySchema,
};