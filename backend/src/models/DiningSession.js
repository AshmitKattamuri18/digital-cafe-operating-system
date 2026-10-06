const { query } = require('../config/database');

async function findActiveByTable(tableId) {
  const { rows } = await query(
    'SELECT * FROM dining_sessions WHERE table_id = $1 AND is_active = true LIMIT 1',
    [tableId]
  );
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await query('SELECT * FROM dining_sessions WHERE id = $1', [id]);
  return rows[0] || null;
}

async function create({ restaurantId, tableId }) {
  const { rows } = await query(
    `INSERT INTO dining_sessions (restaurant_id, table_id, is_active)
     VALUES ($1, $2, true) RETURNING *`,
    [restaurantId, tableId]
  );
  return rows[0];
}

async function close(id) {
  const { rows } = await query(
    `UPDATE dining_sessions SET is_active = false, closed_at = now()
     WHERE id = $1 RETURNING *`,
    [id]
  );
  return rows[0] || null;
}

// Every order (paid or not) tied to this session — used for the running bill.
async function listOrders(sessionId) {
  const { rows } = await query(
    'SELECT * FROM orders WHERE session_id = $1 ORDER BY created_at',
    [sessionId]
  );
  return rows;
}

module.exports = { findActiveByTable, findById, create, close, listOrders };
