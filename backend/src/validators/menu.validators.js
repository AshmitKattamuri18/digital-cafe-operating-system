const Joi = require('joi');

const listMenuQuery = Joi.object({
  restaurantId: Joi.string().uuid().required(),
  categoryId: Joi.string().uuid().optional(),
  isVeg: Joi.boolean().truthy('true').falsy('false').optional(),
  search: Joi.string().max(100).optional(),
  minPrice: Joi.number().min(0).optional(),
  maxPrice: Joi.number().min(0).optional(),
});

const listCategoriesQuery = Joi.object({
  restaurantId: Joi.string().uuid().required(),
});

module.exports = { listMenuQuery, listCategoriesQuery };
