const { query, getClient } = require('../config/database');
const OrderItem = require('./OrderItem');
const OrderStatusHistory = require('./OrderStatusHistory');
const { OrderStatus } = require('../utils/enums');

// items: [{ menuItemId, quantity, unitPrice, specialRequest }]
// Creates the order, its items, and the initial ORDER_PLACED history entry
// as a single atomic transaction. Pricing (subtotal/gst/total) is computed
// by the service layer in Phase 5 and passed in already calculated.
async function createWithItems({ sessionId, orderNumber, items, subtotal, gstAmount, total, specialNotes }) {
  const client = await getClient();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `INSERT INTO orders (session_id, order_number, status, subtotal, gst_amount, total, special_notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [sessionId, orderNumber, OrderStatus.ORDER_PLACED, subtotal, gstAmount, total, specialNotes || null]
    );
    const order = rows[0];

    await OrderItem.createMany(order.id, items, client);
    await OrderStatusHistory.create(order.id, OrderStatus.ORDER_PLACED, null, client);

    await client.query('COMMIT');
    return order;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function findById(id) {
  const { rows } = await query('SELECT * FROM orders WHERE id = $1', [id]);
  return rows[0] || null;
}

async function listBySession(sessionId) {
  const { rows } = await query(
    'SELECT * FROM orders WHERE session_id = $1 ORDER BY created_at',
    [sessionId]
  );
  return rows;
}

// Called by Phase 7 status-transition logic (and by Person 2's kitchen actions).
async function updateStatus(id, status) {
  const { rows } = await query(
    'UPDATE orders SET status = $2 WHERE id = $1 RETURNING *',
    [id, status]
  );
  return rows[0] || null;
}

module.exports = { createWithItems, findById, listBySession, updateStatus };
