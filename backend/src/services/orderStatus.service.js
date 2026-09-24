const Order = require('../models/Order');
const OrderStatusHistory = require('../models/OrderStatusHistory');
const DiningSession = require('../models/DiningSession');
const { OrderStatus } = require('../utils/enums');
const {
  emitOrderStatusUpdate,
} = require('../sockets/emitters');

class AppError extends Error {
  constructor(message, statusCode, code, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const TRANSITIONS = {
  [OrderStatus.ORDER_PLACED]: [
    OrderStatus.KITCHEN_RECEIVED,
    OrderStatus.CANCELLED,
  ],

  [OrderStatus.KITCHEN_RECEIVED]: [
    OrderStatus.PREPARING,
  ],

  [OrderStatus.PREPARING]: [
    OrderStatus.READY,
  ],

  [OrderStatus.READY]: [
    OrderStatus.SERVED,
  ],

  [OrderStatus.SERVED]: [],

  [OrderStatus.CANCELLED]: [],
};

function canTransition(from, to) {
  return (TRANSITIONS[from] || []).includes(to);
}

async function advanceStatus(
  orderId,
  newStatus,
  changedBy = null
) {
  const order = await Order.findById(orderId);

  if (!order) {
    throw new AppError(
      'Order not found',
      404,
      'ORDER_NOT_FOUND'
    );
  }

  if (!canTransition(order.status, newStatus)) {
    throw new AppError(
      `Cannot move order from ${order.status} to ${newStatus}`,
      409,
      'INVALID_STATUS_TRANSITION',
      {
        from: order.status,
        to: newStatus,
      }
    );
  }

  const updated = await Order.updateStatus(
    orderId,
    newStatus
  );

  await OrderStatusHistory.create(
    orderId,
    newStatus,
    changedBy
  );

  // Phase 8:
  // Find the session so we know both the table room and
  // restaurant kitchen room that should receive the event,
  // plus the customer session room for the active event contract.
  const session = await DiningSession.findById(
    order.diningSessionId
  );

  if (session) {
    emitOrderStatusUpdate({
      tableId: session.tableId,
      restaurantId: session.restaurantId,
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: updated.status,
      sessionToken: session.sessionToken,
    });
  }

  return updated;
}

async function getStatusWithHistory(orderId) {
  const order = await Order.findById(orderId);

  if (!order) {
    throw new AppError(
      'Order not found',
      404,
      'ORDER_NOT_FOUND'
    );
  }

  const history =
    await OrderStatusHistory.listByOrder(orderId);

  return {
    orderId: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    history: history.map((item) => ({
      status: item.status,
      timestamp: item.timestamp,
    })),
  };
}

module.exports = {
  TRANSITIONS,
  canTransition,
  advanceStatus,
  getStatusWithHistory,
  AppError,
};
