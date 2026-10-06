const receiptService = require('../services/receipt.service');
const { successResponse } = require('../utils/apiResponse');

async function getPaidReceipt(req, res) {
  const result = await receiptService.getPaidReceipt(
    req.params.paymentId
  );

  return successResponse(
    res,
    {
      message: 'Paid receipt',
      ...result,
    },
    200
  );
}

module.exports = {
  getPaidReceipt,
};
