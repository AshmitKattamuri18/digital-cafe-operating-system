const Payment = require('../models/Payment');
const Bill = require('../models/Bill');
const DiningSession = require('../models/DiningSession');
const { getClient } = require('../config/database');
const { upiVpa, upiPayeeName } = require('../config/env');
const { generateUpiQrCode } = require('../utils/upi');
const AppError = require('../utils/AppError');

function paymentError(message, statusCode, code) {
  const error = new AppError(message, statusCode);
  error.code = code;
  return error;
}

async function getBillForSession(sessionId) {
  const session = await DiningSession.findById(sessionId);

  if (!session) {
    throw paymentError(
      'Dining session not found',
      404,
      'SESSION_NOT_FOUND'
    );
  }

  const bills = await Bill.listBySession(sessionId);

  const bill = bills.find((item) => item.is_final === true);

  if (!bill) {
    throw paymentError(
      'Finalized bill not found for this session',
      404,
      'BILL_NOT_FOUND'
    );
  }

  return {
    session,
    bill,
  };
}

async function initiatePayment({
  sessionId,
  method = 'UPI',
}) {
  const { session, bill } = await getBillForSession(sessionId);

  const existingPayment = await Payment.findLiveByBillId(bill.id);

  if (existingPayment) {
    throw paymentError(
      'A payment is already active for this bill',
      409,
      'PAYMENT_ALREADY_ACTIVE'
    );
  }

  const amount = Number(bill.total);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw paymentError(
      'Invalid bill amount',
      409,
      'INVALID_BILL_AMOUNT'
    );
  }

  let payment;

  try {
    payment = await Payment.create({
      billId: bill.id,
      method,
      status: 'PENDING',
      amount,
    });
  } catch (error) {
    if (error.code === '23505') {
      throw paymentError(
        'A payment is already active for this bill',
        409,
        'PAYMENT_ALREADY_ACTIVE'
      );
    }

    throw error;
  }

  let upi = null;

  if (method === 'UPI') {
    if (!upiVpa) {
      throw paymentError(
        'UPI payment is not configured',
        503,
        'UPI_NOT_CONFIGURED'
      );
    }

    upi = await generateUpiQrCode({
      vpa: upiVpa,
      payeeName: upiPayeeName,
      amount,
      transactionId: payment.id,
    });
  }

  return {
    payment,
    bill,
    session,
    upi,
  };
}

async function verifyPayment({
  sessionId,
  paymentId,
  transactionId = null,
}) {
  const { bill } = await getBillForSession(sessionId);

  const payment = await Payment.findById(paymentId);

  if (!payment) {
    throw paymentError(
      'Payment not found',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  if (payment.bill_id !== bill.id) {
    throw paymentError(
      'Payment does not belong to this session',
      403,
      'PAYMENT_SESSION_MISMATCH'
    );
  }

  if (payment.status === 'SUCCESSFUL') {
    return {
      payment,
      bill,
      alreadySuccessful: true,
    };
  }

  if (
    payment.status !== 'PENDING' &&
    payment.status !== 'INITIATED'
  ) {
    throw paymentError(
      `Payment cannot be verified from status ${payment.status}`,
      409,
      'INVALID_PAYMENT_STATUS'
    );
  }

  const client = await getClient();

  try {
    await client.query('BEGIN');

    const updatedPaymentResult = await client.query(
      `UPDATE payments
       SET
         status = 'SUCCESSFUL',
         transaction_id = COALESCE($2, transaction_id),
         verified_at = NOW()
       WHERE id = $1
         AND bill_id = $3
         AND status IN ('PENDING', 'INITIATED')
       RETURNING *`,
      [paymentId, transactionId, bill.id]
    );

    if (updatedPaymentResult.rowCount === 0) {
      await client.query('ROLLBACK');

      const latestPayment = await Payment.findById(paymentId);

      if (
        latestPayment &&
        latestPayment.status === 'SUCCESSFUL'
      ) {
        return {
          payment: latestPayment,
          bill,
          alreadySuccessful: true,
        };
      }

      throw paymentError(
        'Payment could not be verified',
        409,
        'PAYMENT_VERIFICATION_FAILED'
      );
    }

    const tableId = await getTableIdFromSession(
      client,
      bill.session_id
    );

    if (tableId) {
      await client.query(
        `UPDATE tables
         SET status = 'AVAILABLE'
         WHERE id = $1`,
        [tableId]
      );
    }

    await client.query('COMMIT');

    return {
      payment: updatedPaymentResult.rows[0],
      bill,
      alreadySuccessful: false,
    };
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (_) {
      // Ignore rollback errors.
    }

    throw error;
  } finally {
    client.release();
  }
}

async function getTableIdFromSession(client, sessionId) {
  const result = await client.query(
    `SELECT table_id
     FROM dining_sessions
     WHERE id = $1`,
    [sessionId]
  );

  return result.rows[0]?.table_id || null;
}

async function cancelPayment({
  sessionId,
  paymentId,
}) {
  const { bill } = await getBillForSession(sessionId);

  const payment = await Payment.findById(paymentId);

  if (!payment) {
    throw paymentError(
      'Payment not found',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  if (payment.bill_id !== bill.id) {
    throw paymentError(
      'Payment does not belong to this session',
      403,
      'PAYMENT_SESSION_MISMATCH'
    );
  }

  if (payment.status === 'CANCELLED') {
    return {
      payment,
      alreadyCancelled: true,
    };
  }

  if (payment.status === 'SUCCESSFUL') {
    throw paymentError(
      'Successful payment cannot be cancelled',
      409,
      'PAYMENT_ALREADY_SUCCESSFUL'
    );
  }

  if (
    payment.status !== 'PENDING' &&
    payment.status !== 'INITIATED'
  ) {
    throw paymentError(
      `Payment cannot be cancelled from status ${payment.status}`,
      409,
      'INVALID_PAYMENT_STATUS'
    );
  }

  const updatedPayment = await Payment.updateStatus(
    paymentId,
    'CANCELLED'
  );

  return {
    payment: updatedPayment,
    alreadyCancelled: false,
  };
}

async function failPayment({
  sessionId,
  paymentId,
}) {
  const { bill } = await getBillForSession(sessionId);

  const payment = await Payment.findById(paymentId);

  if (!payment) {
    throw paymentError(
      'Payment not found',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  if (payment.bill_id !== bill.id) {
    throw paymentError(
      'Payment does not belong to this session',
      403,
      'PAYMENT_SESSION_MISMATCH'
    );
  }

  if (payment.status === 'FAILED') {
    return {
      payment,
      alreadyFailed: true,
    };
  }

  if (payment.status === 'SUCCESSFUL') {
    throw paymentError(
      'Successful payment cannot be marked as failed',
      409,
      'PAYMENT_ALREADY_SUCCESSFUL'
    );
  }

  if (
    payment.status !== 'PENDING' &&
    payment.status !== 'INITIATED'
  ) {
    throw paymentError(
      `Payment cannot be failed from status ${payment.status}`,
      409,
      'INVALID_PAYMENT_STATUS'
    );
  }

  const updatedPayment = await Payment.updateStatus(
    paymentId,
    'FAILED'
  );

  return {
    payment: updatedPayment,
    alreadyFailed: false,
  };
}

async function getPaymentByIdForRestaurant({
  restaurantId,
  paymentId,
}) {
  const payment = await Payment.findById(paymentId);

  if (!payment) {
    throw paymentError(
      'Payment not found',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  const bill = await Bill.findById(payment.bill_id);

  if (!bill) {
    throw paymentError(
      'Bill not found',
      404,
      'BILL_NOT_FOUND'
    );
  }

  const session = await DiningSession.findById(bill.session_id);

  if (
    !session ||
    session.restaurant_id !== restaurantId
  ) {
    throw paymentError(
      'Payment not found',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  return {
    payment,
    bill,
    session,
  };
}

async function getPaymentsByBillForRestaurant({
  restaurantId,
  billId,
}) {
  const bill = await Bill.findById(billId);

  if (!bill) {
    throw paymentError(
      'Bill not found',
      404,
      'BILL_NOT_FOUND'
    );
  }

  const session = await DiningSession.findById(bill.session_id);

  if (
    !session ||
    session.restaurant_id !== restaurantId
  ) {
    throw paymentError(
      'Bill not found',
      404,
      'BILL_NOT_FOUND'
    );
  }

  const payments = await Payment.findByBillId(billId);

  return {
    bill,
    session,
    payments,
  };
}

module.exports = {
  initiatePayment,
  verifyPayment,
  cancelPayment,
  failPayment,
  getPaymentByIdForRestaurant,
  getPaymentsByBillForRestaurant,
};
