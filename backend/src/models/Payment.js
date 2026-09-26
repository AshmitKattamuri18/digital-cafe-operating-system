const { query } = require('../config/database');

async function create({
  billId,
  method,
  status,
  amount,
  transactionId = null,
}) {
  const { randomUUID } = require('node:crypto');
  const id = randomUUID();
  const now = new Date().toISOString();
  const { rows } = await query(
    `INSERT INTO "Payment" (
      "id", "billId", "method", "status", "amount", "transactionId", "updatedAt"
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7)
    RETURNING *`,
    [
      id,
      billId,
      method,
      status,
      amount,
      transactionId,
      now,
    ]
  );

  return rows[0];
}

async function findById(id) {
  const { rows } = await query(
    `SELECT *
     FROM "Payment"
     WHERE "id" = $1`,
    [id]
  );

  return rows[0] || null;
}

async function findByBillId(billId) {
  const { rows } = await query(
    `SELECT *
     FROM "Payment"
     WHERE "billId" = $1
     ORDER BY "createdAt" DESC`,
    [billId]
  );

  return rows;
}

async function findLiveByBillId(billId) {
  const { rows } = await query(
    `SELECT *
     FROM "Payment"
     WHERE "billId" = $1
       AND "status" IN ('INITIATED', 'PENDING', 'SUCCESSFUL')
     ORDER BY "createdAt" DESC
     LIMIT 1`,
    [billId]
  );

  return rows[0] || null;
}

async function findPendingByBillId(billId) {
  const { rows } = await query(
    `SELECT *
     FROM "Payment"
     WHERE "billId" = $1
       AND "status" = 'PENDING'
     ORDER BY "createdAt" DESC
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
    `UPDATE "Payment"
     SET
       "status" = $2::payment_status,
       "transactionId" = COALESCE($3::text, "transactionId"),
       "completedAt" =
         CASE
           WHEN $2::payment_status = 'SUCCESSFUL'::payment_status
           THEN NOW()
           ELSE "completedAt"
         END
     WHERE "id" = $1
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
