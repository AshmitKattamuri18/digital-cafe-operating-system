const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { SOCKET_EVENTS } = require('../sockets/events');
const { emitToKitchen, emitToOwner, emitToTable } = require('../sockets/emitters');

// ---------------------------------------------------------------------------
// List all tables for a restaurant with active session context
// ---------------------------------------------------------------------------

async function listTables(restaurantId, filters = {}) {
  const where = { restaurantId };
  if (filters.status) where.status = filters.status;

  const tables = await prisma.table.findMany({
    where,
    include: {
      diningSessions: {
        where: { status: 'ACTIVE' },
        orderBy: { startedAt: 'desc' },
        take: 1,
        include: {
          orders: { select: { id: true, total: true } },
        },
      },
    },
    orderBy: { tableNumber: 'asc' },
  });

  return tables.map(mapTableWithSession);
}

// ---------------------------------------------------------------------------
// Single table by ID (staff scope)
// ---------------------------------------------------------------------------

async function getTableById(tableId, restaurantId) {
  const table = await prisma.table.findFirst({
    where: { id: tableId, restaurantId },
    include: {
      diningSessions: {
        where: { status: 'ACTIVE' },
        orderBy: { startedAt: 'desc' },
        take: 1,
        include: {
          orders: { select: { id: true, total: true } },
        },
      },
    },
  });

  if (!table) throw new AppError('Table not found.', 404);
  return mapTableWithSession(table);
}



// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mapTableWithSession(table) {
  const activeSession = (table.diningSessions || [])[0] || null;
  return {
    id: table.id,
    tableNumber: table.tableNumber,
    status: table.status,
    qrToken: table.qrToken,
    activeSession: activeSession
      ? {
        id: activeSession.id,
        startedAt: activeSession.startedAt,
        orderCount: activeSession.orders.length,
        currentTotal: activeSession.orders.reduce(
          (sum, o) => sum + Number(o.total),
          0
        ),
      }
      : null,
  };
}

function emitTableStatusChanged(tableId, tableNumber, status, diningSessionId) {
  const payload = {
    tableId,
    tableNumber,
    status,
    diningSessionId: diningSessionId || null,
  };

  try { emitToKitchen(SOCKET_EVENTS.TABLE_STATUS_CHANGED, payload); } catch (e) { console.error('[socket emit] table status changed:', e.message); }
  try { emitToOwner(SOCKET_EVENTS.TABLE_STATUS_CHANGED, payload); } catch (e) { console.error('[socket emit] table status changed:', e.message); }
  try { emitToTable(tableId, SOCKET_EVENTS.TABLE_STATUS_CHANGED, payload); } catch (e) { console.error('[socket emit] table status changed:', e.message); }
}

module.exports = {
  listTables,
  getTableById,
};
