const { query } = require('../config/database');

async function findById(id) {
  const { rows } = await query('SELECT * FROM "Restaurant" WHERE "id" = $1', [id]);
  return rows[0] || null;
}

// Mainly used by seed scripts / Person 2's owner-onboarding flow.
async function create({ name, address, gstNumber }) {
  const { rows } = await query(
    `INSERT INTO "Restaurant" ("name", "address", "gstNumber") VALUES ($1, $2, $3) RETURNING *`,
    [name, address, gstNumber]
  );
  return rows[0];
}

module.exports = { findById, create };
