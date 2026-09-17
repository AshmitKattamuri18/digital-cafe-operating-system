// Owner menu management routes — mounted at /api/menu by routes/index.js.
// All routes require OWNER role via JWT. Single-café: restaurantId
// always comes from req.user, never from the request.

const { Router } = require('express');
const asyncHandler = require('../utils/asyncHandler');
const requireAuth = require('../middleware/requireAuth');
const requireRole = require('../middleware/requireRole');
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
const menuController = require('../controllers/menu.controller');

const router = Router();

// All menu routes: authenticate + require OWNER role
router.use(requireAuth, requireRole('OWNER'));

// --- categories -----------------------------------------------------------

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
  validate({ params: categoryIdParam, body: categoryUpdateSchema }),
  asyncHandler(menuController.updateCategory)
);

router.delete(
  '/categories/:id',
  validate({ params: categoryIdParam }),
  asyncHandler(menuController.deleteCategory)
);

// --- items ----------------------------------------------------------------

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
  validate({ params: itemIdParam, body: itemUpdateSchema }),
  asyncHandler(menuController.updateItem)
);

router.delete(
  '/items/:id',
  validate({ params: itemIdParam }),
  asyncHandler(menuController.deleteItem)
);

module.exports = router;
