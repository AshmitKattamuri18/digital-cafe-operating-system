// Analytics request schemas (Zod). Strict validation. restaurantId
// is never accepted from the client — it's always derived from req.user.

const { z } = require('zod');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const dateString = z
  .string()
  .regex(DATE_REGEX, 'Date must be YYYY-MM-DD')
  .refine((s) => {
    const d = new Date(s);
    return !Number.isNaN(d.getTime());
  }, 'Invalid date');

const analyticsQuerySchema = z
  .object({
    fromDate: dateString.optional(),
    toDate: dateString.optional(),
  })
  .strict()
  .refine(
    (d) => {
      if (d.fromDate && d.toDate) {
        return new Date(d.fromDate) <= new Date(d.toDate);
      }
      return true;
    },
    { message: 'fromDate must be on or before toDate', path: ['fromDate'] }
  );

module.exports = { analyticsQuerySchema, DATE_REGEX };
