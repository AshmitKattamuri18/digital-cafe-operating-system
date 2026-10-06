// Central API router — mounted at /api in app.js.

const { Router } = require('express');

const authRoutes = require('./auth.routes');
const kitchenRoutes = require('./kitchen.routes');

const tableRoutes = require('./table.routes');
const menuRoutes = require('./menu.routes');
const orderRoutes = require('./order.routes');
const sessionRoutes = require('./session.routes');

const customerRoutes = require('./customer.routes');
const billingRoutes = require('./billing.routes');
const paymentRoutes = require('./payment.routes');
const receiptRoutes = require('./receipt.routes');
const ownerRoutes = require('./owner.routes');
const expenseRoutes = require('./expense.routes');
const analyticsRoutes = require('./analytics.routes');
const qrRoutes = require('./qr.routes');
const cashfreeWebhookRoutes = require('./cashfree.webhook.routes');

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
router.use('/menu', menuRoutes);
router.use('/orders', orderRoutes);
router.use('/session', sessionRoutes);

router.use('/customer', customerRoutes);
router.use('/billing', billingRoutes);
router.use('/payment', paymentRoutes);
router.use('/receipt', receiptRoutes);
router.use('/owner', ownerRoutes);
router.use('/expense', expenseRoutes);
router.use('/analytics', analyticsRoutes);
router.use('/owner/analytics', analyticsRoutes);
router.use('/qr', qrRoutes);
router.use('/cashfree/webhook', cashfreeWebhookRoutes);

module.exports = router;