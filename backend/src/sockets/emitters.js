// Emit helpers for future controllers/services. Payloads must be plain,
// already-safe objects — NEVER include passwordHash, tokens or secrets.
// Example: emitToKitchen(SOCKET_EVENTS.NEW_ORDER, { orderId, tableNumber }).

const { getIO } = require('./index');
const { ROOM } = require('./events');

function emitToKitchen(event, payload) {
  getIO().to(ROOM.kitchen()).emit(event, payload);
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

module.exports = { emitToKitchen, emitToOwner, emitToTable, emitToSession, emitToAll };
