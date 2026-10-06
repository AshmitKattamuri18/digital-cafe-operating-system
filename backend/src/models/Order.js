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
        "gst",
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
//   2. Its session does not have a bill yet.
async function listUnbilledBySession(sessionId) {
  const { rows } = await query(
    `SELECT *
     FROM "Order"
     WHERE "diningSessionId" = $1
       AND "status" != 'CANCELLED'
       AND NOT EXISTS (
         SELECT 1 FROM "Bill" WHERE "Bill"."diningSessionId" = $1
       )
     ORDER BY "createdAt"`,
    [sessionId]
  );

  return rows;
}

// Phase 9 — Attach a group of orders to a bill.
// Since the Order table has no billId column, attachment is implicit:
// the bill's diningSessionId links it to orders in the same session.
// This function verifies the orders exist and returns them.
async function attachToBill(orderIds, billId) {
  if (!orderIds || orderIds.length === 0) {
    return [];
  }

  // Verify the bill exists to get its diningSessionId.
  const { rows: billRows } = await query(
    'SELECT "diningSessionId" FROM "Bill" WHERE "id" = $1',
    [billId]
  );
  if (billRows.length === 0) {
    return [];
  }

  // Return the orders that belong to this bill's session.
  const { rows } = await query(
    `SELECT *
     FROM "Order"
     WHERE "diningSessionId" = $1
       AND "id" = ANY($2::uuid[])
     ORDER BY "createdAt"`,
    [billRows[0].diningSessionId, orderIds]
  );

  return rows;
}

// Phase 9 — Get all orders attached to a bill.
// Looks up the bill's diningSessionId and returns all orders in that session.
async function listByBillId(billId) {
  const { rows: billRows } = await query(
    'SELECT "diningSessionId" FROM "Bill" WHERE "id" = $1',
    [billId]
  );
  if (billRows.length === 0) return [];

  const diningSessionId = billRows[0].diningSessionId;
  const { rows } = await query(
    `SELECT *
     FROM "Order"
     WHERE "diningSessionId" = $1
       AND "status" != 'CANCELLED'
     ORDER BY "createdAt"`,
    [diningSessionId]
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
