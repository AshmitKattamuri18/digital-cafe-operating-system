// Billing HTTP layer — thin, delegates to billing.service.js.
// Customer endpoints use the sessionToken as the credential (same
// pattern as /api/customer). Staff endpoints reuse JWT + role.

const billingService = require('../services/billing.service');
const { successResponse } = require('../utils/ApiResponse');

// --- customer: running bill ------------------------------------------------

async function getRunningBill(req, res) {
  const bill = await billingService.getRunningBill(req.params.sessionToken);
  return successResponse(res, { message: 'Running bill', bill }, 200);
}

// --- customer: finalize ----------------------------------------------------

async function finalizeBill(req, res) {
  const bill = await billingService.finalizeBill(req.params.sessionToken, null);
  return successResponse(res, { message: 'Bill finalized', bill }, 201);
}

// --- staff: get bill by id -------------------------------------------------

async function getBill(req, res) {
  const bill = await billingService.getBillById({
    restaurantId: req.user.restaurantId,
    billId: req.params.id,
  });
  return successResponse(res, { message: 'Bill details', bill });
}

module.exports = { getRunningBill, finalizeBill, getBill };
