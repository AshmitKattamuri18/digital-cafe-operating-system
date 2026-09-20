const sessionService = require('../services/session.service');
const { successResponse } = require('../utils/apiResponse');

async function getCurrent(req, res, next) {
  try {
    const data = await sessionService.getCurrentByTable(req.query.tableId);

    return successResponse(res, {
      data,
    });
  } catch (err) {
    if (err instanceof sessionService.AppError) {
      return res.status(err.statusCode).json({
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

async function getById(req, res, next) {
  try {
    const data = await sessionService.getById(req.params.id);

    return successResponse(res, {
      data,
    });
  } catch (err) {
    if (err instanceof sessionService.AppError) {
      return res.status(err.statusCode).json({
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

async function close(req, res, next) {
  try {
    const data = await sessionService.closeSession(req.params.id);

    return successResponse(
      res,
      {
        message: data.alreadyClosed
          ? 'Session already closed'
          : 'Session closed successfully',
        data,
      },
      200
    );
  } catch (err) {
    if (err instanceof sessionService.AppError) {
      return res.status(err.statusCode).json({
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
  getCurrent,
  getById,
  close,
};
