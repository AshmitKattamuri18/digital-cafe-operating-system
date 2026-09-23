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
    tableId: session.table_id,
    restaurantId: session.restaurant_id,
    isActive: session.is_active,
    openedAt: session.opened_at,
    closedAt: session.closed_at,
  };
}

function serializeOrderSummary(o) {
  return {
    id: o.id,
    orderNumber: o.order_number,
    status: o.status,
    total: Number(o.total),
    createdAt: o.created_at,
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
          billable.reduce((s, o) => s + Number(o.gst_amount), 0)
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
      `SELECT *
       FROM dining_sessions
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
    if (!session.is_active) {
      if (ownClient) await db.query('COMMIT');

      return {
        session: serializeSession(session),
        alreadyClosed: true,
      };
    }

    const unbilledResult = await db.query(
      `SELECT id, order_number, status
       FROM orders
       WHERE session_id = $1
         AND status <> $2
         AND bill_id IS NULL`,
      [sessionId, OrderStatus.CANCELLED]
    );

    if (unbilledResult.rows.length > 0) {
      throw new AppError(
        'Session cannot be closed because there are unbilled orders',
        409,
        'UNBILLED_ORDERS_EXIST'
      );
    }

    const billsResult = await db.query(
      `SELECT *
       FROM bills
       WHERE session_id = $1
         AND is_final = true
       ORDER BY created_at`,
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
        `SELECT id, status, amount, transaction_id
         FROM payments
         WHERE bill_id = $1
           AND status = $2
         ORDER BY created_at DESC
         LIMIT 1`,
        [bill.id, PaymentStatus.SUCCESSFUL]
      );

      if (paymentResult.rows.length === 0) {
        throw new AppError(
          `Session cannot be closed because bill ${bill.bill_number} is not paid`,
          409,
          'BILL_NOT_PAID'
        );
      }
    }

    const closedAt = new Date();

    const closedSessionResult = await db.query(
      `UPDATE dining_sessions
       SET is_active = false,
           closed_at = $2
       WHERE id = $1
       RETURNING *`,
      [sessionId, closedAt]
    );

    const closedSession = closedSessionResult.rows[0];

    await db.query(
      `UPDATE tables
       SET status = $2
       WHERE id = $1`,
      [session.table_id, TableStatus.AVAILABLE]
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
