const tableService = require('../services/table.service');
const { successResponse } = require('../utils/apiResponse');

async function resolveTable(req, res, next) {
  try {
    const data = await tableService.resolveByQrToken(
      req.params.qrToken
    );

    return successResponse(res, {
      data,
      message: 'Table resolved',
    });
  } catch (err) {
    return next(err);
  }
}

async function getTableStatus(req, res, next) {
  try {
    const data = await tableService.getStatus(
      req.params.tableId
    );

    return successResponse(res, {
      data,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  resolveTable,
  getTableStatus,
};