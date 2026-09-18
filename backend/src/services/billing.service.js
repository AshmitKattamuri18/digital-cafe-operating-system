// Billing business logic. Calculates running bills from authoritative DB data
// (OrderItem unitPrice snapshots) and finalizes them into Bill records.
// Client-supplied totals/prices/GST are never trusted — everything is
// recomputed server-side using the same paise-integer, 5%-GST convention
// as the customer ordering flow.

const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { GST_RATE_PCT } = require('../config/constants');
const { SOCKET_EVENTS } = require('../sockets/events');
const { emitToKitchen, emitToOwner, emitToSession } = require('../sockets/emitters');

// --- money helpers (paise integers) ---------------------------------------

const toPaise = (decimal) => Math.round(Number(decimal) * 100);
const paiseToRupees = (paise) => paise / 100;

function makeBillNumber() {
  const d = new Date();
  const ymd =
    String(d.getFullYear()).slice(2) +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `BILL-${ymd}-${rand}`;
}

// --- bill calculation (authoritative, from OrderItem snapshots) -----------
// Rule: Each order already has authoritative subtotal, GST, total computed
// at order time using MenuItem.sellingPrice snapshot (OrderItem.unitPrice).
// The running bill AGGREGATES these order totals — it does NOT recompute
// from current menu prices. This preserves historical pricing and ensures
// the running bill equals the sum of order totals exactly.
//
// Accepts an optional Prisma client (for use inside transactions).
// When called from finalizeBill, pass the transaction client `tx` so
// the order reads participate in the same transaction as the Bill creation
// and DiningSession update.

async function calculateBillFromSession(session, db = prisma) {
  const orders = await db.order.findMany({
    where: { diningSessionId: session.id },
    include: {
      items: {
        select: {
          id: true,
          quantity: true,
          unitPrice: true,
          itemTotal: true,
          specialRequest: true,
          menuItem: { select: { id: true, name: true, isVeg: true } },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  if (!orders.length) {
    throw new AppError('Cannot finalize a session with no orders.', 409, {
      code: 'SESSION_NO_ORDERS',
    });
  }

  // Aggregate from Order totals (which already used OrderItem snapshots).
  // Summing order.subtotal / order.gst / order.total is the correct approach
  // because each order's totals were computed authoritatively at order time.
  let subtotalPaise = 0;
  let gstPaise = 0;
  let totalPaise = 0;
  const orderSummaries = [];

  for (const order of orders) {
    const orderSubtotalPaise = toPaise(order.subtotal);
    const orderGstPaise = toPaise(order.gst);
    const orderTotalPaise = toPaise(order.total);

    subtotalPaise += orderSubtotalPaise;
    gstPaise += orderGstPaise;
    totalPaise += orderTotalPaise;

    const itemSummaries = order.items.map((item) => ({
      id: item.id,
      orderItemId: item.id,
      menuItemId: item.menuItem ? item.menuItem.id : null,
      name: item.menuItem ? item.menuItem.name : 'Unknown item',
      isVeg: item.menuItem ? item.menuItem.isVeg : null,
      quantity: item.quantity,
      unitPrice: paiseToRupees(toPaise(item.unitPrice)),
      itemTotal: paiseToRupees(toPaise(item.itemTotal)),
      notes: item.specialRequest ?? undefined,
    }));

    orderSummaries.push({
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      itemCount: order.items.length,
      subtotal: paiseToRupees(orderSubtotalPaise),
      gst: paiseToRupees(orderGstPaise),
      total: paiseToRupees(orderTotalPaise),
      items: itemSummaries,
    });
  }

  // The aggregated totals must match the sum of order totals exactly.
  // We use the summed paise values, not a recomputation from subtotal.
  return {
    orders: orderSummaries,
    orderCount: orders.length,
    subtotal: paiseToRupees(subtotalPaise),
    gst: paiseToRupees(gstPaise),
    total: paiseToRupees(totalPaise),
  };
}

// --- running bill ----------------------------------------------------------
// Returns the running bill (unfinalized) or the finalized bill if it exists.
// The response clearly indicates whether the session is active and whether
// a final bill exists.

async function getRunningBill(sessionToken) {
  const session = await prisma.diningSession.findUnique({
    where: { sessionToken },
    include: {
      table: { select: { id: true, tableNumber: true, status: true } },
      orders: {
        include: {
          items: {
            select: {
              id: true,
              quantity: true,
              unitPrice: true,
              itemTotal: true,
              specialRequest: true,
              menuItem: { select: { id: true, name: true, isVeg: true } },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!session) {
    throw new AppError('Invalid dining session.', 404);
  }

  const calc = await calculateBillFromSession(session);

  // Check if already finalized
  const existingBill = await prisma.bill.findFirst({
    where: { diningSessionId: session.id },
    select: { id: true, billNumber: true, status: true, generatedAt: true, paidAt: true },
  });

  const isFinalized = !!existingBill;

  return {
    sessionToken: session.sessionToken,
    sessionStatus: session.status,
    table: session.table ? { id: session.table.id, tableNumber: session.table.tableNumber, status: session.table.status } : null,
    orders: calc.orders,
    orderCount: calc.orderCount,
    subtotal: calc.subtotal,
    gst: calc.gst,
    total: calc.total,
    bill: existingBill
      ? {
          id: existingBill.id,
          billNumber: existingBill.billNumber,
          status: existingBill.status,
          generatedAt: existingBill.generatedAt,
          paidAt: existingBill.paidAt,
        }
      : null,
    finalized: isFinalized,
    canFinalize: !isFinalized && session.status === 'ACTIVE' && calc.orders.length > 0,
  };
}

// --- finalize --------------------------------------------------------------
// Creates the authoritative Bill record and transitions the DiningSession
// to COMPLETED in a single transaction. Does NOT release the table.
// Table release happens after payment verification (separate module).

async function finalizeBill(sessionToken, user) {
  // Use a transaction with a unique constraint on Bill.diningSessionId
  // to ensure atomic, concurrency-safe finalization.

  try {
    const result = await prisma.$transaction(async (tx) => {
      // Re-read session inside transaction for safety
      const session = await tx.diningSession.findUnique({
        where: { sessionToken },
        include: {
          table: { select: { id: true, tableNumber: true, status: true } },
          orders: {
            where: {},
            include: {
              items: {
                select: {
                  id: true,
                  quantity: true,
                  unitPrice: true,
                  itemTotal: true,
                  menuItem: { select: { id: true, name: true } },
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (!session) {
        throw new AppError('Invalid dining session.', 404);
      }

      if (session.status !== 'ACTIVE') {
        throw new AppError(
          `Cannot finalize a ${session.status} session.`,
          409,
          { code: 'SESSION_NOT_ACTIVE' }
        );
      }

      if (!session.orders || session.orders.length === 0) {
        throw new AppError('Cannot finalize a session with no orders.', 409, {
          code: 'SESSION_NO_ORDERS',
        });
      }

      // Calculate from OrderItem snapshots using the transaction client
      const calc = await calculateBillFromSession(session, tx);

      // Create bill + update session atomically.
      // The unique constraint on Bill.diningSessionId will prevent
      // duplicate finalization if two requests hit this simultaneously.
      const bill = await tx.bill.create({
        data: {
          restaurantId: session.restaurantId,
          tableId: session.tableId,
          diningSessionId: session.id,
          billNumber: makeBillNumber(),
          subtotal: calc.subtotal,
          gst: calc.gst,
          total: calc.total,
          status: 'UNPAID',
        },
      });

      // Transition session to COMPLETED (finalized for checkout)
      // Do NOT release the table — that happens after payment.
      await tx.diningSession.update({
        where: { id: session.id },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });

      // Return the created bill and orders for the response
      return { bill, orders: calc.orders, orderCount: calc.orderCount };
    });

    // The transaction returns the created bill, but we need to fetch it with table relation
    // for the response payload. Re-query to get the table.
    const billWithTable = await prisma.bill.findUnique({
      where: { id: result.bill.id },
      include: { table: { select: { tableNumber: true } } },
    });
    
    const bill = billWithTable;
    const orders = result.orders;
    const orderCount = result.orderCount;
    // Emit after commit — never let socket failure roll back DB.
    const payload = {
      billId: bill.id,
      billNumber: bill.billNumber,
      diningSessionId: bill.diningSessionId,
      sessionToken: sessionToken,
      tableNumber: bill.table ? bill.table.tableNumber : null,
      subtotal: bill.subtotal,
      gst: bill.gst,
      total: bill.total,
      orderCount: orderCount,
      status: bill.status,
      sessionStatus: 'COMPLETED',
      generatedAt: bill.generatedAt,
    };

    try {
      emitToSession(sessionToken, SOCKET_EVENTS.BILL_FINALIZED, payload);
      emitToKitchen(SOCKET_EVENTS.BILL_FINALIZED, payload);
      emitToOwner(SOCKET_EVENTS.BILL_FINALIZED, payload);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('[socket emit] billing:', err.message);
    }

    return {
      id: bill.id,
      billNumber: bill.billNumber,
      subtotal: bill.subtotal,
      gst: bill.gst,
      total: bill.total,
      status: bill.status,
      generatedAt: bill.generatedAt,
      orderCount: orderCount,
      orders: orders,
    };
  } catch (err) {
    // Handle unique constraint violation (duplicate bill)
    if (err && err.code === 'P2002' && err.meta?.target?.includes('diningSessionId')) {
      throw new AppError('A bill already exists for this session.', 409, {
        code: 'BILL_ALREADY_EXISTS',
      });
    }
    throw err;
  }
}

// --- staff: get bill by id -------------------------------------------------

async function getBillById({ restaurantId, billId }) {
  const bill = await prisma.bill.findFirst({
    where: { id: billId, restaurantId },
    include: {
      diningSession: {
        include: {
          orders: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              subtotal: true,
              gst: true,
              total: true,
              createdAt: true,
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      },
      table: { select: { tableNumber: true } },
    },
  });

  if (!bill) throw new AppError('Bill not found.', 404);
  return bill;
}

module.exports = {
  getRunningBill,
  finalizeBill,
  getBillById,
  calculateBillFromSession,
  makeBillNumber,
};