
const orderService = require('../services/order.service');
const { emitToOwner } = require('../sockets/emitters');
const { SOCKET_EVENTS } = require('../sockets/events');
const orderStatusService = require('../services/orderStatus.service');

const { OrderStatus } = require('../utils/enums');
const { successResponse } = require('../utils/apiResponse');

async function createOrder(req, res, next) {
  try {
    const {
      tableId,
      items,
      specialNotes,
    } = req.body;

    const data = await orderService.createOrder({
      tableId,
      items,
      specialNotes,
    });

    emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});

    return successResponse(
      res,
      {
        data,
        message: 'Order created successfully',
      },
      201
    );
  } catch (err) {
    if (err instanceof orderService.AppError) {
      return res.status(err.statusCode).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details
            ? { details: err.details }
            : {}),
        },
      });
    }

    return next(err);
  }
}

async function getOrder(req, res, next) {
  try {
    const data = await orderService.getOrder(
      req.params.id
    );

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
          ...(err.details
            ? { details: err.details }
            : {}),
        },
      });
    }

    return next(err);
  }
}

/*
 * Customer polls this endpoint to track the order.
 *
 * Returns:
 * - current status
 * - complete status history
 * - timestamps for each status
 */
async function getStatus(req, res, next) {
  try {
    const data =
      await orderStatusService.getStatusWithHistory(
        req.params.id
      );

    return successResponse(res, {
      data,
    });
  } catch (err) {
    if (err instanceof orderStatusService.AppError) {
      return res.status(err.statusCode).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details
            ? { details: err.details }
            : {}),
        },
      });
    }

    return next(err);
  }
}

/*
 * Customer can cancel only while the order is
 * still ORDER_PLACED.
 */
async function cancelOrder(req, res, next) {
  try {
    const updated =
      await orderStatusService.advanceStatus(
        req.params.id,
        OrderStatus.CANCELLED,
        null
      );

    return successResponse(res, {
      data: {
        id: updated.id,
        status: updated.status,
      },
      message: 'Order cancelled',
    });
    emitToOwner(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, {});
  } catch (err) {
    if (err instanceof orderStatusService.AppError) {
      return res.status(err.statusCode).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details
            ? { details: err.details }
            : {}),
        },
      });
    }

    return next(err);
  }
}

module.exports = {
  createOrder,
  getOrder,
  getStatus,
  cancelOrder,
};