// Central API router — mounted at /api in app.js.
// /api/auth is live (Step 3). Remaining module namespaces stay stubbed with a
// 501 "not implemented" responder until their step. Later steps replace each
// stub with a real router file (e.g. src/routes/menu.routes.js) — one file per
// module, easy Git merges.

const { Router } = require('express');
const authRoutes = require('./auth.routes');
const kitchenRoutes = require('./kitchen.routes');
const tableRoutes = require('./table.routes');
const menuRoutes = require('./menu.routes');
const orderRoutes = require('./order.routes');
const sessionRoutes = require('./session.routes');

const router = Router();

// --- Health check --------------------------------------------------------
router.get('/health', (req, res) => {
  res.json({ success: true, message: 'Digital Cafe OS backend is running' });
});

// --- Live modules -------------------------------------------------------
router.use('/auth', authRoutes);
router.use('/kitchen', kitchenRoutes);
router.use('/tables', tableRoutes);
router.use('/menu', menuRoutes);
router.use('/orders', orderRoutes);
router.use('/session', sessionRoutes);

// --- Future module stubs (no business logic yet) ---------------------------
const MODULES = [
  'customer',
  'owner',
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
