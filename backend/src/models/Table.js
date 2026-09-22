const { query } = require('../config/database');

async function findByQrToken(qrToken) {
  const { rows } = await query('SELECT * FROM "Table" WHERE "qrToken" = $1', [qrToken]);
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await query('SELECT * FROM "Table" WHERE "id" = $1', [id]);
  return rows[0] || null;
}

async function listByRestaurant(restaurantId) {
  const { rows } = await query(
    'SELECT * FROM "Table" WHERE "restaurantId" = $1 ORDER BY "tableNumber"',
    [restaurantId]
  );
  return rows;
}

async function updateStatus(id, status) {
  const { rows } = await query(
    'UPDATE "Table" SET "status" = $2 WHERE "id" = $1 RETURNING *',
    [id, status]
  );
  return rows[0] || null;
}

// Used by seeding / QR generation (Phase 3) to create the 20 tables.
async function create({ restaurantId, tableNumber, qrToken }) {
  const { rows } = await query(
    `INSERT INTO "Table" ("restaurantId", "tableNumber", "qrToken")
     VALUES ($1, $2, $3) RETURNING *`,
    [restaurantId, tableNumber, qrToken]
  );
  return rows[0];
}

module.exports = { findByQrToken, findById, listByRestaurant, updateStatus, create };
