const Joi = require('joi');

const currentSessionQuery = Joi.object({
  tableId: Joi.string().uuid().required(),
});

module.exports = { currentSessionQuery };
