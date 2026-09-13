const { query } = require('../config/database');

// items: [{ menuItemId, quantity, unitPrice, specialRequest }]
// `client` is optional — pass a transaction client when called from Order.createWithItems,
// otherwise it falls back to the shared pool (fine for reads).
async function createMany(orderId, items, client = null) {
  const runner = client || { query: (text, params) => query(text, params) };
  const inserted = [];

  for (const item of items) {
    const { rows } = await runner.query(
      `INSERT INTO order_items (order_id, menu_item_id, quantity, unit_price, special_request)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [orderId, item.menuItemId, item.quantity, item.unitPrice, item.specialRequest || null]
    );
    inserted.push(rows[0]);
  }
  return inserted;
}

async function listByOrder(orderId) {
  const { rows } = await query(
    `SELECT oi.*, mi.name, mi.image_url
     FROM order_items oi
     JOIN menu_items mi ON mi.id = oi.menu_item_id
     WHERE oi.order_id = $1`,
    [orderId]
  );
  return rows;
}

module.exports = { createMany, listByOrder };
