const { query, getClient } = require('../config/database');

const OrderItem = require('./OrderItem');
const OrderStatusHistory = require('./OrderStatusHistory');
const { OrderStatus } = require('../utils/enums');

// items: [{ menuItemId, quantity, unitPrice, specialRequest }]
//
// Creates the order, its items, and the initial ORDER_PLACED history entry
// as a single atomic transaction. Pricing (subtotal/gst/total) is computed
// by the service layer in Phase 5 and passed in already calculated.

async function createWithItems({
  sessionId,
  orderNumber,
  items,
  subtotal,
  gstAmount,
  total,
  specialNotes,
}) {
  const client = await getClient();

  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `INSERT INTO "Order" (
        "diningSessionId",
        "orderNumber",
        "status",
        "subtotal",
        "gstAmount",
        "total",
        "specialNotes"
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *`,
      [
        sessionId,
        orderNumber,
        OrderStatus.ORDER_PLACED,
        subtotal,
        gstAmount,
        total,
        specialNotes || null,
      ]
    );

    const order = rows[0];

    await OrderItem.createMany(order.id, items, client);

    await OrderStatusHistory.create(
      order.id,
      OrderStatus.ORDER_PLACED,
      null,
      client
    );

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
  const { rows } = await query(
    'SELECT * FROM "Order" WHERE "id" = $1',
    [id]
  );

  return rows[0] || null;
}

async function listBySession(sessionId) {
  const { rows } = await query(
    `SELECT *
     FROM "Order"
     WHERE "diningSessionId" = $1
     ORDER BY "createdAt"`,
    [sessionId]
  );

  return rows;
}

// Phase 9 — Get orders that can be added to a new bill.
//
// An order is billable when:
//   1. It belongs to the requested dining session.
//   2. It has not already been attached to a bill.
//   3. It has not been cancelled.
async function listUnbilledBySession(sessionId) {
  const { rows } = await query(
    `SELECT *
     FROM "Order"
     WHERE "diningSessionId" = $1
       AND "billId" IS NULL
       AND "status" <> $2
     ORDER BY "createdAt"`,
    [sessionId, OrderStatus.CANCELLED]
  );

  return rows;
}

// Phase 9 — Attach a group of orders to a bill.
async function attachToBill(orderIds, billId) {
  if (!orderIds || orderIds.length === 0) {
    return [];
  }

  const { rows } = await query(
    `UPDATE "Order"
     SET "billId" = $1
     WHERE "id" = ANY($2::uuid[])
       AND "billId" IS NULL
     RETURNING *`,
    [billId, orderIds]
  );

  return rows;
}

// Phase 9 — Get all orders attached to a bill.
async function listByBillId(billId) {
  const { rows } = await query(
    `SELECT *
     FROM "Order"
     WHERE "billId" = $1
     ORDER BY "createdAt"`,
    [billId]
  );

  return rows;
}

// Called by Phase 7 status-transition logic
// (and by Person 2's kitchen actions).
async function updateStatus(id, status) {
  const { rows } = await query(
    `UPDATE "Order"
     SET "status" = $2
     WHERE "id" = $1
     RETURNING *`,
    [id, status]
  );

  return rows[0] || null;
}

module.exports = {
  createWithItems,
  findById,
  listBySession,
  listUnbilledBySession,
  attachToBill,
  listByBillId,
  updateStatus,
};
