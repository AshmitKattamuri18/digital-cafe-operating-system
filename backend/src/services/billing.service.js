const DiningSession = require('../models/DiningSession');
const Order = require('../models/Order');
const OrderItem = require('../models/OrderItem');
const Bill = require('../models/Bill');
const Table = require('../models/Table');

const { generateBillNumber } = require('../utils/billNumber');
const { computeBillTotals } = require('../utils/billing');
const { TableStatus } = require('../utils/enums');
const AppError = require('../utils/AppError');

function billingError(message, statusCode, code) {
  const error = new AppError(message, statusCode);
  error.code = code;
  return error;
}

function serializeBill(b) {
  return {
    id: b.id,
    sessionId: b.diningSessionId,
    billNumber: b.billNumber,
    subtotal: Number(b.subtotal),
    gstAmount: Number(b.gst),
    total: Number(b.total),
    isFinal: b.status === 'PAID',
    createdAt: b.createdAt,
  };
}

async function serializeOrderWithItems(o) {
  const items = await OrderItem.listByOrder(o.id);

  return {
    id: o.id,
    orderNumber: o.orderNumber,
    status: o.status,
    subtotal: Number(o.subtotal),
    gstAmount: Number(o.gst),
    total: Number(o.total),
    items: items.map((i) => ({
      name: i.name,
      quantity: i.quantity,
      unitPrice: Number(i.unitPrice),
    })),
  };
}

async function getSessionOrThrow(sessionToken) {
  const session = await DiningSession.findBySessionToken(sessionToken);

  if (!session) {
    throw billingError(
      'Dining session not found',
      404,
      'SESSION_NOT_FOUND'
    );
  }

  return session;
}

// Customer: get currently unbilled orders and running totals.
async function getRunningBill(sessionToken) {
  const session = await getSessionOrThrow(sessionToken);

  const orders = await Order.listUnbilledBySession(session.id);
  const totals = computeBillTotals(orders);

  return {
    sessionId: session.id,
    bill: null,
    orders: await Promise.all(
      orders.map(serializeOrderWithItems)
    ),
    runningBill: totals,
  };
}

// Customer: finalize all currently unbilled,
// non-cancelled orders into one bill.
async function finalizeBill(sessionToken) {
  const session = await getSessionOrThrow(sessionToken);

  const unbilled = await Order.listUnbilledBySession(session.id);

  if (unbilled.length === 0) {
    throw billingError(
      'No unbilled orders in this session',
      409,
      'NO_BILLABLE_ORDERS'
    );
  }

  const totals = computeBillTotals(unbilled);

  let bill;
  let attempts = 0;

  while (!bill) {
    attempts++;

    try {
      bill = await Bill.create({
        sessionId: session.id,
        restaurantId: session.restaurantId,
        tableId: session.tableId,
        billNumber: generateBillNumber(),
        subtotal: totals.subtotal,
        gstAmount: totals.gstAmount,
        total: totals.total,
        isFinal: true,
      });
    } catch (err) {
      if (err.code === '23505' && attempts < 3) {
        continue;
      }

      throw err;
    }
  }

  await Order.attachToBill(
    unbilled.map((order) => order.id),
    bill.id
  );

  await Table.updateStatus(
    session.tableId,
    TableStatus.PAYMENT_PENDING
  );

  const orders = await Promise.all(
    unbilled.map(serializeOrderWithItems)
  );

  return {
    bill: serializeBill(bill),
    orders,
  };
}

// Staff: get bill by ID.
async function getBillById({ restaurantId, billId }) {
  const bill = await Bill.findById(billId);

  if (!bill) {
    throw billingError(
      'Bill not found',
      404,
      'BILL_NOT_FOUND'
    );
  }

  // bills does not have restaurant_id.
  // Verify ownership through dining_sessions.
  const session = await DiningSession.findById(
    bill.diningSessionId
  );

  if (!session || session.restaurantId !== restaurantId) {
    throw billingError(
      'Bill not found',
      404,
      'BILL_NOT_FOUND'
    );
  }

  const billOrders = await Order.listByBillId(billId);

  const orders = await Promise.all(
    billOrders.map(serializeOrderWithItems)
  );

  return {
    bill: serializeBill(bill),
    orders,
  };
}

module.exports = {
  getRunningBill,
  finalizeBill,
  getBillById,
  AppError,
};