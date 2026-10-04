// Kitchen business logic. Every query is scoped to the caller's restaurantId
// (single café today — no tenant switching, just a safety scope).
// Clients can NEVER set prices, totals, ownership, history or payment state:
// this service only reads those from the database.

const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { getTimingMeta } = require('../utils/orderTiming');
const { SOCKET_EVENTS } = require('../sockets/events');
const { emitToKitchen, emitToOwner, emitToTable, emitToSession } = require('../sockets/emitters');

// Server-side transition map — the ONLY legal kitchen moves.
// PAID is owned by the payment flow; SERVED/PAID are terminal for kitchen.
const KITCHEN_TRANSITIONS = {
  ORDER_PLACED: ['KITCHEN_RECEIVED', 'PREPARING'],
  KITCHEN_RECEIVED: ['PREPARING'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
  SERVED: [],
  PAID: [],
};

// UI queue buckets (matches the kitchen screen's tabs).
const QUEUE_TO_STATUSES = {
  new: ['ORDER_PLACED', 'KITCHEN_RECEIVED'],
  preparing: ['PREPARING'],
  ready: ['READY'],
  served: ['SERVED'],
};

const ACTIVE_STATUSES = ['ORDER_PLACED', 'KITCHEN_RECEIVED', 'PREPARING', 'READY'];

const orderInclude = {
  table: { select: { tableNumber: true } },
  diningSession: { select: { id: true, sessionToken: true, status: true, startedAt: true } },
  items: {
    select: {
      id: true,
      quantity: true,
      unitPrice: true,
      itemTotal: true,
      specialRequest: true,
      preparationTime: true,
      menuItem: { select: { id: true, name: true, isVeg: true } },
    },
  },
  statusHistory: {
    select: { status: true, timestamp: true, changedByUserId: true },
    orderBy: { timestamp: 'asc' },
  },
};

function toNumber(decimal) {
  return decimal == null ? null : Number(decimal);
}

// Kitchen-ticket presenter: money as numbers, UI helpers attached, no secrets.
function toKitchenTicket(order) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    queue: queueOf(order.status),
    allowedNext: KITCHEN_TRANSITIONS[order.status] || [],
    tableId: order.tableId,
    tableNumber: order.table ? order.table.tableNumber : null,
    diningSessionId: order.diningSessionId,
    diningSession: order.diningSession
      ? {
          id: order.diningSession.id,
          sessionToken: order.diningSession.sessionToken,
          status: order.diningSession.status,
          startedAt: order.diningSession.startedAt,
        }
      : null,
    items: (order.items || []).map((i) => ({
      id: i.id,
      menuItemId: i.menuItem ? i.menuItem.id : null,
      name: i.menuItem ? i.menuItem.name : 'Unknown item',
      isVeg: i.menuItem ? i.menuItem.isVeg : null,
      quantity: i.quantity,
      unitPrice: toNumber(i.unitPrice),
      itemTotal: toNumber(i.itemTotal),
      specialRequest: i.specialRequest,
      preparationTime: i.preparationTime,
    })),
    subtotal: toNumber(order.subtotal),
    gst: toNumber(order.gst),
    total: toNumber(order.total),
    specialRequests: order.specialRequests,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    ...getTimingMeta(order),
  };
}

function queueOf(status) {
  if (status === 'PREPARING') return 'preparing';
  if (status === 'READY') return 'ready';
  if (status === 'SERVED') return 'served';
  return 'new';
}

function parseStatusCsv(csv, allowed, label) {
  const values = String(csv)
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const unknown = values.filter((v) => !allowed.includes(v));
  if (unknown.length) {
    throw new AppError(`Invalid ${label}: ${unknown.join(', ')}.`, 400);
  }
  return values;
}

async function listOrders({ restaurantId, statusCsv, queue }) {
  let statuses = null;
  if (statusCsv) {
    statuses = parseStatusCsv(statusCsv, Object.keys(KITCHEN_TRANSITIONS), 'order status');
  } else if (queue && queue !== 'all' && queue !== 'delayed') {
    statuses = QUEUE_TO_STATUSES[queue];
  } else if (!queue || queue === 'delayed') {
    statuses = ACTIVE_STATUSES; // default kitchen screen: active work only
  }

  const orders = await prisma.order.findMany({
    where: { restaurantId, ...(statuses ? { status: { in: statuses } } : {}) },
    include: orderInclude,
    orderBy: { createdAt: 'asc' }, // oldest first — urgency surfaces naturally
  });

  let tickets = orders.map(toKitchenTicket);
  if (queue === 'delayed') {
    tickets = tickets.filter((t) => t.delayState === 'delayed');
  }
  return tickets;
}

async function getOrder({ restaurantId, orderId }) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, restaurantId },
    include: orderInclude,
  });
  if (!order) throw new AppError('Order not found.', 404);
  return toKitchenTicket(order);
}

async function changeOrderStatus({ restaurantId, orderId, newStatus, user }) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, restaurantId },
  });
  if (!order) throw new AppError('Order not found.', 404);

  const allowed = KITCHEN_TRANSITIONS[order.status] || [];
  if (!allowed.includes(newStatus)) {
    throw new AppError(
      `Invalid transition: ${order.status} -> ${newStatus}. Allowed: ${allowed.join(', ') || 'none'}.`,
      409
    );
  }

  // Atomic: status update + audit row succeed or fail together.
  await prisma.$transaction([
    prisma.order.update({ where: { id: order.id }, data: { status: newStatus } }),
    prisma.orderStatusHistory.create({
      data: { orderId: order.id, status: newStatus, changedByUserId: user.id },
    }),
  ]);

  const ticket = await getOrder({ restaurantId, orderId });

  // Distribute the result; never let a socket failure roll back the DB write.
  safeEmit(() => {
    const payload = {
      orderId: ticket.id,
      orderNumber: ticket.orderNumber,
      tableId: ticket.tableId,
      tableNumber: ticket.tableNumber,
      diningSessionId: ticket.diningSessionId,
      status: ticket.status,
      queue: ticket.queue,
      updatedAt: ticket.updatedAt,
    };
    emitToKitchen(SOCKET_EVENTS.ORDER_STATUS_CHANGED, payload);
    emitToTable(ticket.tableId, SOCKET_EVENTS.ORDER_STATUS_CHANGED, payload);
    if (ticket.diningSession) {
      emitToSession(ticket.diningSession.sessionToken, SOCKET_EVENTS.ORDER_STATUS_CHANGED, payload);
    }
  });
  emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});

  return ticket;
}

function safeEmit(fn) {
  try {
    fn();
  } catch (err) {
    // eslint-disable-next-line no-console
    console.error('[socket emit]', err.message);
  }
}

// Called by the future customer-ordering flow AFTER it persists an order.
// Kitchen module never creates orders itself — DB stays the source of truth.
function notifyNewOrder(ticket) {
  safeEmit(() => {
    const payload = {
      orderId: ticket.id || ticket.orderId,
      orderNumber: ticket.orderNumber,
      tableId: ticket.tableId,
      tableNumber: ticket.tableNumber,
      diningSessionId: ticket.diningSessionId,
      status: ticket.status || 'ORDER_PLACED',
      queue: 'new',
    };
    emitToKitchen(SOCKET_EVENTS.NEW_ORDER, payload);
    if (ticket.tableId) emitToTable(ticket.tableId, SOCKET_EVENTS.NEW_ORDER, payload);
  });
}

const REQUEST_DEFAULT_STATUSES = ['PENDING', 'ACKNOWLEDGED'];

async function listRequests({ restaurantId, statusCsv }) {
  const statuses = statusCsv
    ? parseStatusCsv(statusCsv, ['PENDING', 'ACKNOWLEDGED', 'RESOLVED', 'CANCELLED'], 'request status')
    : REQUEST_DEFAULT_STATUSES;

  const requests = await prisma.waiterRequest.findMany({
    where: { restaurantId, status: { in: statuses } },
    include: {
      table: { select: { tableNumber: true } },
      diningSession: { select: { id: true, sessionToken: true, status: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  return requests.map((r) => ({
    id: r.id,
    type: r.type,
    status: r.status,
    message: r.message,
    tableId: r.tableId,
    tableNumber: r.table ? r.table.tableNumber : null,
    diningSessionId: r.diningSessionId,
    diningSession: r.diningSession
      ? { id: r.diningSession.id, sessionToken: r.diningSession.sessionToken, status: r.diningSession.status }
      : null,
    createdAt: r.createdAt,
    acknowledgedAt: r.acknowledgedAt,
    resolvedAt: r.resolvedAt,
  }));
}

async function updateRequest({ restaurantId, requestId, action }) {
  const req = await prisma.waiterRequest.findFirst({
    where: { id: requestId, restaurantId },
    include: { table: { select: { tableNumber: true } } },
  });
  if (!req) throw new AppError('Waiter request not found.', 404);

  let data = null;
  if (action === 'acknowledge') {
    if (req.status !== 'PENDING') {
      throw new AppError(`Cannot acknowledge a request in ${req.status} state.`, 409);
    }
    data = { status: 'ACKNOWLEDGED', acknowledgedAt: new Date() };
  } else {
    // resolve
    if (req.status !== 'PENDING' && req.status !== 'ACKNOWLEDGED') {
      throw new AppError(`Cannot resolve a request in ${req.status} state.`, 409);
    }
    data = { status: 'RESOLVED', resolvedAt: new Date() };
  }

  const updated = await prisma.waiterRequest.update({ where: { id: req.id }, data });

  safeEmit(() => {
    const payload = {
      requestId: updated.id,
      type: updated.type,
      status: updated.status,
      tableId: updated.tableId,
      tableNumber: req.table ? req.table.tableNumber : null,
      diningSessionId: updated.diningSessionId,
    };
    emitToKitchen(SOCKET_EVENTS.WAITER_REQUEST_UPDATED, payload);
    emitToTable(updated.tableId, SOCKET_EVENTS.WAITER_REQUEST_UPDATED, payload);
  });

  return {
    id: updated.id,
    type: updated.type,
    status: updated.status,
    message: updated.message,
    tableId: updated.tableId,
    tableNumber: req.table ? req.table.tableNumber : null,
    diningSessionId: updated.diningSessionId,
    createdAt: updated.createdAt,
    acknowledgedAt: updated.acknowledgedAt,
    resolvedAt: updated.resolvedAt,
  };
}

// Called by the future customer flow after it persists a waiter request.
function notifyWaiterRequestCreated(info) {
  safeEmit(() => {
    emitToKitchen(SOCKET_EVENTS.WAITER_REQUEST_CREATED, info);
    if (info && info.tableId) emitToTable(info.tableId, SOCKET_EVENTS.WAITER_REQUEST_CREATED, info);
  });
}

module.exports = {
  KITCHEN_TRANSITIONS,
  QUEUE_TO_STATUSES,
  listOrders,
  getOrder,
  changeOrderStatus,
  notifyNewOrder,
  listRequests,
  updateRequest,
  notifyWaiterRequestCreated,
};
