const crypto = require('crypto');

const paymentService = require('../services/payment.service');

async function handlePaymentWebhook(req, res) {
  const rawBody = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(req.body || '', 'utf8');

  const timestamp = req.headers['x-webhook-timestamp'];
  const signature = req.headers['x-webhook-signature'];

  if (!timestamp || !signature) {
    return res.status(400).json({
      success: false,
      message: 'Missing Cashfree webhook signature headers',
    });
  }

  if (!process.env.CASHFREE_CLIENT_SECRET) {
    return res.status(503).json({
      success: false,
      message: 'Cashfree webhook secret is not configured',
    });
  }

  // Cashfree signature:
  // Base64(HMAC-SHA256(clientSecret, timestamp + rawRequestBody))
  const signedPayload = Buffer.concat([
    Buffer.from(String(timestamp), 'utf8'),
    rawBody,
  ]);

  const expectedSignature = crypto
    .createHmac('sha256', process.env.CASHFREE_CLIENT_SECRET)
    .update(signedPayload)
    .digest('base64');

  const received = Buffer.from(String(signature), 'utf8');
  const expected = Buffer.from(expectedSignature, 'utf8');

  if (
    received.length !== expected.length ||
    !crypto.timingSafeEqual(received, expected)
  ) {
    console.error('[Cashfree webhook] Invalid signature', {
      timestamp,
      bodyLength: rawBody.length,
      receivedSignatureLength: received.length,
      expectedSignatureLength: expected.length,
    });

    return res.status(401).json({
      success: false,
      message: 'Invalid Cashfree webhook signature',
    });
  }

  let payload;

  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch (error) {
    console.error('[Cashfree webhook] Invalid JSON payload', {
      error: error.message,
      bodyLength: rawBody.length,
    });

    return res.status(400).json({
      success: false,
      message: 'Invalid webhook payload',
    });
  }

  const order = payload?.data?.order;
  const payment = payload?.data?.payment;

  if (!order || !payment) {
    return res.status(200).json({
      success: true,
      message: 'Webhook received',
    });
  }

  const result =
    await paymentService.processCashfreeWebhookPayment({
      orderId: order.order_id,
      cfPaymentId: payment.cf_payment_id,
      paymentStatus: payment.payment_status,
      isCaptured: payment.is_captured,
      paymentAmount: payment.payment_amount,
      bankReference: payment.bank_reference,
    });

  console.log('[Cashfree webhook]', {
    type: payload.type,
    orderId: order.order_id,
    paymentStatus: payment.payment_status,
    cfPaymentId: payment.cf_payment_id,
    verified: result.verified,
    updated: result.updated,
  });


  return res.status(200).json({
    success: true,
    message: result.verified
      ? 'Payment webhook processed'
      : 'Payment webhook received',
  });
}

module.exports = {
  handlePaymentWebhook,
};
