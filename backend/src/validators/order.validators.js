const Joi = require('joi');

const createOrderBody = Joi.object({
  tableId: Joi.string().uuid().required(),
  items: Joi.array()
    .items(
      Joi.object({
        menuItemId: Joi.string().uuid().required(),
        quantity: Joi.number().integer().min(1).max(50).required(),
        specialRequest: Joi.string().max(200).allow('', null).optional(),
      })
    )
    .min(1)
    .required(),
  specialNotes: Joi.string().max(500).allow('', null).optional(),
});

module.exports = { createOrderBody };
