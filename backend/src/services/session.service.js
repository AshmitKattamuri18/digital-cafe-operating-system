const Table = require('../models/Table');
const DiningSession = require('../models/DiningSession');
const { OrderStatus } = require('../utils/enums');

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

const EMPTY_BILL = { orderCount: 0, subtotal: 0, gstAmount: 0, total: 0 };

// "Unpaid" for now means "every non-cancelled order in the active session" —
// there's no partial-payment/split-bill concept yet (that's Phase 9/10 territory).
// Once Bill/Payment records exist, this should exclude orders already
// attached to a paid bill rather than assuming the whole session is unpaid.
async function buildSessionResponse(session) {
  const orders = await DiningSession.listOrders(session.id);
  const billable = orders.filter((o) => o.status !== OrderStatus.CANCELLED);

  const runningBill = billable.length
    ? {
        orderCount: billable.length,
        subtotal: round2(billable.reduce((s, o) => s + Number(o.subtotal), 0)),
        gstAmount: round2(billable.reduce((s, o) => s + Number(o.gst_amount), 0)),
        total: round2(billable.reduce((s, o) => s + Number(o.total), 0)),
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
  if (!table) throw new AppError('Table not found', 404, 'TABLE_NOT_FOUND');

  const session = await DiningSession.findActiveByTable(tableId);
  if (!session) {
    // Not an error — perfectly normal state before the first order is placed.
    return { session: null, orders: [], runningBill: EMPTY_BILL };
  }
  return buildSessionResponse(session);
}

async function getById(sessionId) {
  const session = await DiningSession.findById(sessionId);
  if (!session) throw new AppError('Session not found', 404, 'SESSION_NOT_FOUND');
  return buildSessionResponse(session);
}

module.exports = { getCurrentByTable, getById, AppError };
