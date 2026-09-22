// Billing HTTP layer — delegates to billing.service.js.

const billingService = require('../services/billing.service');
const { successResponse } = require('../utils/apiResponse');
const { emitToOwner } = require('../sockets/emitters');
const { SOCKET_EVENTS } = require('../sockets/events');

// Customer: running bill
async function getRunningBill(req, res) {
  const bill = await billingService.getRunningBill(
    req.params.sessionToken
  );

  return successResponse(
    res,
    {
      message: 'Running bill',
      bill,
    },
    200
  );
}

// Customer: finalize bill
async function finalizeBill(req, res) {
  const bill = await billingService.finalizeBill(
    req.params.sessionToken
  );

  emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});

  return successResponse(
    res,
    {
      message: 'Bill finalized',
      bill,
    },
    201
  );
}

// Staff: get bill by ID
async function getBill(req, res) {
  const bill = await billingService.getBillById({
    restaurantId: req.user.restaurantId,
    billId: req.params.id,
  });

  return successResponse(
    res,
    {
      message: 'Bill details',
      bill,
    }
  );
}

module.exports = {
  getRunningBill,
  finalizeBill,
  getBill,
};
