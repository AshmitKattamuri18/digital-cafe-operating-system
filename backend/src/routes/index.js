const { Router } = require('express');

const authRoutes = require('./auth.routes');
const kitchenRoutes = require('./kitchen.routes');
const tableRoutes = require('./table.routes');

const router = Router();

router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Digital Cafe OS backend is running',
  });
});

router.use('/auth', authRoutes);
router.use('/kitchen', kitchenRoutes);
router.use('/tables', tableRoutes);

const MODULES = [
  'customer',
  'orders',
  'owner',
  'menu',
  'bills',
  'payments',
  'expenses',
  'analytics',
  'qr',
  'waiter-requests',
];

const notImplemented = (moduleName) => (req, res) => {
  res.status(501).json({
    success: false,
    message: `${moduleName} module not implemented yet`,
  });
};

MODULES.forEach((name) => {
  router.use(`/${name}`, notImplemented(name));
});

module.exports = router;
