const menuService = require('../services/menu.service');
const { successResponse } = require('../utils/apiResponse');
const { emitToOwner } = require('../sockets/emitters');
const { SOCKET_EVENTS } = require('../sockets/events');

/*

 * CUSTOMER / PUBLIC MENU

 */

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

    const data = await menuService.listMenu(
      restaurantId,
      filters
    );

    return successResponse(res, { data });
  } catch (err) {
    return next(err);
  }
}

async function listCustomerCategories(req, res, next) {
  try {
    const { restaurantId } = req.query;

    const data =
      await menuService.listCustomerCategories(
        restaurantId
      );

    return successResponse(res, { data });
  } catch (err) {
    return next(err);
  }
}

async function getCustomerItem(req, res, next) {
  try {
    const data =
      await menuService.getItemDetail(req.params.id);

    return successResponse(res, { data });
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
    const data =
      await menuService.checkAvailability(
        req.params.id
      );

    return successResponse(res, { data });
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

/*
 
 * OWNER MENU MANAGEMENT

 */

async function createCategory(req, res) {
  const category =
    await menuService.createCategory({
      restaurantId: req.user.restaurantId,
      ...req.body,
    });

  emitToOwner(SOCKET_EVENTS.MENU_UPDATED, {
    type: 'category',
    action: 'created',
    category,
  });

  return successResponse(
    res,
    { category },
    201
  );
}

async function listCategories(req, res) {
  const categories =
    await menuService.listOwnerCategories({
      restaurantId: req.user.restaurantId,
    });

  return successResponse(res, { categories });
}

async function updateCategory(req, res) {
  const category =
    await menuService.updateCategory({
      restaurantId: req.user.restaurantId,
      categoryId: req.params.id,
      data: req.body,
    });

  emitToOwner(SOCKET_EVENTS.MENU_UPDATED, {
    type: 'category',
    action: 'updated',
    category,
  });

  return successResponse(res, { category });
}

async function deleteCategory(req, res) {
  await menuService.deleteCategory({
    restaurantId: req.user.restaurantId,
    categoryId: req.params.id,
  });

  emitToOwner(SOCKET_EVENTS.MENU_UPDATED, {
    type: 'category',
    action: 'deleted',
    categoryId: req.params.id,
  });

  return successResponse(res, {
    message: 'Category deleted.',
  });
}

async function createItem(req, res) {
  const item =
    await menuService.createItem({
      restaurantId: req.user.restaurantId,
      ...req.body,
    });

  emitToOwner(SOCKET_EVENTS.MENU_UPDATED, {
    type: 'item',
    action: 'created',
    item,
  });

  return successResponse(
    res,
    { item },
    201
  );
}

async function listItems(req, res) {
  const items =
    await menuService.listItems({
      restaurantId: req.user.restaurantId,
      categoryId: req.query.categoryId,
      isAvailable: req.query.isAvailable,
    });

  return successResponse(res, { items });
}

async function getItem(req, res) {
  const item =
    await menuService.getOwnerItem({
      restaurantId: req.user.restaurantId,
      itemId: req.params.id,
    });

  return successResponse(res, { item });
}

async function updateItem(req, res) {
  const item =
    await menuService.updateItem({
      restaurantId: req.user.restaurantId,
      itemId: req.params.id,
      data: req.body,
    });

  emitToOwner(SOCKET_EVENTS.MENU_UPDATED, {
    type: 'item',
    action: 'updated',
    item,
  });

  if (req.body.isAvailable !== undefined) {
    emitToOwner(
      SOCKET_EVENTS.MENU_AVAILABILITY_CHANGED,
      {
        itemId: item.id,
        isAvailable: item.isAvailable,
      }
    );
  }

  return successResponse(res, { item });
}

async function deleteItem(req, res) {
  await menuService.deleteItem({
    restaurantId: req.user.restaurantId,
    itemId: req.params.id,
  });

  emitToOwner(SOCKET_EVENTS.MENU_UPDATED, {
    type: 'item',
    action: 'deleted',
    itemId: req.params.id,
  });

  return successResponse(res, {
    message: 'Menu item deleted.',
  });
}

module.exports = {
  // Customer/public
  listMenu,
  listCustomerCategories,
  getCustomerItem,
  getItemAvailability,

  // Owner
  createCategory,
  listCategories,
  updateCategory,
  deleteCategory,
  createItem,
  listItems,
  getItem,
  updateItem,
  deleteItem,
};