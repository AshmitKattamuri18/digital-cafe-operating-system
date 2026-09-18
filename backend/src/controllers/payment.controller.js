// Payment HTTP layer — thin, delegates to payment.service.js.
// Customer endpoints use the sessionToken as the credential.
// Staff endpoints reuse JWT authentication + role authorization.

const paymentService = require('../services/payment.service');
const { successResponse } = require('../utils/ApiResponse');

// --- customer: initiate payment ----------------------------------------------

async function initiatePayment(req, res) {
  const payment = await paymentService.initiatePayment({
    sessionToken: req.params.sessionToken,
    method: req.body.method,
    providerReference: req.body.providerReference,
  });
  return successResponse(res, { message: payment.message, payment }, 201);
}

// --- customer: verify payment ------------------------------------------------

async function verifyPayment(req, res) {
  const result = await paymentService.verifyPayment({
    sessionToken: req.params.sessionToken,
    transactionId: req.body.transactionId,
    verifiedBy: 'customer',
  });
  return successResponse(res, { message: result.message, payment: result }, 200);
}

// --- customer: cancel payment ------------------------------------------------

async function cancelPayment(req, res) {
  const result = await paymentService.cancelPayment({
    sessionToken: req.params.sessionToken,
    paymentId: req.params.paymentId,
  });
  return successResponse(res, { message: result.message, payment: result }, 200);
}

// --- customer: fail payment --------------------------------------------------

async function failPayment(req, res) {
  const result = await paymentService.failPayment({
    sessionToken: req.params.sessionToken,
    paymentId: req.params.paymentId,
    reason: req.body.reason,
  });
  return successResponse(res, { message: result.message, payment: result }, 200);
}

// --- staff: get payment by bill id -------------------------------------------

async function getPaymentByBill(req, res) {
  const payments = await paymentService.getPaymentByBill({
    restaurantId: req.user.restaurantId,
    billId: req.params.billId,
  });
  return successResponse(res, { message: 'Payments for bill', payments });
}

// --- staff: get payment by id ------------------------------------------------

async function getPayment(req, res) {
  const payment = await paymentService.getPaymentById({
    restaurantId: req.user.restaurantId,
    paymentId: req.params.id,
  });
  return successResponse(res, { message: 'Payment details', payment });
}

module.exports = {
  initiatePayment,
  verifyPayment,
  cancelPayment,
  failPayment,
  getPaymentByBill,
  getPayment,
};