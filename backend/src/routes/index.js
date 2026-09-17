// Central API router — mounted at /api in app.js.
// Live modules: auth, kitchen, customer, billing, tables, payments.
// Remaining module namespaces stay stubbed with a
// 501 "not implemented" responder until their step.

const { Router } = require('express');

const authRoutes = require('./auth.routes');
const kitchenRoutes = require('./kitchen.routes');
const tableRoutes = require('./table.routes');
const customerRoutes = require('./customer.routes');
const billingRoutes = require('./billing.routes');
const paymentRoutes = require('./payment.routes');
const ownerRoutes = require('./owner.routes');
const menuRoutes = require('./menu.routes');
const expenseRoutes = require('./expense.routes');
const analyticsRoutes = require('./analytics.routes');
const qrRoutes = require('./qr.routes');

const router = Router();

router.get('/health', (req, res) => {
  res.json({ success: true, message: 'Digital Cafe OS backend is running' });
});

router.use('/auth', authRoutes);
router.use('/kitchen', kitchenRoutes);
router.use('/tables', tableRoutes);
router.use('/customer', customerRoutes);
router.use('/billing', billingRoutes);
router.use('/payments', paymentRoutes);
router.use('/owner', ownerRoutes);
router.use('/menu', menuRoutes);
router.use('/expenses', expenseRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/qr', qrRoutes);

// --- Future module stubs (no business logic yet) -----------------------
const MODULES = [
  'orders',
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