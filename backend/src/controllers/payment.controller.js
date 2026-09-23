const paymentService = require('../services/payment.service');
const { successResponse } = require('../utils/ApiResponse');
const { emitToOwner, emitToSession } = require('../sockets/emitters');
const { SOCKET_EVENTS } = require('../sockets/events');

// Customer: initiate payment
async function initiatePayment(req, res) {
  const result = await paymentService.initiatePayment({
    sessionToken: req.params.sessionToken,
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
    sessionToken: req.params.sessionToken,
    paymentId: req.body.paymentId,
    transactionId: req.body.transactionId,
  });

  emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});

  // Realtime: notify the customer session that payment has been verified.
  // The frontend CustomerPaymentPage listens on payment:verified and
  // transitions toward the receipt page. emitToSession is called AFTER
  // the service returns, which is after the Phase 13D transaction
  // (payment SUCCESSFUL + table AVAILABLE + session CLOSED) has committed.
  if (!result.alreadySuccessful) {
    emitToSession(
      req.params.sessionToken,
      SOCKET_EVENTS.PAYMENT_VERIFIED,
      { sessionToken: req.params.sessionToken }
    );
  }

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
    sessionToken: req.params.sessionToken,
    paymentId: req.params.paymentId,
  });

  emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});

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
    sessionToken: req.params.sessionToken,
    paymentId: req.params.paymentId,
  });

  emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});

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

// Customer: get payment status by session token
async function getPaymentStatusBySession(req, res) {
  const result = await paymentService.getPaymentStatusBySession(
    req.params.sessionToken
  );

  return successResponse(
    res,
    {
      message: 'Payment status',
      ...result,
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
  getPaymentStatusBySession,
};