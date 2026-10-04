// Customer dining flow: QR/table context -> session -> menu -> secure order.
// Everything ownership-related is derived server-side from the validated
// sessionToken. The client is never trusted for prices, totals, statuses,
// restaurant/table ids, or history. Money is computed in integer paise so the
// 5% GST rounding matches the frontend (Math.round) exactly.

const { randomUUID } = require('node:crypto');
const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { GST_RATE_PCT, MAX_QTY_PER_ITEM } = require('../config/constants');
const { getTimingMeta } = require('../utils/orderTiming');
const { notifyNewOrder } = require('./kitchen.service');
const { SOCKET_EVENTS } = require('../sockets/events');
const { emitToKitchen, emitToOwner, emitToTable } = require('../sockets/emitters');

let cachedRestaurant = null;
async function getRestaurant() {
  if (!cachedRestaurant) {
    cachedRestaurant = await prisma.restaurant.findFirst();
    if (!cachedRestaurant) throw new AppError('Café is not configured.', 500);
  }
  return cachedRestaurant;
}

const toPaise = (decimal) => Math.round(Number(decimal) * 100);
const paiseToRupees = (paise) => paise / 100;

function makeOrderNumber() {
  const d = new Date();
  const ymd =
    String(d.getFullYear()).slice(2) +
    String(d.getMonth() + 1).padStart(2, '0') +
    String(d.getDate()).padStart(2, '0');
  return `ORD-${ymd}-${randomUUID().replace(/-/g, '').slice(0, 4).toUpperCase()}`;
}

// --- session helpers -------------------------------------------------------

function toSessionPayload(session) {
  return {
    sessionToken: session.sessionToken,
    status: session.status,
    table: session.table
      ? { id: session.table.id, tableNumber: session.table.tableNumber, status: session.table.status }
      : null,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
  };
}

async function resolveTable({ qrToken, tableNumber }) {
  const restaurant = await getRestaurant();
  const table = await prisma.table.findFirst({
    where: {
      restaurantId: restaurant.id,
      ...(qrToken ? { qrToken } : { tableNumber }),
    },
  });
  if (!table) throw new AppError('Table not found.', 404);
  return { restaurant, table };
}

async function startSession({ qrToken, tableNumber }) {
  const { table } = await resolveTable({ qrToken, tableNumber });

  // Atomic: create session and mark table OCCUPIED together.
  // If either fails, neither change persists.
  // Note: we must refetch the table after updating it — Prisma does not
  // refresh included relations after mutations inside a transaction, so
  // session.table would be stale and show AVAILABLE instead of OCCUPIED.
  const { session, isNew } = await prisma.$transaction(async (tx) => {
    const existing = await tx.diningSession.findFirst({
      where: { tableId: table.id, status: 'ACTIVE' },
      include: { table: true },
      orderBy: { startedAt: 'desc' },
    });
    if (existing) return { session: existing, isNew: false };

    const created = await tx.diningSession.create({
      data: {
        restaurantId: table.restaurantId,
        tableId: table.id,
        sessionToken: randomUUID(),
        status: 'ACTIVE',
      },
      include: { table: true },
    });

    await tx.table.update({
      where: { id: table.id },
      data: { status: 'OCCUPIED' },
    });

    // Refetch table so the returned session.table shows current OCCUPIED status
    const updatedTable = await tx.table.findUnique({ where: { id: table.id } });

    return { session: { ...created, table: updatedTable }, isNew: true };
  });

  // Emit table-status change after persistence — kitchen + owner staff
  // receive real-time updates so the dashboard reflects occupancy immediately.
  try {
    emitToKitchen(SOCKET_EVENTS.TABLE_STATUS_CHANGED, {
      tableId: table.id,
      tableNumber: table.tableNumber,
      status: 'OCCUPIED',
      diningSessionId: session.id,
    });
    emitToOwner(SOCKET_EVENTS.TABLE_STATUS_CHANGED, {
      tableId: table.id,
      tableNumber: table.tableNumber,
      status: 'OCCUPIED',
      diningSessionId: session.id,
    });
    emitToTable(table.id, SOCKET_EVENTS.TABLE_STATUS_CHANGED, {
      tableId: table.id,
      tableNumber: table.tableNumber,
      status: 'OCCUPIED',
      diningSessionId: session.id,
    });
  } catch (err) {
    console.error('[socket emit] table status changed (session start):', err.message);
  }

  return { created: isNew, session: toSessionPayload(session) };
}

async function requireSession(sessionToken) {
  const session = await prisma.diningSession.findUnique({
    where: { sessionToken },
    include: { table: true },
  });
  if (!session) throw new AppError('Invalid dining session.', 404);
  return session;
}

async function getSessionContext(sessionToken) {
  return toSessionPayload(await requireSession(sessionToken));
}

// --- menu -------------------------------------------------------------------

const menuItemSelect = {
  id: true,
  name: true,
  description: true,
  image: true,
  isVeg: true,
  sellingPrice: true,
  preparationTime: true,
  isAvailable: true,
  badge: true,
  // foodCost intentionally excluded — internal margin data, not customer-facing
};

async function getMenu({ categoryId }) {
  const restaurant = await getRestaurant();

  if (categoryId) {
    const category = await prisma.menuCategory.findFirst({
      where: { id: categoryId, restaurantId: restaurant.id, isActive: true },
    });
    if (!category) throw new AppError('Menu category not found.', 404);
  }

  const categories = await prisma.menuCategory.findMany({
    where: { restaurantId: restaurant.id, isActive: true, ...(categoryId ? { id: categoryId } : {}) },
    orderBy: { displayOrder: 'asc' },
    select: {
      id: true,
      name: true,
      description: true,
      displayOrder: true,
      items: { where: { isAvailable: true }, orderBy: { name: 'asc' }, select: menuItemSelect },
    },
  });

  return categories.map((c) => ({
    ...c,
    items: c.items.map((i) => ({ ...i, sellingPrice: Number(i.sellingPrice) })),
  }));
}

// --- orders ------------------------------------------------------------------

const customerOrderInclude = {
  table: { select: { tableNumber: true } },
  diningSession: { select: { sessionToken: true, status: true } },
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
  statusHistory: { select: { status: true, timestamp: true }, orderBy: { timestamp: 'asc' } },
};

// Customer-safe ticket: authoritative values, no staff-only fields
// (no allowedNext, no changedBy ids, no cost data).
function toCustomerOrder(order) {
  const timing = getTimingMeta(order);
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    queue: order.status === 'PREPARING' ? 'preparing' : order.status === 'READY' ? 'ready' : order.status === 'SERVED' ? 'served' : 'new',
    tableId: order.tableId,
    tableNumber: order.table ? order.table.tableNumber : null,
    diningSessionId: order.diningSessionId,
    diningSession: order.diningSession ? { id: order.diningSession.id, status: order.diningSession.status, startedAt: order.diningSession.startedAt } : null,
    statusHistory: (order.statusHistory || []).map(h => ({ status: h.status, timestamp: h.timestamp })),
    items: (order.items || []).map((i) => ({
      id: i.id,
      menuItemId: i.menuItem ? i.menuItem.id : null,
      name: i.menuItem ? i.menuItem.name : 'Unknown item',
      isVeg: i.menuItem ? i.menuItem.isVeg : null,
      quantity: i.quantity,
      unitPrice: Number(i.unitPrice),
      itemTotal: Number(i.itemTotal),
      notes: i.specialRequest,
    })),
    subtotal: Number(order.subtotal),
    gst: Number(order.gst),
    total: Number(order.total),
    specialRequests: order.specialRequests,
    createdAt: order.createdAt,
    placedAt: order.createdAt,
    updatedAt: order.updatedAt,
    estPrepMins:
      order.preparationTime != null
        ? order.preparationTime
        : Math.max(0, ...(order.items || []).map((i) => i.preparationTime ?? 0)) || null,
    delayState: timing.delayState,
  };
}

async function createOrder({ sessionToken, items }) {
  const session = await requireSession(sessionToken);
  if (session.status !== 'ACTIVE') {
    throw new AppError('This dining session is no longer active.', 409);
  }

  // Merge repeated lines for the same item (summed, still capped).
  const merged = new Map();
  for (const line of items) {
    const prev = merged.get(line.menuItemId) || { quantity: 0, notes: undefined };
    prev.quantity += line.quantity;
    if (prev.quantity > MAX_QTY_PER_ITEM) {
      throw new AppError(`Quantity for one item cannot exceed ${MAX_QTY_PER_ITEM}.`, 400);
    }
    if (line.notes && !prev.notes) prev.notes = line.notes;
    merged.set(line.menuItemId, prev);
  }

  // Every price comes from PostgreSQL; availability re-checked at order time.
  const menuItems = await prisma.menuItem.findMany({
    where: { id: { in: [...merged.keys()] }, restaurantId: session.restaurantId },
    include: { category: { select: { isActive: true } } },
  });
  const byId = new Map(menuItems.map((m) => [m.id, m]));

  const lines = [];
  let subtotalPaise = 0;
  for (const [menuItemId, line] of merged) {
    const menuItem = byId.get(menuItemId);
    if (!menuItem) throw new AppError('One or more menu items are invalid.', 400);
    if (!menuItem.isAvailable || !menuItem.category.isActive) {
      throw new AppError(`"${menuItem.name}" is currently unavailable.`, 409);
    }
    const unitPaise = toPaise(menuItem.sellingPrice);
    const linePaise = unitPaise * line.quantity;
    subtotalPaise += linePaise;
    lines.push({
      menuItemId,
      quantity: line.quantity,
      unitPrice: paiseToRupees(unitPaise),
      itemTotal: paiseToRupees(linePaise),
      specialRequest: line.notes,
      preparationTime: menuItem.preparationTime,
    });
  }

  // GST is rounded to the whole rupee, exactly like the frontend
  // (lib/cart.ts: cartTax = Math.round(subtotal * 0.05)) — the customer bill
  // page displays that math, so the backend must agree to the rupee.
  const gstPaise = Math.round((subtotalPaise / 100) * (GST_RATE_PCT / 100)) * 100;
  const totals = {
    subtotal: paiseToRupees(subtotalPaise),
    gst: paiseToRupees(gstPaise),
    total: paiseToRupees(subtotalPaise + gstPaise),
  };

  // Atomic: order + items + initial history; emit only after commit.
  let order = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      order = await prisma.$transaction(async (tx) => {
        const created = await tx.order.create({
          data: {
            restaurantId: session.restaurantId,
            tableId: session.tableId,
            diningSessionId: session.id,
            orderNumber: makeOrderNumber(),
            ...totals,
            status: 'ORDER_PLACED', // server-determined; customers set nothing else
            items: { create: lines },
            statusHistory: { create: [{ status: 'ORDER_PLACED', changedByUserId: null }] },
          },
          include: customerOrderInclude,
        });
        return created;
      });
      break;
    } catch (err) {
      if (err && err.code === 'P2002' && attempt < 2) continue; // orderNumber retry
      throw err;
    }
  }

  const ticket = toCustomerOrder(order);
  notifyNewOrder({
    id: ticket.id,
    orderNumber: ticket.orderNumber,
    tableId: ticket.tableId,
    tableNumber: ticket.tableNumber,
    diningSessionId: ticket.diningSessionId,
    status: ticket.status,
  });
  emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});
  return ticket;
}

async function listSessionOrders(sessionToken) {
  const session = await requireSession(sessionToken);
  const orders = await prisma.order.findMany({
    where: { diningSessionId: session.id },
    include: customerOrderInclude,
    orderBy: { createdAt: 'desc' },
  });
  return orders.map(toCustomerOrder);
}

async function getSessionOrder(sessionToken, orderId) {
  const session = await requireSession(sessionToken);
  const order = await prisma.order.findFirst({
    where: { id: orderId, diningSessionId: session.id },
    include: customerOrderInclude,
  });
  // One 404 whether the id is bogus or belongs to another session — no oracle.
  if (!order) throw new AppError('Order not found in this session.', 404);
  return toCustomerOrder(order);
}

// --- waiter requests -------------------------------------------------------
//
// Customer-facing waiter requests. The sessionToken in the body/query is the
// sole authority; restaurantId/tableId/status/timestamps are always derived
// from the verified DiningSession row. The customer cannot choose scope.

function toWaiterRequestPayload(req) {
  return {
    id: req.id,
    type: req.type,
    status: req.status,
    message: req.message,
    tableId: req.tableId,
    diningSessionId: req.diningSessionId,
    createdAt: req.createdAt,
    acknowledgedAt: req.acknowledgedAt,
    resolvedAt: req.resolvedAt,
  };
}

async function createWaiterRequest({ sessionToken, type, message }) {
  const session = await requireSession(sessionToken);
  if (session.status !== 'ACTIVE') {
    throw new AppError('This dining session is no longer active.', 409);
  }

  const created = await prisma.waiterRequest.create({
    data: {
      restaurantId: session.restaurantId,
      tableId: session.tableId,
      diningSessionId: session.id,
      type,
      message: message ? message.trim() : null,
      status: 'PENDING',
    },
  });

  // Emit AFTER persistence. We import lazily to avoid a require cycle
  // (kitchen.service already requires customer.service indirectly).
  const { notifyWaiterRequestCreated } = require('./kitchen.service');
  notifyWaiterRequestCreated({
    id: created.id,
    type: created.type,
    status: created.status,
    tableId: created.tableId,
    diningSessionId: created.diningSessionId,
  });

  return toWaiterRequestPayload(created);
}

async function listSessionWaiterRequests(sessionToken) {
  const session = await requireSession(sessionToken);
  const requests = await prisma.waiterRequest.findMany({
    where: { diningSessionId: session.id },
    orderBy: { createdAt: 'desc' },
  });
  return requests.map(toWaiterRequestPayload);
}

module.exports = {
  startSession,
  getSessionContext,
  getMenu,
  createOrder,
  listSessionOrders,
  getSessionOrder,
  createWaiterRequest,
  listSessionWaiterRequests,
};
