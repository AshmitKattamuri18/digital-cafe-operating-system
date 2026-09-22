const { query } = require('../config/database');

const { randomUUID } = require('node:crypto');

async function create({ sessionId, restaurantId, tableId, billNumber, subtotal, gstAmount, total, isFinal }) {
  const status = isFinal ? 'PAID' : 'UNPAID';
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

// Check if a finalized (PAID) bill exists for this session.
// Prisma Bill uses "status" = 'PAID' instead of legacy isFinal = true.
async function hasFinalizedBill(sessionId) {
  const { rows } = await query(
    'SELECT * FROM "Bill" WHERE "diningSessionId" = $1 AND "status" = \'PAID\'',
    [sessionId]
  );
  return rows[0] || null;
}

module.exports = { create, findById, listBySession, hasFinalizedBill };
