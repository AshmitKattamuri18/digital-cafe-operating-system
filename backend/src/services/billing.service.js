const DiningSession = require('../models/DiningSession');
const Order = require('../models/Order');
const OrderItem = require('../models/OrderItem');
const Bill = require('../models/Bill');
const Payment = require('../models/Payment');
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
    sessionId: b.session_id,
    billNumber: b.bill_number,
    subtotal: Number(b.subtotal),
    gstAmount: Number(b.gst_amount),
    total: Number(b.total),
    isFinal: b.is_final,
    createdAt: b.created_at,
  };
}

async function serializeOrderWithItems(o) {
  const items = await OrderItem.listByOrder(o.id);

  return {
    id: o.id,
    orderNumber: o.order_number,
    status: o.status,
    itemCount: items.reduce((sum, item) => sum + Number(item.quantity), 0),
    subtotal: Number(o.subtotal),
    gst: Number(o.gst_amount),
    total: Number(o.total),
    items: items.map((i) => ({
      id: i.id,
      orderItemId: i.id,
      menuItemId: i.menu_item_id,
      name: i.name,
      isVeg: i.is_veg ?? null,
      quantity: Number(i.quantity),
      unitPrice: Number(i.unit_price),
      itemTotal: Number(i.unit_price) * Number(i.quantity),
      notes: i.special_request ?? undefined,
    })),
  };
}

async function getSessionOrThrow(sessionId) {
  const session = await DiningSession.findById(sessionId);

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
async function getRunningBill(sessionId) {
  const session = await getSessionOrThrow(sessionId);
  const table = await Table.findById(session.table_id);

  const bills = await Bill.listBySession(sessionId);
  const finalizedBill = bills.find((item) => item.is_final === true);
  const finalizedPayments = finalizedBill
    ? await Payment.findByBillId(finalizedBill.id)
    : [];

  const finalizedPayment = finalizedPayments[0] ?? null;

  let orders;

  if (finalizedBill) {
    orders = await Order.listByBillId(finalizedBill.id);
  } else {
    orders = await Order.listUnbilledBySession(sessionId);
  }

  const totals = computeBillTotals(orders);

  return {
    sessionToken: sessionId,
    sessionStatus: session.is_active ? 'ACTIVE' : 'CLOSED',
    table: table
      ? {
        id: table.id,
        tableNumber: Number(table.table_number),
        status: table.status,
      }
      : null,
    orders: await Promise.all(
      orders.map(serializeOrderWithItems)
    ),
    orderCount: totals.orderCount,
    subtotal: finalizedBill
      ? Number(finalizedBill.subtotal)
      : totals.subtotal,
    gst: finalizedBill
      ? Number(finalizedBill.gst_amount)
      : totals.gstAmount,
    total: finalizedBill
      ? Number(finalizedBill.total)
      : totals.total,
    bill: finalizedBill
      ? {
        id: finalizedBill.id,
        billNumber: finalizedBill.bill_number,
        status: finalizedBill.is_final ? 'FINALIZED' : 'OPEN',
        generatedAt: finalizedBill.created_at,
        paidAt:
          finalizedPayment?.status === 'SUCCESSFUL'
            ? finalizedPayment.verified_at
            : null,
        paymentStatus: finalizedPayment?.status ?? null,
      }
      : null,

    finalized: !!finalizedBill,
    canFinalize: !finalizedBill && orders.length > 0,
  };
}

// Customer: finalize all currently unbilled,
// non-cancelled orders into one bill.
async function finalizeBill(sessionId) {
  const session = await getSessionOrThrow(sessionId);

  const unbilled = await Order.listUnbilledBySession(sessionId);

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
        sessionId,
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
    session.table_id,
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
    bill.session_id
  );

  if (!session || session.restaurant_id !== restaurantId) {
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
