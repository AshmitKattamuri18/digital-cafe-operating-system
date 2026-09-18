const { Router } = require('express');

const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');

const menuController = require('../controllers/menu.controller');

const validate = require('../middleware/validate');
const {
  categoryCreateSchema,
  categoryUpdateSchema,
  categoryIdParam,
  itemCreateSchema,
  itemUpdateSchema,
  itemIdParam,
  itemsQuerySchema,
} = require('../validators/menu.validator');

const customerValidate = require('../middleware/validation');
const {
  listMenuQuery,
  listCategoriesQuery,
} = require('../validators/menu.validators');

const router = Router();

/*
 * --------------------------------------------------------------------------
 * CUSTOMER / PUBLIC MENU ROUTES
 * --------------------------------------------------------------------------
 * These routes are intentionally public so customers can browse the menu
 * after scanning a table QR code.
 */

router.get(
  '/',
  customerValidate(listMenuQuery, 'query'),
  menuController.listMenu
);

router.get(
  '/categories',
  customerValidate(listCategoriesQuery, 'query'),
  menuController.listCustomerCategories
);

router.get(
  '/items/:id',
  menuController.getCustomerItem
);

router.get(
  '/items/:id/availability',
  menuController.getItemAvailability
);

/*
 * --------------------------------------------------------------------------
 * OWNER MENU MANAGEMENT ROUTES
 * --------------------------------------------------------------------------
 * All owner routes require authentication and OWNER role.
 * restaurantId always comes from req.user.
 */

router.use(requireAuth, requireRole('OWNER'));

router.post(
  '/categories',
  validate({ body: categoryCreateSchema }),
  asyncHandler(menuController.createCategory)
);

router.get(
  '/categories',
  asyncHandler(menuController.listCategories)
);

router.patch(
  '/categories/:id',
  validate({
    params: categoryIdParam,
    body: categoryUpdateSchema,
  }),
  asyncHandler(menuController.updateCategory)
);

router.delete(
  '/categories/:id',
  validate({ params: categoryIdParam }),
  asyncHandler(menuController.deleteCategory)
);

router.post(
  '/items',
  validate({ body: itemCreateSchema }),
  asyncHandler(menuController.createItem)
);

router.get(
  '/items',
  validate({ query: itemsQuerySchema }),
  asyncHandler(menuController.listItems)
);

router.get(
  '/items/:id',
  validate({ params: itemIdParam }),
  asyncHandler(menuController.getItem)
);

router.patch(
  '/items/:id',
  validate({
    params: itemIdParam,
    body: itemUpdateSchema,
  }),
  asyncHandler(menuController.updateItem)
);

router.delete(
  '/items/:id',
  validate({ params: itemIdParam }),
  asyncHandler(menuController.deleteItem)
);

module.exports = router;