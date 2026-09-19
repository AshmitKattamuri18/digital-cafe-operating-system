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
// Update table status with session invariants
// ---------------------------------------------------------------------------

async function updateTableStatus(tableId, restaurantId, newStatus) {
  const table = await prisma.table.findUnique({
    where: { id: tableId, restaurantId },
    include: {
      diningSessions: {
        where: { status: 'ACTIVE' },
        take: 1,
      },
    },
  });

  if (!table) throw new AppError('Table not found.', 404);

  const activeSession = table.diningSessions[0];

  // Staff cannot manually fabricate occupancy — that must come from the
  // customer session creation flow.
  if (newStatus === 'OCCUPIED') {
    throw new AppError(
      'Cannot mark a table OCCUPIED manually. Use the customer QR/session flow to occupy a table.',
      409,
      { code: 'INVALID_STATUS_TRANSITION' }
    );
  }

  // Staff cannot release a table while an active dining session exists.
  if (newStatus === 'AVAILABLE' && activeSession) {
    throw new AppError(
      'Cannot release a table while an active dining session exists. Complete the session and payment first.',
      409,
      { code: 'ACTIVE_SESSION_EXISTS' }
    );
  }

  const updated = await prisma.table.update({
    where: { id: tableId },
    data: { status: newStatus },
  });

  // Emit after successful persistence — socket failure must never roll back
  // the DB write (same pattern as kitchen.service.js safeEmit).
  emitTableStatusChanged(updated.id, updated.tableNumber, newStatus, activeSession ? activeSession.id : null);

  return mapTableWithSession(updated);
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
  updateTableStatus,
};
