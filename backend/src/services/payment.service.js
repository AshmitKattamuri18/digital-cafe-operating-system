const Payment = require('../models/Payment');
const Bill = require('../models/Bill');
const DiningSession = require('../models/DiningSession');
const { getClient } = require('../config/database');
const {
  upiVpa,
  upiPayeeName,
  cashfreeNotifyUrl,
} = require('../config/env');
const { generateUpiQrCode } = require('../utils/upi');
const AppError = require('../utils/AppError');
const cashfreeService = require('./cashfree.service');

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
  customerPhone,
}) {
  const { session, bill } = await getBillForSession(sessionId);

  const existingPayment = await Payment.findLiveByBillId(bill.id);

  if (existingPayment) {
    return {
      payment: existingPayment,
      bill,
      session,
      upi: null,
      alreadyActive: true,
      cashfree: existingPayment.cashfree_payment_session_id
        ? {
          orderId: existingPayment.cashfree_order_id,
          cfOrderId: existingPayment.cashfree_cf_order_id,
          paymentSessionId:
            existingPayment.cashfree_payment_session_id,
        }
        : null,
    };
  }

  const amount = Number(bill.total);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw paymentError(
      'Invalid bill amount',
      409,
      'INVALID_BILL_AMOUNT'
    );
  }

  if (!customerPhone) {
    throw paymentError(
      'Customer phone number is required for Cashfree payment',
      400,
      'CUSTOMER_PHONE_REQUIRED'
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

  const cashfreeOrderId = `cafe_${payment.id}`;

  try {
    const cashfreeOrder = await cashfreeService.createOrder({
      orderId: cashfreeOrderId,
      orderAmount: amount,
      customerId: session.id,
      customerPhone,
      notifyUrl: cashfreeNotifyUrl,
    });

    const updatedPayment = await Payment.attachCashfreeOrder(
      payment.id,
      {
        cashfreeOrderId: cashfreeOrder.order_id,
        cashfreeCfOrderId: cashfreeOrder.cf_order_id,
        cashfreePaymentSessionId:
          cashfreeOrder.payment_session_id,
      }
    );

    return {
      payment: updatedPayment,
      bill,
      session,
      upi: null,
      cashfree: {
        orderId: cashfreeOrder.order_id,
        cfOrderId: cashfreeOrder.cf_order_id,
        paymentSessionId:
          cashfreeOrder.payment_session_id,
      },
    };
  } catch (error) {
    await Payment.updateStatus(
      payment.id,
      'FAILED'
    );

    throw error;
  }
}

async function syncPaymentWithCashfree({ sessionId }) {
  const { bill } = await getBillForSession(sessionId);

  const payments = await Payment.findByBillId(bill.id);

  const payment = payments.find(
    (item) =>
      item.status === 'PENDING' ||
      item.status === 'INITIATED' ||
      item.status === 'SUCCESSFUL'
  );

  if (!payment) {
    throw paymentError(
      'No active payment found for this bill',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  /*
   * Already synchronized.
   */
  if (payment.status === 'SUCCESSFUL') {
    return {
      payment,
      bill,
      alreadySuccessful: true,
    };
  }

  /*
   * A Cashfree order must exist before we can verify it.
   */
  if (!payment.cashfree_order_id) {
    throw paymentError(
      'Cashfree order is not attached to this payment',
      409,
      'CASHFREE_ORDER_NOT_ATTACHED'
    );
  }

  /*
   * Ask Cashfree for the authoritative payment records.
   *
   * The browser is never trusted for payment success.
   */
  const cashfreePayments =
    await cashfreeService.getOrderPayments(
      payment.cashfree_order_id
    );

  if (!Array.isArray(cashfreePayments)) {
    throw paymentError(
      'Invalid payment response from Cashfree',
      502,
      'INVALID_CASHFREE_RESPONSE'
    );
  }

  /*
   * Only accept a captured SUCCESS payment for this
   * exact Cashfree order and exact expected amount.
   */
  const successfulPayment = cashfreePayments
    .filter((candidate) => {
      const candidateAmount =
        Number(candidate.payment_amount);

      const expectedAmount =
        Number(payment.amount);

      return (
        candidate &&
        candidate.order_id ===
        payment.cashfree_order_id &&
        candidate.payment_status === 'SUCCESS' &&
        candidate.is_captured === true &&
        Number.isFinite(candidateAmount) &&
        candidateAmount === expectedAmount
      );
    })
    .sort((a, b) => {
      const aTime = Date.parse(
        a.payment_completion_time ||
        a.payment_time ||
        ''
      );

      const bTime = Date.parse(
        b.payment_completion_time ||
        b.payment_time ||
        ''
      );

      return bTime - aTime;
    })[0];

  /*
   * No verified successful payment yet.
   */
  if (!successfulPayment) {
    return {
      payment,
      bill,
      alreadySuccessful: false,
      verified: false,
    };
  }

  /*
   * Use Cashfree's authoritative identifiers.
   *
   * bank_reference is the transaction/reference value
   * returned by the payment provider.
   */
  const cashfreePaymentId =
    successfulPayment.cf_payment_id || null;

  const transactionId =
    successfulPayment.bank_reference ||
    successfulPayment.cf_payment_id ||
    null;

  const client = await getClient();

  try {
    await client.query('BEGIN');

    /*
     * Prevent a second request from changing an already
     * successful payment.
     */
    await client.query(
      `SELECT *
   FROM public.complete_verified_payment(
     $1::uuid,
     $2::uuid,
     $3::varchar,
     $4::varchar
   )`,
      [
        payment.id,
        bill.id,
        transactionId,
        cashfreePaymentId,
      ]
    );

    const updatedPaymentResult = await client.query(
      `SELECT *
   FROM payments
   WHERE id = $1`,
      [payment.id]
    );




    await client.query('COMMIT');

    return {
      payment: updatedPaymentResult.rows[0],
      bill,
      alreadySuccessful: false,
      verified: true,
    };
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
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

async function getPaymentStatus({ sessionId }) {
  const syncResult =
    await syncPaymentWithCashfree({
      sessionId,
    });

  return {
    payment: syncResult.payment,
    bill: syncResult.bill,
  };
}


async function processCashfreeWebhookPayment({
  orderId,
  cfPaymentId,
  paymentStatus,
  isCaptured,
  paymentAmount,
  bankReference,
}) {
  if (!orderId) {
    throw paymentError(
      'Cashfree webhook is missing order ID',
      400,
      'CASHFREE_ORDER_ID_MISSING'
    );
  }

  const payment =
    await Payment.findByCashfreeOrderId(orderId);

  if (!payment) {
    throw paymentError(
      'Payment for Cashfree order not found',
      404,
      'PAYMENT_NOT_FOUND'
    );
  }

  /*
   * Idempotent webhook handling.
   *
   * The payment may already have been completed by the
   * frontend polling/synchronization path.
   */
  if (payment.status === 'SUCCESSFUL') {
    return {
      payment,
      verified: true,
      updated: false,
      alreadySuccessful: true,
    };
  }

  const expectedAmount = Number(payment.amount);
  const receivedAmount = Number(paymentAmount);

  if (
    !Number.isFinite(receivedAmount) ||
    receivedAmount !== expectedAmount
  ) {
    throw paymentError(
      'Cashfree payment amount does not match bill amount',
      409,
      'PAYMENT_AMOUNT_MISMATCH'
    );
  }

  /*
   * Only a captured SUCCESS payment can complete
   * the payment lifecycle.
   */
  if (paymentStatus !== 'SUCCESS') {
    return {
      payment,
      verified: false,
      updated: false,
    };
  }

  const client = await getClient();

  try {
    await client.query('BEGIN');

    /*
     * Update the payment inside the same transaction
     * that closes the dining session.
     */
    await client.query(
      `SELECT *
   FROM public.complete_verified_payment(
     $1::uuid,
     $2::uuid,
     $3::varchar,
     $4::varchar
   )`,
      [
        payment.id,
        payment.bill_id,
        bankReference || cfPaymentId || null,
        cfPaymentId || null,
      ]
    );

    const updatedPaymentResult = await client.query(
      `SELECT *
   FROM payments
   WHERE id = $1`,
      [payment.id]
    );



    /*
     * Resolve the dining session through the payment's bill.
     */


    await client.query('COMMIT');

    return {
      payment: updatedPaymentResult.rows[0],
      verified: true,
      updated: true,
    };
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors.
    }

    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  initiatePayment,
  syncPaymentWithCashfree,
  cancelPayment,
  failPayment,
  getPaymentByIdForRestaurant,
  getPaymentsByBillForRestaurant,
  cashfreeNotifyUrl,
  getPaymentStatus,
  processCashfreeWebhookPayment,
};
