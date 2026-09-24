// Socket.IO emit helpers.
// Payloads must be plain, already-safe objects.

const { getIO } = require('./index');
const { SOCKET_EVENTS, ROOM } = require('./events');

function emitToKitchen(event, payload) {
  getIO().to(ROOM.kitchen()).emit(event, payload);
}

function emitToRestaurantKitchen(restaurantId, event, payload) {
  getIO()
    .to(ROOM.restaurantKitchen(restaurantId))
    .emit(event, payload);
}

function emitToOwner(event, payload) {
  getIO().to(ROOM.owner()).emit(event, payload);
}

function emitToTable(tableId, event, payload) {
  getIO().to(ROOM.table(tableId)).emit(event, payload);
}

function emitToSession(sessionToken, event, payload) {
  getIO().to(ROOM.session(sessionToken)).emit(event, payload);
}

function emitToAll(event, payload) {
  getIO().emit(event, payload);
}

function emitOrderStatusUpdate({
  tableId,
  restaurantId,
  orderId,
  orderNumber,
  status,
  sessionToken,
}) {
  const payload = {
    orderId,
    orderNumber,
    status,
    updatedAt: new Date().toISOString(),
  };

  // Legacy emissions for kitchen/table consumers.
  emitToTable(
    tableId,
    SOCKET_EVENTS.ORDER_STATUS,
    payload
  );

  emitToRestaurantKitchen(
    restaurantId,
    SOCKET_EVENTS.ORDER_STATUS,
    payload
  );

  // Active customer event contract: emit to the session room so the
  // customer frontend (useCustomerOrders) receives the same
  // ORDER_STATUS_CHANGED event that kitchen status changes emit.
  if (sessionToken) {
    emitToSession(sessionToken, SOCKET_EVENTS.ORDER_STATUS_CHANGED, {
      orderId,
      orderNumber,
      status,
      updatedAt: payload.updatedAt,
    });
  }
}

function emitNewOrder({ restaurantId, order }) {
  emitToRestaurantKitchen(
    restaurantId,
    SOCKET_EVENTS.NEW_ORDER,
    order
  );
}

module.exports = {
  emitToKitchen,
  emitToRestaurantKitchen,
  emitToOwner,
  emitToTable,
  emitToSession,
  emitToAll,
  emitOrderStatusUpdate,
  emitNewOrder,
};
