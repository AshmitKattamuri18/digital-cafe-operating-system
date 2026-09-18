const orderService = require('../services/order.service');
const { successResponse } = require('../utils/apiResponse');

async function createOrder(req, res, next) {
  try {
    const { tableId, items, specialNotes } = req.body;

    const data = await orderService.createOrder({
      tableId,
      items,
      specialNotes,
    });

    return successResponse(res, {
      data,
      message: 'Order created successfully',
    }, 201);
  } catch (err) {
    if (err instanceof orderService.AppError) {
      return res.status(err.statusCode).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
    }

    return next(err);
  }
}

async function getOrder(req, res, next) {
  try {
    const data = await orderService.getOrder(req.params.id);

    return successResponse(res, {
      data,
    });
  } catch (err) {
    if (err instanceof orderService.AppError) {
      return res.status(err.statusCode).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
    }

    return next(err);
  }
}

module.exports = {
  createOrder,
  getOrder,
};
