const { query } = require('../config/database');

async function create({
  billId,
  method,
  status,
  amount,
  transactionId = null,
  cashfreeOrderId = null,
  cashfreeCfOrderId = null,
  cashfreePaymentSessionId = null,
  cashfreePaymentId = null,
}) {
  const { rows } = await query(
    `INSERT INTO payments (
      bill_id,
      method,
      status,
      amount,
      transaction_id,
      cashfree_order_id,
      cashfree_cf_order_id,
      cashfree_payment_session_id,
      cashfree_payment_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    RETURNING *`,
    [
      billId,
      method,
      status,
      amount,
      transactionId,
      cashfreeOrderId,
      cashfreeCfOrderId,
      cashfreePaymentSessionId,
      cashfreePaymentId,
    ]
  );

  return rows[0];
}

async function attachCashfreeOrder(
  id,
  {
    cashfreeOrderId,
    cashfreeCfOrderId,
    cashfreePaymentSessionId,
  }
) {
  const { rows } = await query(
    `UPDATE payments
     SET
       cashfree_order_id = $2,
       cashfree_cf_order_id = $3,
       cashfree_payment_session_id = $4
     WHERE id = $1
     RETURNING *`,
    [
      id,
      cashfreeOrderId,
      cashfreeCfOrderId,
      cashfreePaymentSessionId,
    ]
  );

  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await query(
    `SELECT *
     FROM payments
     WHERE id = $1`,
    [id]
  );

  return rows[0] || null;
}

async function findByBillId(billId) {
  const { rows } = await query(
    `SELECT *
     FROM payments
     WHERE bill_id = $1
     ORDER BY created_at DESC`,
    [billId]
  );

  return rows;
}

async function findByCashfreeOrderId(cashfreeOrderId) {
  const { rows } = await query(
    `SELECT *
     FROM payments
     WHERE cashfree_order_id = $1
     LIMIT 1`,
    [cashfreeOrderId]
  );

  return rows[0] || null;
}

async function findLiveByBillId(billId) {
  const { rows } = await query(
    `SELECT *
     FROM payments
     WHERE bill_id = $1
       AND status IN ('INITIATED', 'PENDING', 'SUCCESSFUL')
     ORDER BY created_at DESC
     LIMIT 1`,
    [billId]
  );

  return rows[0] || null;
}

async function findPendingByBillId(billId) {
  const { rows } = await query(
    `SELECT *
     FROM payments
     WHERE bill_id = $1
       AND status = 'PENDING'
     ORDER BY created_at DESC
     LIMIT 1`,
    [billId]
  );

  return rows[0] || null;
}

async function updateStatus(
  id,
  status,
  transactionId = null,
  cashfreePaymentId = null
) {
  if (status === 'FAILED') {
    const { rows } = await query(
      `SELECT *
       FROM public.fail_payment(
         $1::uuid,
         $2::varchar,
         $3::varchar
       )`,
      [
        id,
        transactionId,
        cashfreePaymentId,
      ]
    );

    return rows[0] || null;
  }

  if (status === 'CANCELLED') {
    const { rows } = await query(
      `SELECT *
       FROM public.cancel_payment($1::uuid)`,
      [id]
    );

    return rows[0] || null;
  }

  throw new Error(
    `Direct payment status transition is not allowed: ${status}`
  );
}

async function listByBillId(billId) {
  return findByBillId(billId);
}

module.exports = {
  create,
  attachCashfreeOrder,
  findById,
  findByBillId,
  findByCashfreeOrderId,
  findLiveByBillId,
  findPendingByBillId,
  updateStatus,
  listByBillId,
};
