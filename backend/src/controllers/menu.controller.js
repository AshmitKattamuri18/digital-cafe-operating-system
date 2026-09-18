const menuService = require('../services/menu.service');

const { successResponse } = require('../utils/apiResponse');

async function listMenu(req, res, next) {
  try {
    const {
      restaurantId,
      categoryId,
      isVeg,
      search,
      minPrice,
      maxPrice,
    } = req.query;

    const filters = {
      categoryId,
      isVeg,
      search,
      minPrice,
      maxPrice,
    };

    const data = await menuService.listMenu(restaurantId, filters);

    return successResponse(res, {
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function listCategories(req, res, next) {
  try {
    const { restaurantId } = req.query;

    const data = await menuService.listCategories(restaurantId);

    return successResponse(res, {
      data,
    });
  } catch (err) {
    return next(err);
  }
}

async function getItem(req, res, next) {
  try {
    const data = await menuService.getItemDetail(req.params.id);

    return successResponse(res, {
      data,
    });
  } catch (err) {
    if (err instanceof menuService.NotFoundError) {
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

async function getItemAvailability(req, res, next) {
  try {
    const data = await menuService.checkAvailability(req.params.id);

    return successResponse(res, {
      data,
    });
  } catch (err) {
    if (err instanceof menuService.NotFoundError) {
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
  listMenu,
  listCategories,
  getItem,
  getItemAvailability,
};
