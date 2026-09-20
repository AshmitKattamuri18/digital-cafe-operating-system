const { Router } = require('express');

const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { z } = require('zod');

const receiptController = require('../controllers/receipt.controller');

const router = Router();

const paymentIdParam = z.object({
  paymentId: z.string().uuid('Invalid payment id'),
});

router.get(
  '/payment/:paymentId',
  validate({
    params: paymentIdParam,
  }),
  asyncHandler(receiptController.getPaidReceipt)
);

module.exports = router;
