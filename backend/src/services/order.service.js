const Table = require('../models/Table');
const DiningSession = require('../models/DiningSession');
const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const OrderItem = require('../models/OrderItem');
const env = require('../config/env');
const { generateOrderNumber } = require('../utils/orderNumber');
const { notifyNewOrder } = require('./kitchen.service');

class AppError extends Error {
  constructor(message, statusCode, code, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function serializeOrder(o) {
  return {
    id: o.id,
    sessionId: o.diningSessionId,
    orderNumber: o.orderNumber,
    status: o.status,
    subtotal: Number(o.subtotal),
    gstAmount: Number(o.gst_amount),
    total: Number(o.total),
    specialNotes: o.special_notes,
    createdAt: o.created_at,
  };
}

function serializeItem(i) {
  return {
    id: i.id,
    menuItemId: i.menu_item_id,
    name: i.name,
    imageUrl: i.image_url,
    quantity: i.quantity,
    unitPrice: Number(i.unit_price),
    specialRequest: i.special_request,
  };
}

async function getOrCreateActiveSession(tableId) {
  const table = await Table.findById(tableId);

  if (!table) {
    throw new AppError(
      'Table not found',
      404,
      'TABLE_NOT_FOUND'
    );
  }

  let session = await DiningSession.findActiveByTable(tableId);

  if (!session) {
    session = await DiningSession.create({
      restaurantId: table.restaurant_id,
      tableId,
    });
  }

  return session;
}

async function createOrder({
  tableId,
  items,
  specialNotes,
}) {
  const session = await getOrCreateActiveSession(tableId);

  // Re-price and re-validate every line against the DB.
  const priced = [];

  for (const line of items) {
    const menuItem = await MenuItem.findById(line.menuItemId);

    if (!menuItem) {
      throw new AppError(
        'One or more items were not found',
        404,
        'MENU_ITEM_NOT_FOUND',
        {
          itemId: line.menuItemId,
        }
      );
    }

    if (!menuItem.is_available) {
      throw new AppError(
        'One or more items are no longer available',
        409,
        'ORDER_ITEM_UNAVAILABLE',
        {
          itemId: menuItem.id,
          name: menuItem.name,
        }
      );
    }

    priced.push({
      menuItemId: menuItem.id,
      quantity: line.quantity,
      unitPrice: Number(menuItem.price),
      specialRequest: line.specialRequest || null,
    });
  }

  const subtotal = round2(
    priced.reduce(
      (sum, i) => sum + i.unitPrice * i.quantity,
      0
    )
  );

  const gstAmount = round2(
    subtotal * env.GST_RATE
  );

  const total = round2(
    subtotal + gstAmount
  );

  let order;
  let attempts = 0;

  while (!order) {
    attempts++;

    try {
      order = await Order.createWithItems({
        sessionId: session.id,
        orderNumber: generateOrderNumber(),
        items: priced,
        subtotal,
        gstAmount,
        total,
        specialNotes,
      });
    } catch (err) {
      if (err.code === '23505' && attempts < 3) {
        continue;
      }

      throw err;
    }
  }

  const orderItems = await OrderItem.listByOrder(order.id);

  const serializedOrder = serializeOrder(order);
  const serializedItems = orderItems.map(serializeItem);

  const table = await Table.findById(session.tableId);
  const tableNumber = table ? table.tableNumber : null;

  // Notify kitchen through the same canonical contract used by customer.service.js.
  notifyNewOrder({
    id: serializedOrder.id,
    orderNumber: serializedOrder.orderNumber,
    tableId: session.tableId,
    tableNumber,
    diningSessionId: order.diningSessionId,
    status: order.status,
  });

  return {
    order: serializedOrder,
    items: serializedItems,
  };
}

async function getOrder(orderId) {
  const order = await Order.findById(orderId);

  if (!order) {
    throw new AppError(
      'Order not found',
      404,
      'ORDER_NOT_FOUND'
    );
  }

  const items = await OrderItem.listByOrder(orderId);

  return {
    order: serializeOrder(order),
    items: items.map(serializeItem),
  };
}

module.exports = {
  createOrder,
  getOrder,
  AppError,
};
