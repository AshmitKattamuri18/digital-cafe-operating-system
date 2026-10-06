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
  dining_sessions: {
    select: {
      id: true,
      is_active: true,
      opened_at: true,
      closed_at: true,
      table_id: true,
      tables: {
        select: {
          id: true,
          table_number: true,
        },
      },
    },
  },

  order_items: {
    select: {
      id: true,
      quantity: true,
      unit_price: true,
      special_request: true,
      menu_items: {
        select: {
          id: true,
          name: true,
          is_veg: true,
          prep_time_minutes: true,
        },
      },
    },
  },

  order_status_history: {
    select: {
      status: true,
      changed_at: true,
      changed_by: true,
    },
    orderBy: {
      changed_at: 'asc',
    },
  },
};

function toNumber(decimal) {
  return decimal == null ? null : Number(decimal);
}

// Kitchen-ticket presenter: money as numbers, UI helpers attached, no secrets.
function toKitchenTicket(order) {
  const session = order.dining_sessions;
  const table = session?.tables;

  return {
    id: order.id,
    orderNumber: order.order_number,
    status: order.status,
    queue: queueOf(order.status),
    allowedNext: KITCHEN_TRANSITIONS[order.status] || [],

    tableId: session?.table_id || null,
    tableNumber: table?.table_number ?? null,

    diningSessionId: order.session_id,

    diningSession: session
      ? {
        id: session.id,
        isActive: session.is_active,
        openedAt: session.opened_at,
        closedAt: session.closed_at,
      }
      : null,

    items: (order.order_items || []).map((item) => ({
      id: item.id,
      menuItemId: item.menu_items?.id || null,
      name: item.menu_items?.name || 'Unknown item',
      isVeg: item.menu_items?.is_veg ?? null,
      quantity: item.quantity,
      unitPrice: toNumber(item.unit_price),

      // The current DB has no stored itemTotal column.
      itemTotal: toNumber(item.unit_price) * item.quantity,

      specialRequest: item.special_request,
      preparationTime: item.menu_items?.prep_time_minutes ?? null,
    })),

    subtotal: toNumber(order.subtotal),
    gst: toNumber(order.gst_amount),
    total: toNumber(order.total),

    specialRequests: order.special_notes,
    createdAt: order.created_at,

    // The live orders table has no updated_at column.
    updatedAt: null,

    ...getTimingMeta({
      ...order,
      createdAt: order.created_at,
      status: order.status,
    }),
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
    statuses = parseStatusCsv(
      statusCsv,
      Object.keys(KITCHEN_TRANSITIONS),
      'order status'
    );
  } else if (queue && queue !== 'all' && queue !== 'delayed') {
    statuses = QUEUE_TO_STATUSES[queue];
  } else if (!queue || queue === 'delayed') {
    statuses = ACTIVE_STATUSES;
  }

  const orders = await prisma.orders.findMany({
    where: {
      dining_sessions: {
        restaurant_id: restaurantId,
      },
      ...(statuses ? { status: { in: statuses } } : {}),
    },

    include: orderInclude,

    orderBy: {
      created_at: 'asc',
    },
  });

  let tickets = orders.map(toKitchenTicket);

  if (queue === 'delayed') {
    tickets = tickets.filter((ticket) => ticket.delayState === 'delayed');
  }

  return tickets;
}

async function getOrder({ restaurantId, orderId }) {
  const order = await prisma.orders.findFirst({
    where: {
      id: orderId,
      dining_sessions: {
        restaurant_id: restaurantId,
      },
    },

    include: orderInclude,
  });

  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  return toKitchenTicket(order);
}

async function changeOrderStatus({
  restaurantId,
  orderId,
  newStatus,
  user,
}) {
  const order = await prisma.orders.findFirst({
    where: {
      id: orderId,
      dining_sessions: {
        restaurant_id: restaurantId,
      },
    },
  });

  if (!order) {
    throw new AppError('Order not found.', 404);
  }

  const allowed = KITCHEN_TRANSITIONS[order.status] || [];

  if (!allowed.includes(newStatus)) {
    throw new AppError(
      `Invalid transition: ${order.status} -> ${newStatus}. Allowed: ${allowed.join(', ') || 'none'
      }.`,
      409
    );
  }

  await prisma.$transaction([
    prisma.orders.update({
      where: {
        id: order.id,
      },
      data: {
        status: newStatus,
      },
    }),

    prisma.order_status_history.create({
      data: {
        order_id: order.id,
        status: newStatus,
        changed_by: user.id,
      },
    }),
  ]);

  const ticket = await getOrder({
    restaurantId,
    orderId,
  });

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

    emitToKitchen(
      SOCKET_EVENTS.ORDER_STATUS_CHANGED,
      payload
    );

    if (ticket.tableId) {
      emitToTable(
        ticket.tableId,
        SOCKET_EVENTS.ORDER_STATUS_CHANGED,
        payload
      );
    }

    if (ticket.diningSession) {
      emitToSession(
        ticket.diningSession.id,
        SOCKET_EVENTS.ORDER_STATUS_CHANGED,
        payload
      );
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
