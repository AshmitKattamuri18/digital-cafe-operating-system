const { query } = require('../config/database');

async function create({ sessionId, billNumber, subtotal, gstAmount, total, isFinal }) {
  const { rows } = await query(
    `INSERT INTO bills (session_id, bill_number, subtotal, gst_amount, total, is_final)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [sessionId, billNumber, subtotal, gstAmount, total, isFinal]
  );
  return rows[0];
}

async function findById(id) {
  const { rows } = await query('SELECT * FROM bills WHERE id = $1', [id]);
  return rows[0] || null;
}

async function listBySession(sessionId) {
  const { rows } = await query(
    'SELECT * FROM bills WHERE session_id = $1 ORDER BY created_at',
    [sessionId]
  );
  return rows;
}

module.exports = { create, findById, listBySession };
