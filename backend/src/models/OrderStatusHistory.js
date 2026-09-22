const { query } = require('../config/database');

// changedBy is null for customer/system-triggered transitions (e.g. ORDER_PLACED)
async function create(orderId, status, changedBy = null, client = null) {
  const runner = client || { query: (text, params) => query(text, params) };
  const { rows } = await runner.query(
    `INSERT INTO "OrderStatusHistory" (
      "orderId",
      "status",
      "changedBy"
    )
    VALUES ($1, $2, $3) RETURNING *`,
    [orderId, status, changedBy]
  );
  return rows[0];
}

async function listByOrder(orderId) {
  const { rows } = await query(
    'SELECT * FROM "OrderStatusHistory" WHERE "orderId" = $1 ORDER BY "changedAt"',
    [orderId]
  );
  return rows;
}

module.exports = { create, listByOrder };
