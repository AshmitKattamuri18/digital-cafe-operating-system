// QR Management HTTP layer — thin, delegates to qr.service.js.

const qrService = require('../services/qr.service');
const { successResponse } = require('../utils/apiResponse');
const { emitToOwner } = require('../sockets/emitters');
const { SOCKET_EVENTS } = require('../sockets/events');

async function listTableQrs(req, res) {
  const tables = await qrService.listTableQrs({ restaurantId: req.user.restaurantId });
  return successResponse(res, { tables });
}

async function getTableQr(req, res) {
  const table = await qrService.getTableQr({
    restaurantId: req.user.restaurantId,
    tableId: req.params.id,
  });
  return successResponse(res, { table });
}

async function regenerateTableQr(req, res) {
  const table = await qrService.regenerateTableQr({
    restaurantId: req.user.restaurantId,
    tableId: req.params.id,
  });
  // Minimal owner-room notification. The qrToken is NEVER placed in the
  // socket payload (sockets are public to owner sockets and we don't want
  // tokens broadcast unnecessarily).
  emitToOwner(SOCKET_EVENTS.QR_REGENERATED, {
    tableId: table.tableId,
    tableNumber: table.tableNumber,
  });
  return successResponse(res, { table });
}

module.exports = { listTableQrs, getTableQr, regenerateTableQr };
