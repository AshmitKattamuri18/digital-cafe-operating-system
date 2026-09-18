const express = require('express');
const router = express.Router();
const menuController = require('../controllers/menu.controller');
const validate = require('../middleware/validation');
const { listMenuQuery, listCategoriesQuery } = require('../validators/menu.validators');

// No auth — public browsing, same as /api/tables.
router.get('/', validate(listMenuQuery, 'query'), menuController.listMenu);
router.get('/categories', validate(listCategoriesQuery, 'query'), menuController.listCategories);
router.get('/items/:id', menuController.getItem);
router.get('/items/:id/availability', menuController.getItemAvailability);

module.exports = router;
