const { Router } = require('express');

const asyncHandler = require('../utils/asyncHandler');
const cashfreeWebhookController = require('../controllers/cashfree.webhook.controller');

const router = Router();

router.post(
  '/',
  asyncHandler(cashfreeWebhookController.handlePaymentWebhook)
);

module.exports = router;
