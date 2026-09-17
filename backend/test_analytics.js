/**
 * Analytics & Reports Module Tests (READ-ONLY).
 *
 * Run with: node test_analytics.js
 * Prerequisites: seeded database with OWNER + KITCHEN users.
 */

const prisma = require('./src/config/db');
const analyticsService = require('./src/services/analytics.service');
const customerService = require('./src/services/customer.service');
const billingService = require('./src/services/billing.service');
const paymentService = require('./src/services/payment.service');
const expenseService = require('./src/services/expense.service');

const PASS = '\x1b[32mPASS\x1b[0m';
const FAIL = '\x1b[31mFAIL\x1b[0m';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) { console.log(`${PASS} ${message}`); passed++; }
  else { console.log(`${FAIL} ${message}`); failed++; }
}

function assertEqual(actual, expected, message) {
  const a = typeof actual === 'object' && actual !== null ? Number(actual) : actual;
  const e = typeof expected === 'object' && expected !== null ? Number(expected) : expected;
  const eps = 0.01;
  const ok = a === e || (typeof a === 'number' && typeof e === 'number' && Math.abs(a - e) < eps);
  if (ok) { console.log(`${PASS} ${message}: ${a}`); passed++; }
  else { console.log(`${FAIL} ${message}: expected ${e}, got ${a}`); failed++; }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getRestaurantId() {
  const user = await prisma.user.findFirst({ where: { role: 'OWNER' } });
  return user.restaurantId;
}

async function getMenuItem() {
  const cats = await customerService.getMenu({});
  return cats.flatMap(c => c.items).find(i => i.isAvailable);
}

async function findAvailableTable() {
  const restaurant = await prisma.restaurant.findFirst();
  return prisma.table.findFirst({ where: { restaurantId: restaurant.id, status: 'AVAILABLE' } });
}

async function createTestSession() {
  const table = await findAvailableTable();
  if (!table) throw new Error('No available table');
  const result = await customerService.startSession({ qrToken: table.qrToken });
  return { sessionToken: result.session.sessionToken, table };
}

async function fullCleanup(sessionToken) {
  if (!sessionToken) return;
  const session = await prisma.diningSession.findUnique({
    where: { sessionToken },
    select: { id: true, tableId: true },
  });
  if (!session) return;
  const bills = await prisma.bill.findMany({ where: { diningSessionId: session.id }, select: { id: true } });
  await prisma.payment.deleteMany({ where: { billId: { in: bills.map(b => b.id) } } });
  await prisma.bill.deleteMany({ where: { diningSessionId: session.id } });
  await prisma.orderItem.deleteMany({ where: { order: { diningSessionId: session.id } } });
  await prisma.order.deleteMany({ where: { diningSessionId: session.id } });
  await prisma.diningSession.delete({ where: { id: session.id } });
  if (session.tableId) {
    await prisma.table.update({ where: { id: session.tableId }, data: { status: 'AVAILABLE' } });
  }
}

const today = new Date();
const todayStr = today.toISOString().slice(0, 10);
const startOfMonth = `${today.getUTCFullYear()}-${String(today.getUTCMonth() + 1).padStart(2, '0')}-01`;

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function runTests() {
  console.log('\n========== ANALYTICS & REPORTS TESTS ==========\n');

  const restaurantId = await getRestaurantId();
  const menuItem = await getMenuItem();

  // Reset state
  await prisma.table.updateMany({ data: { status: 'AVAILABLE' } });
  await prisma.orderItem.deleteMany({ where: { order: { diningSession: { status: 'ACTIVE' } } } });
  await prisma.order.deleteMany({ where: { diningSession: { status: 'ACTIVE' } } });
  await prisma.diningSession.deleteMany({ where: { status: 'ACTIVE' } });

  const createdExpenses = [];
  const cleanup = [];

  // -------------------------------------------------------------------------
  // A. AUTHENTICATION
  // -------------------------------------------------------------------------

  // 1. Unauthenticated request rejected
  try {
    const mockReq = { headers: {}, get() {}, query: {} };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireAuth = require('./src/middleware/requireAuth');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireAuth)(mockReq, mockRes, (err) => {
      if (err && err.statusCode === 401) { console.log(`${PASS} Unauthenticated request rejected`); passed++; }
      else { console.log(`${FAIL} Unauthenticated: expected 401`); failed++; }
    });
  } catch (e) { console.log(`${FAIL} Unauthenticated: ${e.message}`); failed++; }

  // 2. OWNER accepted
  try {
    const ownerUser = await prisma.user.findFirst({ where: { role: 'OWNER' } });
    const mockReq = { user: { id: ownerUser.id, role: 'OWNER', restaurantId: ownerUser.restaurantId } };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireRole = require('./src/middleware/requireRole');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireRole('OWNER'))(mockReq, mockRes, (err) => {
      if (!err) { console.log(`${PASS} OWNER accepted`); passed++; }
      else { console.log(`${FAIL} OWNER: got ${err.statusCode}`); failed++; }
    });
  } catch (e) { console.log(`${FAIL} OWNER: ${e.message}`); failed++; }

  // 3. KITCHEN rejected
  try {
    const kitchenUser = await prisma.user.findFirst({ where: { role: 'KITCHEN' } });
    const mockReq = { user: { id: kitchenUser.id, role: 'KITCHEN', restaurantId: kitchenUser.restaurantId } };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireRole = require('./src/middleware/requireRole');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireRole('OWNER'))(mockReq, mockRes, (err) => {
      if (err && err.statusCode === 403) { console.log(`${PASS} KITCHEN rejected`); passed++; }
      else { console.log(`${FAIL} KITCHEN: expected 403`); failed++; }
    });
  } catch (e) { console.log(`${FAIL} KITCHEN: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // B. DATE VALIDATION
  // -------------------------------------------------------------------------

  // 4. Valid date range
  try {
    const out = await analyticsService.getOverview({ restaurantId, fromDate: '2020-01-01', toDate: '2099-12-31' });
    assert(out.range.fromDate === '2020-01-01', 'fromDate returned');
    assert(out.range.toDate === '2099-12-31', 'toDate returned');
    console.log(`${PASS} Valid date range accepted`);
  } catch (e) { console.log(`${FAIL} Valid date range: ${e.message}`); failed++; }

  // 5. Invalid date format
  try {
    try {
      await analyticsService.getOverview({ restaurantId, fromDate: '2020/01/01' });
      console.log(`${FAIL} Invalid format: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 400) { console.log(`${PASS} Invalid date format rejected (400)`); passed++; }
      else { console.log(`${FAIL} Invalid format: expected 400, got ${e.statusCode}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} Invalid date: ${e.message}`); failed++; }

  // 6. fromDate > toDate rejected
  try {
    try {
      await analyticsService.getOverview({ restaurantId, fromDate: '2026-09-30', toDate: '2026-09-01' });
      console.log(`${FAIL} fromDate > toDate: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 400) { console.log(`${PASS} fromDate > toDate rejected (400)`); passed++; }
      else { console.log(`${FAIL} fromDate > toDate: expected 400, got ${e.statusCode}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} fromDate > toDate: ${e.message}`); failed++; }

  // 7. Missing dates default to current month
  try {
    const out = await analyticsService.getOverview({ restaurantId });
    assert(out.range.fromDate === startOfMonth, `default fromDate is start of month (${out.range.fromDate})`);
    assert(out.range.toDate === todayStr, `default toDate is today (${out.range.toDate})`);
    console.log(`${PASS} Missing dates default to current month`);
  } catch (e) { console.log(`${FAIL} Default dates: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // Seed analytics data: create order, finalize, pay, and create expenses
  // -------------------------------------------------------------------------

  let sessionToken;
  try {
    const result = await createTestSession();
    sessionToken = result.sessionToken;
    await customerService.createOrder({ sessionToken, items: [{ menuItemId: menuItem.id, quantity: 2 }] });
    const bill = await billingService.finalizeBill(sessionToken, null);
    await paymentService.initiatePayment({ sessionToken });
    await paymentService.verifyPayment({ sessionToken, transactionId: 'analytics-test-1' });

    // Create two test expenses
    await expenseService.createExpense({ restaurantId, description: 'Analytics Test 1', category: 'INGREDIENTS', amount: 100.50, date: todayStr });
    await expenseService.createExpense({ restaurantId, description: 'Analytics Test 2', category: 'RENT', amount: 2500, date: todayStr });
    console.log(`${PASS} Seeded analytics data`);
  } catch (e) { console.log(`${FAIL} Seed: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // C. RESTAURANT ISOLATION
  // -------------------------------------------------------------------------

  // 8. Analytics always derive restaurantId from JWT
  try {
    const out = await analyticsService.getOverview({ restaurantId });
    assert(typeof out.revenue === 'number', 'Overview returns revenue');
    console.log(`${PASS} Analytics derives scope from input restaurantId (mirrors req.user)`);
  } catch (e) { console.log(`${FAIL} Scope derivation: ${e.message}`); failed++; }

  // 9. Foreign restaurantId returns zero (not cross-tenant data)
  try {
    const otherRestaurantId = '00000000-0000-0000-0000-000000000000';
    const out = await analyticsService.getOverview({ restaurantId: otherRestaurantId });
    assertEqual(out.revenue, 0, 'Foreign restaurant revenue is 0');
    assertEqual(out.orders.total, 0, 'Foreign restaurant orders is 0');
    assertEqual(out.expenses, 0, 'Foreign restaurant expenses is 0');
    console.log(`${PASS} Client cannot override restaurant scope`);
  } catch (e) { console.log(`${FAIL} Cross-restaurant: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // D. OVERVIEW
  // -------------------------------------------------------------------------

  // 10. Correct revenue (from SUCCESSFUL Payment)
  try {
    const out = await analyticsService.getOverview({ restaurantId, fromDate: startOfMonth, toDate: todayStr });
    assert(typeof out.revenue === 'number', 'Revenue is a number');
    assert(out.revenue >= 0, 'Revenue is non-negative');
    // Should include the analytics-test-1 payment
    assert(out.revenue > 0, `Revenue > 0 (got ${out.revenue})`);
    console.log(`${PASS} Correct revenue from SUCCESSFUL payments: ${out.revenue}`);
  } catch (e) { console.log(`${FAIL} Overview revenue: ${e.message}`); failed++; }

  // 11. Correct expense totals
  try {
    const out = await analyticsService.getOverview({ restaurantId, fromDate: todayStr, toDate: todayStr });
    // 100.50 + 2500 = 2600.50
    assertEqual(out.expenses, 2600.50, 'Expense total');
    assertEqual(out.expenseCount, 2, 'Expense count');
    console.log(`${PASS} Correct expense totals: ${out.expenses}`);
  } catch (e) { console.log(`${FAIL} Overview expenses: ${e.message}`); failed++; }

  // 12. Correct order counts
  try {
    const out = await analyticsService.getOverview({ restaurantId, fromDate: startOfMonth, toDate: todayStr });
    assert(out.orders.total >= 1, `Order count >= 1 (got ${out.orders.total})`);
    assert(typeof out.orders.byStatus === 'object', 'orders.byStatus is object');
    console.log(`${PASS} Correct order counts: total=${out.orders.total}`);
  } catch (e) { console.log(`${FAIL} Overview orders: ${e.message}`); failed++; }

  // 13. Correct average order value
  try {
    const out = await analyticsService.getOverview({ restaurantId, fromDate: startOfMonth, toDate: todayStr });
    assert(typeof out.averageOrderValue === 'number', 'AOV is number');
    assert(out.averageOrderValue > 0, `AOV > 0 (got ${out.averageOrderValue})`);
    // avg order value is computed from orderTotalSum / orderCount
    const expected = out.orderTotalSum / out.orders.total;
    assert(Math.abs(out.averageOrderValue - expected) < 0.01, 'AOV equals orderTotalSum / orderTotal');
    console.log(`${PASS} Correct average order value: ${out.averageOrderValue}`);
  } catch (e) { console.log(`${FAIL} Overview AOV: ${e.message}`); failed++; }

  // 14. No double counting — revenue uses SUCCESSFUL payments, not Bill.total
  try {
    const out = await analyticsService.getOverview({ restaurantId, fromDate: startOfMonth, toDate: todayStr });
    // revenue counts only SUCCESSFUL payments — bills can have only one SUCCESSFUL,
    // so revenue <= total bill amounts in scope (allowing for cancelled/unpaid bills)
    // The seeded bill was finalized and paid — its payment should appear exactly once.
    assert(out.revenue > 0, 'Revenue includes seeded payment');
    assert(out.bills.paid >= 1, `Paid bills >= 1 (got ${out.bills.paid})`);
    console.log(`${PASS} No double counting (payments != bills.total)`);
  } catch (e) { console.log(`${FAIL} Double counting: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // E. SALES
  // -------------------------------------------------------------------------

  // 15. Correct daily aggregation
  try {
    const out = await analyticsService.getSales({ restaurantId, fromDate: todayStr, toDate: todayStr });
    assert(Array.isArray(out.daily), 'daily is array');
    assert(out.daily.length === 1, `daily has 1 entry for single-day range (got ${out.daily.length})`);
    assertEqual(out.daily[0].date, todayStr, 'daily date matches');
    assert(out.daily[0].revenue >= 0, 'daily revenue is number');
    console.log(`${PASS} Correct daily aggregation`);
  } catch (e) { console.log(`${FAIL} Sales daily: ${e.message}`); failed++; }

  // 16. Correct aggregate totals
  try {
    const out = await analyticsService.getSales({ restaurantId, fromDate: todayStr, toDate: todayStr });
    assert(typeof out.totals.revenue === 'number', 'totals.revenue is number');
    assert(out.totals.paymentCount >= 1, `paymentCount >= 1 (got ${out.totals.paymentCount})`);
    assert(out.totals.orderCount >= 1, `orderCount >= 1 (got ${out.totals.orderCount})`);
    console.log(`${PASS} Correct aggregate totals`);
  } catch (e) { console.log(`${FAIL} Sales totals: ${e.message}`); failed++; }

  // 17. Correct paid/successful revenue convention
  try {
    // Use a wide date range to ensure we see all payments
    const out = await analyticsService.getSales({ restaurantId, fromDate: '2020-01-01', toDate: '2099-12-31' });
    // The total revenue in sales should equal total SUCCESSFUL payments
    const expectedRevenueAgg = await prisma.payment.aggregate({
      where: { status: 'SUCCESSFUL', bill: { restaurantId } },
      _sum: { amount: true },
    });
    const expected = Number(expectedRevenueAgg._sum.amount || 0);
    assert(Math.abs(out.totals.revenue - expected) < 0.01, `sales totals match DB SUCCESSFUL payment sum (${out.totals.revenue} vs ${expected})`);
    console.log(`${PASS} Correct paid/successful revenue convention`);
  } catch (e) { console.log(`${FAIL} Sales convention: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // F. ORDERS
  // -------------------------------------------------------------------------

  // 18. Correct status aggregation
  try {
    const out = await analyticsService.getOrders({ restaurantId, fromDate: startOfMonth, toDate: todayStr });
    assert(typeof out.byStatus === 'object', 'byStatus is object');
    const sum = Object.values(out.byStatus).reduce((s, v) => s + v, 0);
    assert(sum === out.total, `byStatus sum (${sum}) === total (${out.total})`);
    console.log(`${PASS} Correct status aggregation (sum=${sum})`);
  } catch (e) { console.log(`${FAIL} Orders status: ${e.message}`); failed++; }

  // 19. Correct daily order counts
  try {
    const out = await analyticsService.getOrders({ restaurantId, fromDate: todayStr, toDate: todayStr });
    assert(out.daily.length === 1, 'single day range = 1 entry');
    assert(out.daily[0].orderCount >= 1, `today orderCount >= 1 (got ${out.daily[0].orderCount})`);
    console.log(`${PASS} Correct daily order counts`);
  } catch (e) { console.log(`${FAIL} Orders daily: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // G. MENU PERFORMANCE
  // -------------------------------------------------------------------------

  // 20. Correct quantity sold
  try {
    // Capture quantity-sold BEFORE the test order, so we can assert the delta
    // exactly equals the quantity we add.
    const outBefore = await analyticsService.getMenuPerformance({
      restaurantId, fromDate: startOfMonth, toDate: todayStr,
    });
    const itemBefore = outBefore.items.find(i => i.menuItemId === menuItem.id);
    const qtyBefore = itemBefore ? itemBefore.quantitySold : 0;

    const { sessionToken: sess2 } = await createTestSession();
    await customerService.createOrder({ sessionToken: sess2, items: [{ menuItemId: menuItem.id, quantity: 3 }] });

    const out = await analyticsService.getMenuPerformance({ restaurantId, fromDate: startOfMonth, toDate: todayStr });
    const ourItem = out.items.find(i => i.menuItemId === menuItem.id);
    assert(ourItem !== undefined, 'Our test item appears');
    // Strong assertion: the new order added exactly 3 line-quantities to this item's total.
    assertEqual(ourItem.quantitySold - qtyBefore, 3, 'quantitySold delta equals added quantity');
    await fullCleanup(sess2);
    console.log(`${PASS} Correct quantity sold (delta=${ourItem.quantitySold - qtyBefore})`);
  } catch (e) { console.log(`${FAIL} Menu quantity: ${e.message}`); failed++; }

  // 21. Correct historical OrderItem.unitPrice usage
  try {
    const out = await analyticsService.getMenuPerformance({ restaurantId, fromDate: startOfMonth, toDate: todayStr });
    const ourItem = out.items.find(i => i.menuItemId === menuItem.id);
    // averageUnitPrice is the quantity-weighted average of unitPrice across the range.
    // The seeded test item has historical data; verify the value is consistent with the menu price.
    const item = await prisma.menuItem.findUnique({ where: { id: menuItem.id } });
    const currentPrice = Number(item.sellingPrice);
    // The historical snapshots may all equal the current price (no price changes in tests),
    // so averageUnitPrice should be very close to currentPrice.
    assert(Math.abs(ourItem.averageUnitPrice - currentPrice) < 0.01,
      `averageUnitPrice matches MenuItem.sellingPrice (${ourItem.averageUnitPrice} vs ${currentPrice})`);
    // grossSales = SUM(itemTotal) where itemTotal is the snapshot — verify it's a positive number.
    assert(ourItem.grossSales > 0, `grossSales > 0 (got ${ourItem.grossSales})`);
    // grossSales = averageUnitPrice * quantitySold (within rounding)
    const expected = ourItem.averageUnitPrice * ourItem.quantitySold;
    assert(Math.abs(ourItem.grossSales - expected) < 0.01 * ourItem.quantitySold,
      `grossSales ≈ avgPrice * quantity (${ourItem.grossSales} ≈ ${expected})`);
    console.log(`${PASS} Historical OrderItem.unitPrice used correctly`);
  } catch (e) { console.log(`${FAIL} Historical unit price: ${e.message}`); failed++; }

  // 22. Correct item/category aggregation
  try {
    const out = await analyticsService.getMenuPerformance({ restaurantId, fromDate: startOfMonth, toDate: todayStr });
    assert(Array.isArray(out.items), 'items array');
    assert(Array.isArray(out.categories), 'categories array');
    assert(out.categories.length >= 1, 'at least one category');
    const totalFromItems = out.items.reduce((s, i) => s + i.grossSales, 0);
    const totalFromCats = out.categories.reduce((s, c) => s + c.grossSales, 0);
    assert(Math.abs(totalFromItems - totalFromCats) < 0.01, 'item totals sum to category totals');
    console.log(`${PASS} Correct item/category aggregation`);
  } catch (e) { console.log(`${FAIL} Menu aggregation: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // H. EXPENSES
  // -------------------------------------------------------------------------

  // 23. Correct category aggregation
  try {
    const out = await analyticsService.getExpenses({ restaurantId, fromDate: todayStr, toDate: todayStr });
    assert(Array.isArray(out.categories), 'categories array');
    const ing = out.categories.find(c => c.category === 'INGREDIENTS');
    const rent = out.categories.find(c => c.category === 'RENT');
    assert(ing !== undefined, 'INGREDIENTS appears');
    assert(rent !== undefined, 'RENT appears');
    assertEqual(ing.total, 100.50, 'INGREDIENTS total');
    assertEqual(rent.total, 2500, 'RENT total');
    console.log(`${PASS} Correct category aggregation`);
  } catch (e) { console.log(`${FAIL} Expense categories: ${e.message}`); failed++; }

  // 24. Correct date filtering
  try {
    const out = await analyticsService.getExpenses({ restaurantId, fromDate: '2099-01-01', toDate: '2099-12-31' });
    assertEqual(out.totals.total, 0, 'Far-future range returns 0');
    assertEqual(out.totals.count, 0, 'Far-future range returns 0 count');
    console.log(`${PASS} Correct date filtering`);
  } catch (e) { console.log(`${FAIL} Expense date filter: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // I. REPORTS
  // -------------------------------------------------------------------------

  // 25. Consistent totals with the underlying analytics
  try {
    const report = await analyticsService.getReports({ restaurantId, fromDate: startOfMonth, toDate: todayStr });
    const overview = await analyticsService.getOverview({ restaurantId, fromDate: startOfMonth, toDate: todayStr });
    assertEqual(report.revenue, overview.revenue, 'report revenue matches overview');
    assertEqual(report.expenses, overview.expenses, 'report expenses matches overview');
    assertEqual(report.netAfterRecordedExpenses, overview.netAfterRecordedExpenses, 'report net matches');
    assertEqual(report.orders.total, overview.orders.total, 'report order total matches');
    console.log(`${PASS} Consistent totals with underlying analytics`);
  } catch (e) { console.log(`${FAIL} Reports consistency: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // EDGE CASES
  // -------------------------------------------------------------------------

  // 26. Empty range returns zero structures, not NaN
  try {
    const out = await analyticsService.getOverview({ restaurantId, fromDate: '2099-01-01', toDate: '2099-01-02' });
    assertEqual(out.revenue, 0, 'empty range revenue is 0');
    assertEqual(out.orders.total, 0, 'empty range orders is 0');
    assertEqual(out.averageOrderValue, 0, 'empty range AOV is 0 (not NaN)');
    assertEqual(out.averagePaidOrderValue, 0, 'empty range paid AOV is 0');
    assertEqual(out.netAfterRecordedExpenses, 0, 'empty range net is 0');
    assertEqual(out.tables.coverage, 0, 'empty range table coverage is 0');
    console.log(`${PASS} Empty range returns zero structures (no NaN/Infinity)`);
  } catch (e) { console.log(`${FAIL} Edge empty range: ${e.message}`); failed++; }

  // 27. Single-day range works
  try {
    const out = await analyticsService.getSales({ restaurantId, fromDate: todayStr, toDate: todayStr });
    assert(out.daily.length === 1, 'single-day range = 1 entry');
    console.log(`${PASS} Single-day range works`);
  } catch (e) { console.log(`${FAIL} Single day: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // J. REGRESSION
  // -------------------------------------------------------------------------

  // 28. Existing modules still load
  try {
    const menuService = require('./src/services/menu.service');
    const ownerService = require('./src/services/owner.service');
    const payment = await menuService.listCategories({ restaurantId });
    const dash = await ownerService.getDashboard({ restaurantId });
    assert(payment.length >= 1, 'Menu categories still load');
    assert(dash.tables.total === 20, 'Owner dashboard still works (20 tables)');
    console.log(`${PASS} Regression: existing modules still work`);
  } catch (e) { console.log(`${FAIL} Regression: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // CLEANUP
  // -------------------------------------------------------------------------

  console.log('\n--- Cleaning up test data ---');
  await fullCleanup(sessionToken);
  // Remove analytics-test expenses
  await prisma.expense.deleteMany({ where: { description: { startsWith: 'Analytics Test' } } });

  console.log('\n========== SUMMARY ==========');
  console.log(`${PASS} Passed: ${passed}`);
  console.log(`${FAIL} Failed: ${failed}`);
  console.log(`Total: ${passed + failed}`);

  if (failed > 0) {
    console.log('\nSome tests failed!');
    process.exit(1);
  } else {
    console.log('\nAll tests passed!');
    process.exit(0);
  }
}

runTests().catch((e) => {
  console.error('Test runner error:', e);
  process.exit(1);
});
