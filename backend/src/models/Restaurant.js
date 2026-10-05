const { query } = require('../config/database');

async function findById(id) {
  const { rows } = await query('SELECT * FROM restaurants WHERE id = $1', [id]);
  return rows[0] || null;
}

// Mainly used by seed scripts / Person 2's owner-onboarding flow.
async function findFirst() {
  const { rows } = await query(
    'SELECT * FROM restaurants ORDER BY created_at LIMIT 1'
  );
  return rows[0] || null;
}

async function create({ name, address, gstNumber }) {
  const { rows } = await query(
    `INSERT INTO restaurants (name, address, gst_number) VALUES ($1, $2, $3) RETURNING *`,
    [name, address, gstNumber]
  );
  return rows[0];
}

module.exports = { findById, findFirst, create };
