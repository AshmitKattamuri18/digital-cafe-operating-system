const express = require('express');

const router = express.Router();

const sessionController = require('../controllers/session.controller');

const validate = require('../middleware/validation');

const { currentSessionQuery } = require('../validators/session.validators');

router.get(
  '/current',
  validate(currentSessionQuery, 'query'),
  sessionController.getCurrent
);

router.post(
  '/:id/close',
  sessionController.close
);

router.get(
  '/:id',
  sessionController.getById
);

module.exports = router;
