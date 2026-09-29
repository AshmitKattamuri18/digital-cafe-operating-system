const Payment = require('../models/Payment');
const Bill = require('../models/Bill');
const DiningSession = require('../models/DiningSession');
const { getClient } = require('../config/database');
const { upiVpa, upiPayeeName } = require('../config/env');
const { generateUpiQrCode } = require('../utils/upi');
const AppError = require('../utils/AppError');
const sessionService = require('./session.service');

const PAYMENT_STATUS = {
  NO_PAYMENT: 'NO_PAYMENT',
  PENDING_PAYMENT: 'PENDING_PAYMENT',
  PAID: 'PAID',
  CANCELLED: 'CANCELLED',
  FAILED: 'FAILED',
};

function toSafeStatus(status) {
  switch (status) {
    case 'INITIATED':
    case 'PENDING':
      return PAYMENT_STATUS.PENDING_PAYMENT;
    case 'SUCCESSFUL':
      return PAYMENT_STATUS.PAID;
    case 'CANCELLED':
      return PAYMENT_STATUS.CANCELLED;
    case 'FAILED':
      return PAYMENT_STATUS.FAILED;
    default:
      return status;
  }
}

function paymentError(message, statusCode, code) {
  const error = new AppError(message, statusCode);
  error.code = code;
  return error;
}

async function getBillForSession(sessionToken) {
  const session = await DiningSession.findBySessionToken(sessionToken);

  if (!session) {
    throw paymentError(
      'Dining session not found',
      404,
      'SESSION_NOT_FOUND'
    );
  }

  const bill = await Bill.hasFinalizedBill(session.id);

  if (!bill) {
    throw paymentError(
      'Finalized bill not found for this session',
      404,
      'BILL_NOT_FOUND'
    );
  }

  return {
    session,
    bill: {
      ...bill,
      sessionId: bill.diningSessionId,
    },
  };
}

async function getBillForSessionById(sessionId) {
  const session = await DiningSession.findById(sessionId);

  if (!session) {
    throw paymentError(
      'Dining session not found',
      404,
      'SESSION_NOT_FOUND'
    );
  }

  const bill = await Bill.hasFinalizedBill(sessionId);

  if (!bill) {
    throw paymentError(
      'Finalized bill not found for this session',
      404,
      'BILL_NOT_FOUND'
    );
  }

  return {
    session,
    bill: {
      ...bill,
      sessionId: bill.diningSessionId,
    },
  };
}

async function initiatePayment({
  sessionToken,
  method = 'UPI',
}) {
  const { session, bill } = await getBillForSession(sessionToken);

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
  sessionToken,
  paymentId,
  transactionId = null,
}) {
  const { bill } = await getBillForSession(sessionToken);

  const payment = await Payment.findById(paymentId);

  if (!payment) {
    throw paymentError(
      'Payment not found',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  if (payment.billId !== bill.id) {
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
      `UPDATE "Payment"
       SET
         "status" = 'SUCCESSFUL',
         "transactionId" = COALESCE($2, "transactionId"),
         "completedAt" = NOW()
       WHERE "id" = $1
         AND "billId" = $3
         AND "status" IN ('PENDING', 'INITIATED')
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

    // Update the bill to PAID within the same transaction.
    await client.query(
      `UPDATE "Bill"
       SET "status" = 'PAID', "paidAt" = NOW()
       WHERE "id" = $1`,
      [bill.id]
    );

    const tableId = await getTableIdFromSession(
      client,
      bill.sessionId
    );

    if (tableId) {
      await client.query(
        `UPDATE "Table"
         SET "status" = 'AVAILABLE'
         WHERE "id" = $1`,
        [tableId]
      );
    }

    // Close the dining session in the same transaction.
    // closeSession() now accepts an optional client param; when passed,
    // it skips its own BEGIN/COMMIT/ROLLBACK/release and participates
    // in the caller's transaction. This ensures payment + table release
    // + session close are all atomic.
    await sessionService.closeSession(bill.sessionId, client);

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
    `SELECT "tableId"
     FROM "DiningSession"
     WHERE "id" = $1`,
    [sessionId]
  );

  return result.rows[0]?.tableId || null;
}

async function cancelPayment({
  sessionToken,
  paymentId,
}) {
  const { bill } = await getBillForSession(sessionToken);

  const payment = await Payment.findById(paymentId);

  if (!payment) {
    throw paymentError(
      'Payment not found',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  if (payment.billId !== bill.id) {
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
  sessionToken,
  paymentId,
}) {
  const { bill } = await getBillForSession(sessionToken);

  const payment = await Payment.findById(paymentId);

  if (!payment) {
    throw paymentError(
      'Payment not found',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  if (payment.billId !== bill.id) {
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

  const bill = await Bill.findById(payment.billId);

  if (!bill) {
    throw paymentError(
      'Bill not found',
      404,
      'BILL_NOT_FOUND'
    );
  }

  const session = await DiningSession.findById(bill.diningSessionId);

  if (
    !session ||
    session.restaurantId !== restaurantId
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

async function getPaymentStatusBySession(sessionToken) {
  const session = await DiningSession.findBySessionToken(sessionToken);

  if (!session) {
    throw paymentError('Dining session not found', 404, 'SESSION_NOT_FOUND');
  }

  const bill = await Bill.hasFinalizedBill(session.id);

  if (!bill) {
    return {
      paymentStatus: PAYMENT_STATUS.NO_PAYMENT,
      paymentId: null,
      transactionId: null,
    };
  }

  const payments = await Payment.findByBillId(bill.id);
  const payment = payments[0];

  if (!payment) {
    return {
      paymentStatus: PAYMENT_STATUS.NO_PAYMENT,
      paymentId: null,
      transactionId: null,
    };
  }

  return {
    paymentStatus: toSafeStatus(payment.status),
    paymentId: payment.id,
    transactionId: payment.transactionId,
  };
}

module.exports = {
  initiatePayment,
  verifyPayment,
  cancelPayment,
  failPayment,
  getPaymentByIdForRestaurant,
  getPaymentsByBillForRestaurant,
  getPaymentStatusBySession,
};
