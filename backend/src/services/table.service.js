const Table = require('../models/Table');
const Restaurant = require('../models/Restaurant');
const DiningSession = require('../models/DiningSession');

class NotFoundError extends Error {
  constructor(message, code) {
    super(message);
    this.statusCode = 404;
    this.code = code;
  }
}

// What the customer's app needs the instant they scan a table's QR code:
// which table, which restaurant, and whether they're joining an existing
// session (someone already ordered at this table) or starting a fresh one.
async function resolveByQrToken(qrToken) {
  const table = await Table.findByQrToken(qrToken);
  if (!table) throw new NotFoundError('No table found for this QR code', 'TABLE_NOT_FOUND');

  const restaurant = await Restaurant.findById(table.restaurant_id);
  const activeSession = await DiningSession.findActiveByTable(table.id);

  return {
    table: {
      id: table.id,
      tableNumber: table.table_number,
      status: table.status,
    },
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
    },
    activeSession: activeSession
      ? { id: activeSession.id, openedAt: activeSession.opened_at }
      : null,
  };
}

async function getStatus(qrToken) {
  const table = await Table.findByQrToken(qrToken);
  if (!table) throw new NotFoundError('No table found for this QR code', 'TABLE_NOT_FOUND');
  return { tableNumber: table.table_number, status: table.status };
}

module.exports = { resolveByQrToken, getStatus, NotFoundError };
