const { query } = require('../config/database');

// items: [{ menuItemId, quantity, unitPrice, specialRequest }]
// `client` is optional — pass a transaction client when called from Order.createWithItems,
// otherwise it falls back to the shared pool (fine for reads).
async function createMany(orderId, items, client = null) {
  const runner = client || { query: (text, params) => query(text, params) };
  const inserted = [];

  for (const item of items) {
    const { rows } = await runner.query(
      `INSERT INTO "OrderItem" (
        "orderId",
        "menuItemId",
        "quantity",
        "unitPrice",
        "specialRequest"
      )
      VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [orderId, item.menuItemId, item.quantity, item.unitPrice, item.specialRequest || null]
    );
    inserted.push(rows[0]);
  }
  return inserted;
}

async function listByOrder(orderId) {
  const { rows } = await query(
    `SELECT oi.*, mi."name", mi."imageUrl"
     FROM "OrderItem" oi
     JOIN "MenuItem" mi ON mi."id" = oi."menuItemId"
     WHERE oi."orderId" = $1`,
    [orderId]
  );
  return rows;
}

module.exports = { createMany, listByOrder };
