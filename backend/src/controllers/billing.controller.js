// Billing HTTP layer — delegates to billing.service.js.

const billingService = require('../services/billing.service');
const { successResponse } = require('../utils/apiResponse');
const { emitToOwner, emitToSession } = require('../sockets/emitters');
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

  // Realtime: notify the customer session that the bill has been finalized.
  // The frontend useCustomerBill hook listens on bill:finalized and refreshes
  // the running bill automatically. This complements the explicit refetch
  // already performed by the checkout page after finalize.
  emitToSession(
    req.params.sessionToken,
    SOCKET_EVENTS.BILL_FINALIZED,
    { sessionToken: req.params.sessionToken }
  );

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
