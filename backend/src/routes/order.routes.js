const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order.controller');
const validate = require('../middleware/validation');
const { createOrderBody } = require('../validators/order.validators');

// No auth — customer places orders anonymously via their table session.
router.post('/', validate(createOrderBody, 'body'), orderController.createOrder);
router.get('/:id', orderController.getOrder);

module.exports = router;
