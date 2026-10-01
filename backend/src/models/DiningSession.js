const { query } = require('../config/database');

async function findActiveByTable(tableId) {
  const { rows } = await query(
    'SELECT * FROM "DiningSession" WHERE "tableId" = $1 AND "status" = \'ACTIVE\' LIMIT 1',
    [tableId]
  );
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await query('SELECT * FROM "DiningSession" WHERE "id" = $1', [id]);
  return rows[0] || null;
}

async function create({ restaurantId, tableId }) {
  const { rows } = await query(
    `INSERT INTO "DiningSession" ("restaurantId", "tableId", "status")
     VALUES ($1, $2, 'ACTIVE') RETURNING *`,
    [restaurantId, tableId]
  );
  return rows[0];
}

async function close(id) {
  const { rows } = await query(
    `UPDATE "DiningSession" SET "status" = 'COMPLETED', "completedAt" = now()
     WHERE "id" = $1 RETURNING *`,
    [id]
  );
  return rows[0] || null;
}

async function findBySessionToken(sessionToken) {
  const { rows } = await query(
    'SELECT * FROM "DiningSession" WHERE "sessionToken" = $1',
    [sessionToken]
  );
  return rows[0] || null;
}

// Every order (paid or not) tied to this session — used for the running bill.
async function listOrders(sessionId) {
  const { rows } = await query(
    'SELECT * FROM "Order" WHERE "diningSessionId" = $1 ORDER BY "createdAt"',
    [sessionId]
  );
  return rows;
}

module.exports = { findActiveByTable, findById, create, close, findBySessionToken, listOrders };
