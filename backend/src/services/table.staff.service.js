const AppError = require('../utils/AppError');
const Table = require('../models/Table');
const DiningSession = require('../models/DiningSession');

const { SOCKET_EVENTS } = require('../sockets/events');
const {
  emitToKitchen,
  emitToOwner,
  emitToTable,
} = require('../sockets/emitters');

// ---------------------------------------------------------------------------
// List all tables for a restaurant with active session context
// ---------------------------------------------------------------------------

async function listTables(restaurantId, filters = {}) {
  const tables = await Table.listByRestaurant(restaurantId);

  const filteredTables = filters.status
    ? tables.filter(
        (table) =>
          String(table.status).toUpperCase() ===
          String(filters.status).toUpperCase()
      )
    : tables;

  const result = await Promise.all(
    filteredTables.map(async (table) => {
      const activeSession = await DiningSession.findActiveByTable(table.id);

      if (!activeSession) {
        return mapTableWithSession(table, null, []);
      }

      const orders = await DiningSession.listOrders(activeSession.id);

      return mapTableWithSession(table, activeSession, orders);
    })
  );

  return result;
}

// ---------------------------------------------------------------------------
// Single table by ID (staff scope)
// ---------------------------------------------------------------------------

async function getTableById(tableId, restaurantId) {
  const table = await Table.findById(tableId);

  if (!table || table.restaurant_id !== restaurantId) {
    throw new AppError('Table not found.', 404);
  }

  const activeSession = await DiningSession.findActiveByTable(table.id);
  const orders = activeSession
    ? await DiningSession.listOrders(activeSession.id)
    : [];

  return mapTableWithSession(table, activeSession, orders);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mapTableWithSession(table, activeSession, orders) {
  return {
    id: table.id,
    tableNumber: table.table_number,
    status: table.status,
    qrToken: table.qr_token,
    activeSession: activeSession
      ? {
          id: activeSession.id,
          startedAt: activeSession.opened_at,
          orderCount: orders.length,
          currentTotal: orders.reduce(
            (sum, order) => sum + Number(order.total || 0),
            0
          ),
        }
      : null,
  };
}

function emitTableStatusChanged(
  tableId,
  tableNumber,
  status,
  diningSessionId
) {
  const payload = {
    tableId,
    tableNumber,
    status,
    diningSessionId: diningSessionId || null,
  };

  try {
    emitToKitchen(SOCKET_EVENTS.TABLE_STATUS_CHANGED, payload);
  } catch (e) {
    console.error(
      '[socket emit] table status changed:',
      e.message
    );
  }

  try {
    emitToOwner(SOCKET_EVENTS.TABLE_STATUS_CHANGED, payload);
  } catch (e) {
    console.error(
      '[socket emit] table status changed:',
      e.message
    );
  }

  try {
    emitToTable(
      tableId,
      SOCKET_EVENTS.TABLE_STATUS_CHANGED,
      payload
    );
  } catch (e) {
    console.error(
      '[socket emit] table status changed:',
      e.message
    );
  }
}

module.exports = {
  listTables,
  getTableById,
};
