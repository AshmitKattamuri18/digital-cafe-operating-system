const paymentService = require('../services/payment.service');
const { successResponse } = require('../utils/ApiResponse');

// Customer: initiate payment
async function initiatePayment(req, res) {
  const result = await paymentService.initiatePayment({
    sessionId: req.params.sessionId,
    method: req.body.method,
  });

  return successResponse(
    res,
    {
      message: 'Payment initiated',
      payment: result.payment,
      bill: result.bill,
      upi: result.upi,
    },
    201
  );
}

// Customer: verify payment
async function verifyPayment(req, res) {
  const result = await paymentService.verifyPayment({
    sessionId: req.params.sessionId,
    paymentId: req.body.paymentId,
    transactionId: req.body.transactionId,
  });

  return successResponse(
    res,
    {
      message: result.alreadySuccessful
        ? 'Payment already verified'
        : 'Payment verified successfully',
      payment: result.payment,
      bill: result.bill,
    },
    200
  );
}

// Customer: cancel payment
async function cancelPayment(req, res) {
  const result = await paymentService.cancelPayment({
    sessionId: req.params.sessionId,
    paymentId: req.params.paymentId,
  });

  return successResponse(
    res,
    {
      message: result.alreadyCancelled
        ? 'Payment already cancelled'
        : 'Payment cancelled successfully',
      payment: result.payment,
    },
    200
  );
}

// Customer: fail payment
async function failPayment(req, res) {
  const result = await paymentService.failPayment({
    sessionId: req.params.sessionId,
    paymentId: req.params.paymentId,
  });

  return successResponse(
    res,
    {
      message: result.alreadyFailed
        ? 'Payment already marked as failed'
        : 'Payment marked as failed',
      payment: result.payment,
    },
    200
  );
}

// Staff: get payments for a bill
async function getPaymentByBill(req, res) {
  const result =
    await paymentService.getPaymentsByBillForRestaurant({
      restaurantId: req.user.restaurantId,
      billId: req.params.billId,
    });

  return successResponse(
    res,
    {
      message: 'Payments for bill',
      bill: result.bill,
      payments: result.payments,
    },
    200
  );
}

// Staff: get payment by ID
async function getPayment(req, res) {
  const result =
    await paymentService.getPaymentByIdForRestaurant({
      restaurantId: req.user.restaurantId,
      paymentId: req.params.id,
    });

  return successResponse(
    res,
    {
      message: 'Payment details',
      payment: result.payment,
      bill: result.bill,
      session: result.session,
    },
    200
  );
}

module.exports = {
  initiatePayment,
  verifyPayment,
  cancelPayment,
  failPayment,
  getPaymentByBill,
  getPayment,
};