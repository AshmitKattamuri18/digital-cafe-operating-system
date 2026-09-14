const express = require('express');
const router = express.Router();
const tableController = require('../controllers/table.controller');

// No auth — this is the first thing a customer's phone hits after scanning.
router.get('/:qrToken', tableController.resolveTable);
router.get('/:qrToken/status', tableController.getTableStatus);

module.exports = router;
