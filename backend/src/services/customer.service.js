const { randomUUID } = require('crypto');

const { query } = require('../config/database');
const AppError = require('../utils/AppError');
const {
  GST_RATE_PCT,
  MAX_QTY_PER_ITEM,
} = require('../config/constants');
const { getTimingMeta } = require('../utils/orderTiming');
const { OrderStatus, TableStatus } = require('../utils/enums');

const Restaurant = require('../models/Restaurant');
const Table = require('../models/Table');
const DiningSession = require('../models/DiningSession');
const MenuCategory = require('../models/MenuCategory');
const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const OrderItem = require('../models/OrderItem');
const OrderStatusHistory = require('../models/OrderStatusHistory');
const Bill = require('../models/Bill');
const Payment = require('../models/Payment');

const { notifyNewOrder } = require('./kitchen.service');

let cachedRestaurant = null;

async function getRestaurant() {
  if (cachedRestaurant) return cachedRestaurant;

  const restaurant = await Restaurant.findFirst();

  if (!restaurant) {
    throw new AppError('Restaurant not found.', 404);
  }

  cachedRestaurant = restaurant;
  return restaurant;
}

function toNumber(value) {
  if (value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function toSessionPayload(session, table) {
  return {
    id: session.id,
    sessionToken: session.id,
    status: session.is_active ? 'ACTIVE' : 'CLOSED',
    table: {
      id: table.id,
      tableNumber: table.table_number,
      status: table.status,
    },
    startedAt: session.opened_at,
    completedAt: session.closed_at,
  };
}

async function resolveTable({ qrToken, tableNumber }) {
  const restaurant = await getRestaurant();

  if (qrToken) {
    const table = await Table.findByQrToken(qrToken);

    if (!table || table.restaurant_id !== restaurant.id) {
      throw new AppError('Invalid QR code.', 404);
    }

    return table;
  }

  if (tableNumber != null) {
    const tables = await Table.listByRestaurant(restaurant.id);

    const table = tables.find(
      (item) => Number(item.table_number) === Number(tableNumber)
    );

    if (!table) {
      throw new AppError('Table not found.', 404);
    }

    return table;
  }

  throw new AppError('qrToken or tableNumber is required.', 400);
}

async function listAvailableTables() {
  const restaurant = await getRestaurant();
  const tables = await Table.listByRestaurant(restaurant.id);

  return tables
    .filter((table) => String(table.status).toUpperCase() === 'AVAILABLE')
    .map((table) => ({
      tableNumber: table.table_number,
      status: table.status,
    }));
}

async function startSession({ qrToken, tableNumber }) {
  const restaurant = await getRestaurant();
  const table = await resolveTable({ qrToken, tableNumber });

  if (table.restaurant_id !== restaurant.id) {
    throw new AppError('Table does not belong to this restaurant.', 403);
  }

  const existing = await DiningSession.findActiveByTable(table.id);

  if (existing) {
    const currentTable = await Table.findById(table.id);

    return {
      created: false,
      session: toSessionPayload(existing, currentTable || table),
    };
  }

  const session = await DiningSession.create({
    restaurantId: restaurant.id,
    tableId: table.id,
  });

  try {
    await Table.updateStatus(table.id, TableStatus.OCCUPIED);
  } catch (error) {
    // Best-effort cleanup if table status update fails.
    try {
      await DiningSession.close(session.id);
    } catch (_) {
      // Ignore cleanup error and preserve the original failure.
    }
    throw error;
  }

  const updatedTable = await Table.findById(table.id);

  const payload = {
    tableId: table.id,
    tableNumber: table.table_number,
    status: TableStatus.OCCUPIED,
    diningSessionId: session.id,
  };

  try {
    const { emitToKitchen, emitToOwner, emitToTable } = require('../sockets/emitters');
    const { SOCKET_EVENTS } = require('../sockets/events');

    emitToKitchen(SOCKET_EVENTS.TABLE_STATUS_CHANGED, payload);
    emitToOwner(SOCKET_EVENTS.TABLE_STATUS_CHANGED, payload);
    emitToTable(table.id, SOCKET_EVENTS.TABLE_STATUS_CHANGED, payload);
  } catch (_) {
    // Socket notification must not break session creation.
  }

  return {
    created: true,
    session: toSessionPayload(
      await DiningSession.findById(session.id),
      updatedTable || table
    ),
  };
}

async function requireSession(sessionToken) {
  if (!sessionToken || typeof sessionToken !== 'string') {
    throw new AppError('sessionToken is required.', 400);
  }

  const session = await DiningSession.findById(sessionToken);

  if (!session || session.is_active !== true) {
    throw new AppError('Dining session is no longer active.', 404);
  }

  const table = await Table.findById(session.table_id);

  if (!table) {
    throw new AppError('Dining session table not found.', 404);
  }

  return { session, table };
}

async function getSessionContext(sessionToken) {
  const { session, table } = await requireSession(sessionToken);

  return toSessionPayload(session, table);
}

async function getMenu({ categoryId }) {
  const restaurant = await getRestaurant();

  const categories = await MenuCategory.listByRestaurant(restaurant.id);

  if (categoryId) {
    const exists = categories.some((category) => category.id === categoryId);

    if (!exists) {
      throw new AppError('Menu category not found.', 404);
    }
  }

  const items = await MenuItem.listByRestaurant(
    restaurant.id,
    categoryId ? { categoryId } : {}
  );

  const categoryMap = new Map();

  for (const category of categories) {
    if (categoryId && category.id !== categoryId) continue;

    categoryMap.set(category.id, {
      id: category.id,
      name: category.name,
      description: null,
      displayOrder: category.sort_order,
      items: [],
    });
  }

  for (const item of items) {
    if (!categoryMap.has(item.category_id)) continue;

    categoryMap.get(item.category_id).items.push({
      id: item.id,
      name: item.name,
      description: item.description,
      image: item.image_url,
      isVeg: item.is_veg,
      sellingPrice: toNumber(item.price),
      preparationTime: item.prep_time_minutes,
      isAvailable: item.is_available,
      badge: item.badge,
    });
  }

  return Array.from(categoryMap.values()).filter(
    (category) => category.items.length > 0
  );
}

function buildOrderPayload(order, session, table, items, statusHistory) {
  const mappedItems = items.map((item) => ({
    id: item.id,
    menuItemId: item.menu_item_id,
    name: item.name,
    quantity: Number(item.quantity),
    unitPrice: toNumber(item.unit_price),
    itemTotal: Number(item.quantity) * Number(item.unit_price),
    specialRequest: item.special_request,
    menuItem: {
      id: item.menu_item_id,
      name: item.name,
      isVeg: item.is_veg,
    },
    preparationTime: item.prep_time_minutes ?? null,
  }));

  const mappedHistory = statusHistory.map((history) => ({
    status: history.status,
    timestamp: history.changed_at,
  }));

  const timingOrder = {
    status: order.status,
    statusHistory: mappedHistory,
    items: mappedItems,
    preparationTime: null,
  };

  const timing = getTimingMeta(timingOrder);

  return {
    id: order.id,
    orderNumber: order.order_number,
    status: order.status,
    queue: order.status === OrderStatus.ORDER_PLACED ? 'new' : order.status.toLowerCase(),
    tableId: table.id,
    tableNumber: table.table_number,
    diningSessionId: session.id,
    diningSession: {
      id: session.id,
      status: session.is_active ? 'ACTIVE' : 'CLOSED',
      startedAt: session.opened_at,
      completedAt: session.closed_at,
    },
    statusHistory: mappedHistory,
    items: mappedItems,
    subtotal: toNumber(order.subtotal),
    gst: toNumber(order.gst_amount),
    total: toNumber(order.total),
    specialRequests: order.special_notes,
    createdAt: order.created_at,
    updatedAt: null,
    prepStartedAt: timing.prepStartedAt,
    elapsedPrepMins: timing.elapsedPrepMins,
    estPrepMins: timing.estPrepMins,
    delayState: timing.delayState,
  };
}

async function loadOrderPayload(order, session, table) {
  const [items, statusHistory] = await Promise.all([
    OrderItem.listByOrder(order.id),
    OrderStatusHistory.listByOrder(order.id),
  ]);

  return buildOrderPayload(order, session, table, items, statusHistory);
}

async function createOrder({ sessionToken, items }) {
  const { session, table } = await requireSession(sessionToken);

  if (!session.is_active) {
    throw new AppError('Dining session is closed.', 409);
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new AppError('At least one item is required.', 400);
  }

  const merged = new Map();

  for (const item of items) {
    const menuItemId = item.menuItemId || item.id;
    const quantity = Number(item.quantity);

    if (!menuItemId || !Number.isInteger(quantity) || quantity <= 0) {
      throw new AppError('Invalid order item.', 400);
    }

    const existing = merged.get(menuItemId);

    const nextQuantity = (existing ? existing.quantity : 0) + quantity;

    if (nextQuantity > MAX_QTY_PER_ITEM) {
      throw new AppError(
        `Maximum quantity per item is ${MAX_QTY_PER_ITEM}.`,
        400
      );
    }

    merged.set(menuItemId, {
      menuItemId,
      quantity: nextQuantity,
      specialRequest:
        existing?.specialRequest ||
        item.specialRequest ||
        item.special_request ||
        null,
    });
  }

  const orderItems = [];

  for (const item of merged.values()) {
    const menuItem = await MenuItem.findById(item.menuItemId);

    if (!menuItem || menuItem.restaurant_id !== session.restaurant_id) {
      throw new AppError(`Menu item ${item.menuItemId} not found.`, 404);
    }

    if (!menuItem.is_available) {
      throw new AppError(
        `${menuItem.name} is currently unavailable.`,
        409
      );
    }

    orderItems.push({
      menuItemId: menuItem.id,
      quantity: item.quantity,
      unitPrice: Number(menuItem.price),
      specialRequest: item.specialRequest,
    });
  }

  const subtotal = orderItems.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );

  const gstAmount =
    Math.round((subtotal * (Number(GST_RATE_PCT) / 100)) * 100) / 100;

  const total = subtotal + gstAmount;

  const orderNumber = `ORD-${new Date()
    .toISOString()
    .slice(2, 10)
    .replace(/-/g, '')}-${randomUUID().slice(0, 4).toUpperCase()}`;

  const order = await Order.createWithItems({
    sessionId: session.id,
    orderNumber,
    items: orderItems,
    subtotal,
    gstAmount,
    total,
    specialNotes:
      orderItems
        .map((item) => item.specialRequest)
        .filter(Boolean)
        .join(' | ') || null,
  });

  const freshSession = await DiningSession.findById(session.id);
  const ticket = await loadOrderPayload(order, freshSession, table);

  try {
    notifyNewOrder(ticket);
  } catch (_) {
    // Socket delivery must not make a successfully-created order fail.
  }

  return ticket;
}

async function listSessionOrders(sessionToken) {
  const { session, table } = await requireSession(sessionToken);

  const orders = await Order.listBySession(session.id);

  const bills = await Bill.listBySession(session.id);
  const finalizedBill = bills.find((bill) => bill.is_final === true);

  const payments = finalizedBill
    ? await Payment.findByBillId(finalizedBill.id)
    : [];

  const payment = payments[0] ?? null;

  const billing = finalizedBill
    ? {
      status:
        payment?.status === 'SUCCESSFUL'
          ? 'PAID'
          : 'FINALIZED',
      paymentStatus: payment?.status ?? null,
      billId: finalizedBill.id,
      billNumber: finalizedBill.bill_number,
      paidAt:
        payment?.status === 'SUCCESSFUL'
          ? payment.verified_at
          : null,
    }
    : null;

  const orderPayloads = await Promise.all(
    orders.map((order) => loadOrderPayload(order, session, table))
  );

  return {
    orders: orderPayloads,
    billing,
  };
}

async function getSessionOrder(sessionToken, orderId) {
  const { session, table } = await requireSession(sessionToken);

  const order = await Order.findById(orderId);

  if (!order || order.session_id !== session.id) {
    throw new AppError('Order not found.', 404);
  }

  return loadOrderPayload(order, session, table);
}

// ---------------------------------------------------------------------------
// Waiter requests
// ---------------------------------------------------------------------------
// The real waiter_requests table is scoped by table_id rather than
// dining_session_id. We therefore scope customer requests through the
// verified session's table_id.

function toWaiterRequestPayload(request, table, session) {
  return {
    id: request.id,
    type: request.type,
    status: request.status,
    message: null,
    tableId: request.table_id,
    tableNumber: table.table_number,
    diningSessionId: session.id,
    createdAt: request.created_at,
    acknowledgedAt: null,
    resolvedAt: request.resolved_at,
  };
}

async function createWaiterRequest({ sessionToken, type }) {
  const { session, table } = await requireSession(sessionToken);

  if (!session.is_active) {
    throw new AppError('Dining session is closed.', 409);
  }

  const allowedTypes = ['WAITER', 'PAYMENT_ASSISTANCE'];

  if (!allowedTypes.includes(type)) {
    throw new AppError('Invalid waiter request type.', 400);
  }

  const { rows } = await query(
    `INSERT INTO waiter_requests (table_id, type, status)
     VALUES ($1, $2, 'PENDING')
     RETURNING *`,
    [table.id, type]
  );

  const request = rows[0];
  const payload = toWaiterRequestPayload(request, table, session);

  try {
    const { notifyWaiterRequestCreated } = require('./kitchen.service');

    notifyWaiterRequestCreated(payload);
  } catch (_) {
    // Socket notification must not make persistence fail.
  }

  return payload;
}

async function listSessionWaiterRequests(sessionToken) {
  const { session, table } = await requireSession(sessionToken);

  const { rows } = await query(
    `SELECT *
     FROM waiter_requests
     WHERE table_id = $1
     ORDER BY created_at DESC`,
    [table.id]
  );

  return rows.map((request) =>
    toWaiterRequestPayload(request, table, session)
  );
}

module.exports = {
  listAvailableTables,
  startSession,
  getSessionContext,
  getMenu,
  createOrder,
  listSessionOrders,
  getSessionOrder,
  createWaiterRequest,
  listSessionWaiterRequests,
};
