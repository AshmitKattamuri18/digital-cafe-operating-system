const { query } = require('../config/database');

async function findByQrToken(qrToken) {
  const { rows } = await query('SELECT * FROM tables WHERE qr_token = $1', [qrToken]);
  return rows[0] || null;
}

async function findById(id) {
  const { rows } = await query('SELECT * FROM tables WHERE id = $1', [id]);
  return rows[0] || null;
}

async function listByRestaurant(restaurantId) {
  const { rows } = await query(
    'SELECT * FROM tables WHERE restaurant_id = $1 ORDER BY table_number',
    [restaurantId]
  );
  return rows;
}

async function updateStatus(id, status) {
  if (status === 'OCCUPIED') {
    const { rows } = await query(
      `SELECT *
       FROM public.occupy_table($1::uuid)`,
      [id]
    );
    return rows[0] || null;
  }

  if (status === 'PAYMENT_PENDING') {
    const { rows } = await query(
      `SELECT *
       FROM public.mark_table_payment_pending($1::uuid)`,
      [id]
    );
    return rows[0] || null;
  }

  throw new Error(
    `Direct table status transition is not allowed: ${status}`
  );
}

// Used by seeding / QR generation (Phase 3) to create the 20 tables.
async function create({ restaurantId, tableNumber, qrToken }) {
  const { rows } = await query(
    `INSERT INTO tables (restaurant_id, table_number, qr_token)
     VALUES ($1, $2, $3) RETURNING *`,
    [restaurantId, tableNumber, qrToken]
  );
  return rows[0];
}

module.exports = { findByQrToken, findById, listByRestaurant, updateStatus, create };
