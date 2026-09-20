const { query } = require('../config/database');

async function create({
  billId,
  method,
  status,
  amount,
  transactionId = null,
}) {
  const { rows } = await query(
    `INSERT INTO payments (
      bill_id,
      method,
      status,
      amount,
      transaction_id
    )
    VALUES ($1, $2, $3, $4, $5)
    RETURNING *`,
    [
      billId,
      method,
      status,
      amount,
      transactionId,
    ]
  );

  return rows[0];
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
  transactionId = null
) {
  const { rows } = await query(
    `UPDATE payments
     SET
       status = $2::payment_status,
       transaction_id = COALESCE($3::varchar, transaction_id),
       verified_at =
         CASE
           WHEN $2::payment_status = 'SUCCESSFUL'::payment_status
           THEN NOW()
           ELSE verified_at
         END
     WHERE id = $1
     RETURNING *`,
    [id, status, transactionId]
  );

  return rows[0] || null;
}

async function listByBillId(billId) {
  return findByBillId(billId);
}

module.exports = {
  create,
  findById,
  findByBillId,
  findLiveByBillId,
  findPendingByBillId,
  updateStatus,
  listByBillId,
};
