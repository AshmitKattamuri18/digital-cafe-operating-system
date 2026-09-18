const tableService = require('../services/table.service');

const { successResponse } = require('../utils/apiResponse');

async function resolveTable(req, res, next) {
  try {
    const data = await tableService.resolveByQrToken(req.params.qrToken);

    return successResponse(
      res,
      {
        message: 'Table resolved',
        data,
      },
      200
    );
  } catch (err) {
    if (err instanceof tableService.NotFoundError) {
      return res.status(404).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
        },
      });
    }

    return next(err);
  }
}

async function getTableStatus(req, res, next) {
  try {
    const data = await tableService.getStatus(req.params.qrToken);

    return successResponse(
      res,
      {
        data,
      },
      200
    );
  } catch (err) {
    if (err instanceof tableService.NotFoundError) {
      return res.status(404).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
        },
      });
    }

    return next(err);
  }
}

module.exports = {
  resolveTable,
  getTableStatus,
}
