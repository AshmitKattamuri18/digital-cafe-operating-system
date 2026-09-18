// Owner dashboard read-only service. All values are server-derived from the
// authoritative database — client-supplied totals, ownership, or status are
// never trusted. restaurantId is always sourced from req.user, never from the
// request body/query.

const { Prisma } = require('@prisma/client');
const prisma = require('../config/db');
const AppError = require('../utils/AppError');

// --- helpers -----------------------------------------------------------

const toNumber = (decimal) => (decimal == null ? null : Number(decimal));

// Parse comma-separated filter values, validate against allowed set.
function parseFilterCsv(value, allowed, label) {
  if (!value) return null;
  const values = String(value)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const unknown = values.filter((v) => !allowed.includes(v));
  if (unknown.length) {
    throw new AppError(`Invalid ${label}: ${unknown.join(', ')}`, 400);
  }
  return values;
}

// --- restaurant scope ---------------------------------------------------
// Single-café: always derive restaurantId from the authenticated user.

function toOwnerBill(bill, payment) {
  return {
    id: bill.id,
    billNumber: bill.billNumber,
    tableId: bill.tableId,
    tableNumber: bill.table ? bill.table.tableNumber : null,
    diningSessionId: bill.diningSessionId,
    subtotal: toNumber(bill.subtotal),
    gst: toNumber(bill.gst),
    total: toNumber(bill.total),
    status: bill.status,
    generatedAt: bill.generatedAt,
    paidAt: bill.paidAt,
    payment: payment
      ? {
          id: payment.id,
          amount: toNumber(payment.amount),
          method: payment.method,
          status: payment.status,
          completedAt: payment.completedAt,
        }
      : null,
  };
}

function toOwnerSession(session) {
  return {
    id: session.id,
    tableId: session.tableId,
    tableNumber: session.table ? session.table.tableNumber : null,
    status: session.status,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    orderCount: session._count?.orders ?? 0,
    runningTotal: session.orders?.length
      ? toNumber(
          session.orders.reduce((sum, o) => sum.plus(o.total), new Prisma.Decimal(0))
        )
      : null,
    billStatus: session.bills?.[0]?.status ?? null,
    billTotal: session.bills?.length
      ? toNumber(session.bills[0].total)
      : null,
  };
}

function toOwnerOrder(order) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    tableId: order.tableId,
    tableNumber: order.table ? order.table.tableNumber : null,
    diningSessionId: order.diningSessionId,
    status: order.status,
    subtotal: toNumber(order.subtotal),
    gst: toNumber(order.gst),
    total: toNumber(order.total),
    itemCount: order._count?.items ?? order.items?.length ?? 0,
    items: order.items
      ? order.items.map((i) => ({
          id: i.id,
          name: i.menuItem ? i.menuItem.name : 'Unknown',
          quantity: i.quantity,
          unitPrice: toNumber(i.unitPrice),
          itemTotal: toNumber(i.itemTotal),
        }))
      : undefined,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

// --- dashboard overview --------------------------------------------------

async function getDashboard({ restaurantId }) {
  const [tableCount, tableGroups, activeSessionCount, activeOrderCount, orderStatusGroups, billGroups] =
    await Promise.all([
      // Table counts
      prisma.table.count({ where: { restaurantId } }),
      prisma.table.groupBy({
        by: ['status'],
        where: { restaurantId },
        _count: { status: true },
      }),

      // Active sessions
      prisma.diningSession.count({
        where: { restaurantId, status: 'ACTIVE' },
      }),

      // Active orders (not yet served/paid)
      prisma.order.count({
        where: { restaurantId, status: { notIn: ['SERVED', 'PAID'] } },
      }),

      // Orders grouped by status
      prisma.order.groupBy({
        by: ['status'],
        where: { restaurantId },
        _count: { status: true },
      }),

      // Bills grouped by status
      prisma.bill.groupBy({
        by: ['status'],
        where: { restaurantId },
        _count: { status: true },
      }),
    ]);

  // Derive outstanding amount: sum of UNPAID + PAYMENT_PENDING bill totals
  const outstandingBills = await prisma.bill.aggregate({
    where: { restaurantId, status: { in: ['UNPAID', 'PAYMENT_PENDING'] } },
    _sum: { total: true },
  });

  // Build table status counts
  const tableStatusCounts = {};
  for (const g of tableGroups) {
    tableStatusCounts[g.status] = g._count.status;
  }

  return {
    tables: {
      total: tableCount,
      available: tableStatusCounts.AVAILABLE ?? 0,
      occupied: tableStatusCounts.OCCUPIED ?? 0,
      ordering: tableStatusCounts.ORDERING ?? 0,
      preparing: tableStatusCounts.PREPARING ?? 0,
      ready: tableStatusCounts.READY ?? 0,
      paymentPending: tableStatusCounts.PAYMENT_PENDING ?? 0,
      paid: tableStatusCounts.PAID ?? 0,
    },
    activeSessions: activeSessionCount,
    activeOrders: activeOrderCount,
    ordersByStatus: Object.fromEntries(orderStatusGroups.map((g) => [g.status, g._count.status])),
    billsByStatus: Object.fromEntries(billGroups.map((g) => [g.status, g._count.status])),
    outstandingAmount: toNumber(outstandingBills._sum.total) ?? 0,
  };
}

// --- table overview ----------------------------------------------------

async function listTables({ restaurantId }) {
  const tables = await prisma.table.findMany({
    where: { restaurantId },
    orderBy: { tableNumber: 'asc' },
    include: {
      diningSessions: {
        where: { status: 'ACTIVE' },
        orderBy: { startedAt: 'desc' },
        take: 1,
        select: {
          id: true,
          startedAt: true,
          _count: { select: { orders: true } },
          bills: {
            orderBy: { generatedAt: 'desc' },
            take: 1,
            select: { id: true, status: true, total: true },
          },
        },
      },
    },
  });

  return tables.map((t) => {
    const activeSession = t.diningSessions[0] ?? null;
    const latestBill = activeSession?.bills?.[0] ?? null;
    return {
      id: t.id,
      tableNumber: t.tableNumber,
      status: t.status,
      activeSession: activeSession
        ? {
            id: activeSession.id,
            startedAt: activeSession.startedAt,
            orderCount: activeSession._count.orders,
            billStatus: latestBill?.status ?? null,
            billTotal: latestBill ? toNumber(latestBill.total) : null,
          }
        : null,
    };
  });
}

// --- active dining sessions ---------------------------------------------

async function listSessions({ restaurantId, statusCsv }) {
  const statuses = parseFilterCsv(statusCsv, ['ACTIVE', 'COMPLETED', 'CANCELLED'], 'session status');
  const sessions = await prisma.diningSession.findMany({
    where: { restaurantId, ...(statuses ? { status: { in: statuses } } : {}) },
    orderBy: { startedAt: 'desc' },
    include: {
      table: { select: { tableNumber: true } },
      _count: { select: { orders: true } },
      orders: {
        select: { total: true },
      },
      bills: {
        orderBy: { generatedAt: 'desc' },
        take: 1,
        select: { id: true, status: true, total: true },
      },
    },
  });

  return sessions.map(toOwnerSession);
}

// --- order overview ----------------------------------------------------

async function listOrders({ restaurantId, statusCsv, tableNumber, sessionId }) {
  const statuses = parseFilterCsv(statusCsv, [
    'ORDER_PLACED',
    'KITCHEN_RECEIVED',
    'PREPARING',
    'READY',
    'SERVED',
    'PAID',
  ], 'order status');

  // Build where clause
  const where = { restaurantId };
  if (statuses) where.status = { in: statuses };
  if (sessionId) where.diningSessionId = sessionId;
  if (tableNumber) where.table = { tableNumber };

  const orders = await prisma.order.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    include: {
      table: { select: { tableNumber: true } },
      _count: { select: { items: true } },
      items: {
        select: {
          id: true,
          quantity: true,
          unitPrice: true,
          itemTotal: true,
          menuItem: { select: { name: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  return orders.map(toOwnerOrder);
}

// --- bill / payment overview --------------------------------------------

async function listBills({ restaurantId, statusCsv, sessionId }) {
  const statuses = parseFilterCsv(statusCsv, ['UNPAID', 'PAYMENT_PENDING', 'PAID', 'CANCELLED'], 'bill status');

  const where = { restaurantId };
  if (statuses) where.status = { in: statuses };
  if (sessionId) where.diningSessionId = sessionId;

  const bills = await prisma.bill.findMany({
    where,
    orderBy: { generatedAt: 'desc' },
    include: {
      table: { select: { tableNumber: true } },
      payments: {
        orderBy: { initiatedAt: 'desc' },
        take: 1,
        select: { id: true, amount: true, method: true, status: true, completedAt: true },
      },
    },
  });

  return bills.map((b) => toOwnerBill(b, b.payments[0] ?? null));
}

module.exports = {
  getDashboard,
  listTables,
  listSessions,
  listOrders,
  listBills,
};
