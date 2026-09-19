
const express = require('express');

const router = express.Router();

const orderController = require('../controllers/order.controller');

const validate = require('../middleware/validation');

const {
  createOrderBody,
} = require('../validators/order.validators');

// No auth — customers place and track orders anonymously
// through their table session.

router.post(
  '/',
  validate(createOrderBody, 'body'),
  orderController.createOrder
);

router.get(
  '/:id',
  orderController.getOrder
);

// Customer order-status tracking
router.get(
  '/:id/status',
  orderController.getStatus
);

// Customer cancellation
router.post(
  '/:id/cancel',
  orderController.cancelOrder
);

module.exports = router;