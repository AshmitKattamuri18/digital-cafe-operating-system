const Table = require('../models/Table');
const DiningSession = require('../models/DiningSession');
const { OrderStatus, TableStatus, PaymentStatus } = require('../utils/enums');
const { getClient } = require('../config/database');

class AppError extends Error {
  constructor(message, statusCode, code) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function serializeSession(session) {
  return {
    id: session.id,
    tableId: session.tableId,
    restaurantId: session.restaurantId,
    isActive: session.status === 'ACTIVE',
    openedAt: session.startedAt,
    completedAt: session.completedAt,
  };
}

function serializeOrderSummary(o) {
  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    total: Number(o.total),
    createdAt: o.createdAt,
  };
}

const EMPTY_BILL = {
  orderCount: 0,
  subtotal: 0,
  gstAmount: 0,
  total: 0,
};

async function buildSessionResponse(session) {
  const orders = await DiningSession.listOrders(session.id);

  const billable = orders.filter(
    (o) => o.status !== OrderStatus.CANCELLED
  );

  const runningBill = billable.length
    ? {
        orderCount: billable.length,
        subtotal: round2(
          billable.reduce((s, o) => s + Number(o.subtotal), 0)
        ),
        gstAmount: round2(
                  billable.reduce((s, o) => s + Number(o.gst), 0)
                ),
        total: round2(
          billable.reduce((s, o) => s + Number(o.total), 0)
        ),
      }
    : EMPTY_BILL;

  return {
    session: serializeSession(session),
    orders: orders.map(serializeOrderSummary),
    runningBill,
  };
}

async function getCurrentByTable(tableId) {
  const table = await Table.findById(tableId);

  if (!table) {
    throw new AppError(
      'Table not found',
      404,
      'TABLE_NOT_FOUND'
    );
  }

  const session = await DiningSession.findActiveByTable(tableId);

  if (!session) {
    return {
      session: null,
      orders: [],
      runningBill: EMPTY_BILL,
    };
  }

  return buildSessionResponse(session);
}

async function getById(sessionId) {
  const session = await DiningSession.findById(sessionId);

  if (!session) {
    throw new AppError(
      'Session not found',
      404,
      'SESSION_NOT_FOUND'
    );
  }

  return buildSessionResponse(session);
}

async function closeSession(sessionId, client = null) {
  const ownClient = client === null;
  const db = ownClient ? await getClient() : client;

  try {
    if (ownClient) await db.query('BEGIN');

    const sessionResult = await db.query(
      `SELECT id, "tableId" AS "table_id", "restaurantId" AS "restaurant_id", "status", "startedAt" AS "started_at", "completedAt" AS "completed_at"
       FROM "DiningSession"
       WHERE id = $1
       FOR UPDATE`,
      [sessionId]
    );

    const session = sessionResult.rows[0];

    if (!session) {
      throw new AppError(
        'Session not found',
        404,
        'SESSION_NOT_FOUND'
      );
    }

    // Idempotent: an already closed session is already in
    // the desired final state.
    if (session.status !== 'ACTIVE') {
      if (ownClient) await db.query('COMMIT');

      return {
        session: serializeSession(session),
        alreadyClosed: true,
      };
    }

    // Check: are there orders in the session that are not yet SERVED?
    // Session can only close when all orders are SERVED (or PAID).
    // Order has no billId column — billing is tracked via Payment→Bills→Orders.
    const unbilledResult = await db.query(
      `SELECT id, "orderNumber", status, "total"
       FROM "Order"
       WHERE "diningSessionId" = $1
         AND status <> 'SERVED'::"OrderStatus"`,
      [sessionId]
    );

    if (unbilledResult.rows.length > 0) {
      throw new AppError(
        'Session cannot be closed because there are unbilled orders',
        409,
        'UNBILLED_ORDERS_EXIST'
      );
    }

    // Check for finalized bills (PAID or PAYMENT_PENDING) for this session
    const billsResult = await db.query(
      `SELECT id, "billNumber", status, "paidAt", "diningSessionId"
       FROM "Bill"
       WHERE "diningSessionId" = $1
         AND "status" IN ('PAID'::"BillStatus", 'PAYMENT_PENDING'::"BillStatus")
       ORDER BY "createdAt"`,
      [sessionId]
    );

    if (billsResult.rows.length === 0) {
      throw new AppError(
        'Session cannot be closed because no finalized bill exists',
        409,
        'FINAL_BILL_NOT_FOUND'
      );
    }

    for (const bill of billsResult.rows) {
      const paymentResult = await db.query(
        `SELECT id, status, amount, "transactionId"
         FROM "Payment"
         WHERE "billId" = $1
           AND status = 'SUCCESSFUL'::"PaymentStatus"
         ORDER BY "createdAt" DESC
         LIMIT 1`,
        [bill.id]
      );

      if (paymentResult.rows.length === 0) {
        throw new AppError(
          `Session cannot be closed because bill ${bill.billNumber} is not paid`,
          409,
          'BILL_NOT_PAID'
        );
      }
    }

    const closedAt = new Date();

    const closedSessionResult = await db.query(
      `UPDATE "DiningSession"
      SET "status" = 'COMPLETED',
          "completedAt" = $2
      WHERE id = $1
      RETURNING id, "tableId" AS "table_id", "restaurantId" AS "restaurant_id", "status", "startedAt" AS "started_at", "completedAt" AS "completed_at"`,
      [sessionId, closedAt]
    );

    const closedSession = closedSessionResult.rows[0];

    await db.query(
      `UPDATE "Table"
       SET "status" = $2,
           "isActive" = true
       WHERE id = $1`,
      [closedSession.table_id, TableStatus.AVAILABLE]
    );

    if (ownClient) await db.query('COMMIT');

    return {
      session: serializeSession(closedSession),
      alreadyClosed: false,
    };
  } catch (err) {
    if (ownClient) {
      try {
        await db.query('ROLLBACK');
      } catch (_) {
        // Ignore rollback errors and preserve the original error.
      }
    }

    throw err;
  } finally {
    if (ownClient) db.release();
  }
}

module.exports = {
  getCurrentByTable,
  getById,
  closeSession,
  AppError,
};
