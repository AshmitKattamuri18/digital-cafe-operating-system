const { query } = require('../config/database');

const { randomUUID } = require('node:crypto');

async function create({ sessionId, restaurantId, tableId, billNumber, subtotal, gstAmount, total, isFinal }) {
  const status = 'UNPAID';
  const id = randomUUID();
  const now = new Date().toISOString();
  const { rows } = await query(
    `INSERT INTO "Bill" (
      "id", "restaurantId", "tableId", "diningSessionId", "billNumber", "subtotal", "gst", "total", "status", "generatedAt", "createdAt", "updatedAt"
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    RETURNING *`,
    [id, restaurantId, tableId, sessionId, billNumber, subtotal, gstAmount, total, status, now, now, now]
  );
  return rows[0];
}

async function findById(id) {
  const { rows } = await query('SELECT * FROM "Bill" WHERE "id" = $1', [id]);
  return rows[0] || null;
}

async function listBySession(sessionId) {
  const { rows } = await query(
    'SELECT * FROM "Bill" WHERE "diningSessionId" = $1 ORDER BY "createdAt"',
    [sessionId]
  );
  return rows;
}

// Check if a finalized bill exists for this session.
// A bill is finalized when it has been created by finalizeBill() — it starts as UNPAID
// and transitions to PAID only after successful payment verification.
async function hasFinalizedBill(sessionId) {
  const { rows } = await query(
    'SELECT * FROM "Bill" WHERE "diningSessionId" = $1 ORDER BY "createdAt" DESC LIMIT 1',
    [sessionId]
  );
  return rows[0] || null;
}

module.exports = { create, findById, listBySession, hasFinalizedBill };
