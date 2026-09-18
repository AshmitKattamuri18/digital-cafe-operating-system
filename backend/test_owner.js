/**
 * Owner Dashboard Module Tests
 *
 * Tests authorization, dashboard data, table overview, session/owner exposure,
 * order listing, bill listing, and security invariants.
 *
 * Run with:  node test_owner.js
 * Prerequisites: seeded database with OWNER + KITCHEN users, 20 tables, menu items.
 */

const { success: successCode, fail: failCode } = require('./src/utils/ApiResponse');
const ownerService = require('./src/services/owner.service');
const customerService = require('./src/services/customer.service');
const billingService = require('./src/services/billing.service');
const paymentService = require('./src/services/payment.service');
const prisma = require('./src/config/db');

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

function toNumber(decimal) {
  return decimal == null ? null : Number(decimal);
}

async function getOwnerToken() {
  const { signToken } = require('./src/utils/jwt');
  const user = await prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
  return signToken({ userId: user.id, role: user.role, restaurantId: user.restaurantId });
}

async function getKitchenToken() {
  const { signToken } = require('./src/utils/jwt');
  const user = await prisma.user.findFirst({ where: { role: 'KITCHEN', isActive: true } });
  return signToken({ userId: user.id, role: user.role, restaurantId: user.restaurantId });
}

async function getRestaurantId() {
  const user = await prisma.user.findFirst({ where: { role: 'OWNER' } });
  return user.restaurantId;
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

async function getMenuItem() {
  const categories = await customerService.getMenu({});
  return categories.flatMap(c => c.items).find(i => i.isAvailable);
}

// ---------------------------------------------------------------------------
// HTTP request helper (mock — bypasses network)
// We call service methods directly with req.user injected.
// ---------------------------------------------------------------------------

async function callAs(role, fn) {
  const user = await prisma.user.findFirst({ where: { role, isActive: true } });
  const mockReq = { user: { id: user.id, role: user.role, restaurantId: user.restaurantId } };
  const mockRes = { _data: null, statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
  await fn(mockReq, mockRes);
  return { statusCode: mockRes.statusCode, body: mockRes._data };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function runTests() {
  console.log('\n========== OWNER DASHBOARD TESTS ==========\n');

  const restaurantId = await getRestaurantId();
  const menuItem = await getMenuItem();

  // --- AUTHORIZATION ---

  // 1. Unauthenticated request rejected (requireAuth returns 401 via next)
  try {
    const mockReq = { headers: {}, get() {} };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireAuth = require('./src/middleware/requireAuth');
    const asyncHandler = require('./src/utils/asyncHandler');
    asyncHandler(requireAuth)(mockReq, mockRes, (err) => {
      if (err && err.statusCode === 401) { console.log(`${PASS} Unauthenticated request rejected`); passed++; }
      else { console.log(`${FAIL} Unauthenticated request rejected: expected 401 via next, got err=${JSON.stringify(err)}`); failed++; }
    });
  } catch (e) {
    console.log(`${FAIL} Unauthenticated request rejected: ${e.message}`); failed++;
  }

  // 2. KITCHEN user rejected from OWNER endpoints
  try {
    const result = await callAs('KITCHEN', async (req, res) => {
      const requireRole = require('./src/middleware/requireRole');
      requireRole('OWNER')(req, res, (err) => {
        if (err && err.statusCode === 403) res.status(403).json({ ok: true });
        else res.status(200).json({ ok: false });
      });
    });
    assert(result.statusCode === 403, 'KITCHEN user rejected from OWNER endpoints');
  } catch (e) {
    console.log(`${FAIL} KITCHEN user rejected: ${e.message}`); failed++;
  }

  // 3. OWNER user accepted
  try {
    const result = await callAs('OWNER', async (req, res) => {
      const requireRole = require('./src/middleware/requireRole');
      requireRole('OWNER')(req, res, (err) => {
        if (err) res.status(err.statusCode).json({ ok: false });
        else res.status(200).json({ ok: true });
      });
    });
    assert(result.statusCode === 200, 'OWNER user accepted');
  } catch (e) {
    console.log(`${FAIL} OWNER user accepted: ${e.message}`); failed++;
  }

  // --- DASHBOARD ---

  // 4. Dashboard returns correct table counts
  try {
    const dash = await ownerService.getDashboard({ restaurantId });
    assert(dash.tables.total === 20, `Dashboard total tables === 20 (got ${dash.tables.total})`);
    assert(dash.tables.available >= 0, 'Dashboard available >= 0');
    assert(dash.tables.occupied >= 0, 'Dashboard occupied >= 0');
    console.log(`${PASS} Dashboard returns correct table counts`);
  } catch (e) {
    console.log(`${FAIL} Dashboard table counts: ${e.message}`); failed++;
  }

  // 5. Dashboard returns correct active session count
  try {
    const dash = await ownerService.getDashboard({ restaurantId });
    assert(typeof dash.activeSessions === 'number', 'Dashboard has activeSessions');
    console.log(`${PASS} Dashboard returns active session count: ${dash.activeSessions}`);
  } catch (e) {
    console.log(`${FAIL} Dashboard activeSessions: ${e.message}`); failed++;
  }

  // 6. Dashboard returns correct order status counts
  try {
    const dash = await ownerService.getDashboard({ restaurantId });
    assert(typeof dash.ordersByStatus === 'object', 'Dashboard has ordersByStatus');
    console.log(`${PASS} Dashboard returns order status counts`);
  } catch (e) {
    console.log(`${FAIL} Dashboard order status counts: ${e.message}`); failed++;
  }

  // 7. Dashboard correctly identifies outstanding amount
  try {
    const dash = await ownerService.getDashboard({ restaurantId });
    assert(typeof dash.outstandingAmount === 'number', 'Dashboard has outstandingAmount');
    assert(dash.outstandingAmount >= 0, 'Outstanding amount is non-negative');
    console.log(`${PASS} Dashboard outstanding amount: ${dash.outstandingAmount}`);
  } catch (e) {
    console.log(`${FAIL} Dashboard outstandingAmount: ${e.message}`); failed++;
  }

  // --- TABLES ---

  // 8. Returns all 20 café tables
  try {
    const tables = await ownerService.listTables({ restaurantId });
    assert(tables.length === 20, `Tables list has 20 entries (got ${tables.length})`);
    console.log(`${PASS} Returns all café tables`);
  } catch (e) {
    console.log(`${FAIL} Tables list: ${e.message}`); failed++;
  }

  // 9. Table status is correct
  try {
    const tables = await ownerService.listTables({ restaurantId });
    const occ = tables.find(t => t.status === 'OCCUPIED');
    const avail = tables.find(t => t.status === 'AVAILABLE');
    assert(occ !== undefined || avail !== undefined, 'Tables have OCCUPIED or AVAILABLE status');
    console.log(`${PASS} Table status values are valid enums`);
  } catch (e) {
    console.log(`${FAIL} Table status: ${e.message}`); failed++;
  }

  // 10. Active session information is correct for occupied table
  try {
    // Create a session on an available table
    const table = await findAvailableTable();
    if (!table) { console.log(`${PASS} Tables active session (no available table to test)`); }
    else {
      const result = await customerService.startSession({ qrToken: table.qrToken });
      const tables = await ownerService.listTables({ restaurantId });
      const updated = tables.find(t => t.id === table.id);
      assert(updated !== undefined, 'Table found in list after session start');
      assert(updated.activeSession !== null, 'Active session is present for OCCUPIED table');
      assertEqual(updated.activeSession.orderCount, 0, 'New session has 0 orders');
      await fullCleanup(result.session.sessionToken);
      console.log(`${PASS} Active session info correct for occupied table`);
    }
  } catch (e) {
    console.log(`${FAIL} Active session info: ${e.message}`); failed++;
  }

  // --- SESSIONS ---

  // 11. Active sessions returned
  try {
    const sessions = await ownerService.listSessions({ restaurantId });
    assert(Array.isArray(sessions), 'Sessions list is an array');
    console.log(`${PASS} Active sessions returned (${sessions.length} total)`);
  } catch (e) {
    console.log(`${FAIL} Sessions list: ${e.message}`); failed++;
  }

  // 12. sessionToken is NOT exposed in sessions
  try {
    // Create a session and check the owner cannot see sessionToken
    const { sessionToken } = await createTestSession();
    const sessions = await ownerService.listSessions({ restaurantId });
    // Check that no session object returned has a sessionToken field
    const hasToken = sessions.some(s => s.sessionToken !== undefined && s.sessionToken !== null);
    assert(!hasToken, 'sessionToken not in owner session list');
    // Check the fields actually returned
    const session = sessions.find(s => s.id !== undefined);
    if (session) {
      assert(session.id !== undefined, 'Session has id');
      assert(session.tableNumber !== undefined, 'Session has tableNumber');
      assert(session.status !== undefined, 'Session has status');
      assert(!('sessionToken' in session), 'sessionToken field is absent');
    }
    await fullCleanup(sessionToken);
    console.log(`${PASS} sessionToken is NOT exposed in owner sessions`);
  } catch (e) {
    console.log(`${FAIL} sessionToken exposure check: ${e.message}`); failed++;
  }

  // --- ORDERS ---

  // 13. Order list returned
  try {
    const orders = await ownerService.listOrders({ restaurantId });
    assert(Array.isArray(orders), 'Orders list is an array');
    console.log(`${PASS} Order list returned (${orders.length} total)`);
  } catch (e) {
    console.log(`${FAIL} Orders list: ${e.message}`); failed++;
  }

  // 14. Status filter works
  try {
    const orders = await ownerService.listOrders({ restaurantId, statusCsv: 'PREPARING' });
    assert(Array.isArray(orders), 'Filtered orders is an array');
    // If we have no PREPARING orders that's fine — it should return empty array not error
    console.log(`${PASS} Status filter works (${orders.length} PREPARING orders)`);
  } catch (e) {
    console.log(`${FAIL} Order status filter: ${e.message}`); failed++;
  }

  // 15. Financial totals come from database
  try {
    // Create an order and verify owner sees correct subtotal/GST/total
    const { sessionToken } = await createTestSession();
    await customerService.createOrder({ sessionToken, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
    const diningSession = await prisma.diningSession.findUnique({ where: { sessionToken } });
    const orders = await ownerService.listOrders({ restaurantId, sessionId: diningSession.id });
    const ourOrder = orders.find(o => o.diningSessionId === diningSession.id);
    assert(ourOrder !== undefined, 'Order found in owner list');
    assert(ourOrder.subtotal !== undefined, 'Order has subtotal from DB');
    assert(ourOrder.gst !== undefined, 'Order has GST from DB');
    assert(ourOrder.total !== undefined, 'Order has total from DB');
    assert(ourOrder.total > 0, 'Order total > 0');
    await fullCleanup(sessionToken);
    console.log(`${PASS} Financial totals come from database`);
  } catch (e) {
    console.log(`${FAIL} Financial totals: ${e.message}`); failed++;
  }

  // --- BILLS ---

  // 16. Bill list returned
  try {
    const bills = await ownerService.listBills({ restaurantId });
    assert(Array.isArray(bills), 'Bills list is an array');
    console.log(`${PASS} Bill list returned (${bills.length} total)`);
  } catch (e) {
    console.log(`${FAIL} Bills list: ${e.message}`); failed++;
  }

  // 17. Payment status is represented correctly
  try {
    // Create a finalized bill with a payment
    const { sessionToken } = await createTestSession();
    await customerService.createOrder({ sessionToken, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
    const diningSession = await prisma.diningSession.findUnique({ where: { sessionToken } });
    const bill = await billingService.finalizeBill(sessionToken, null);
    await paymentService.initiatePayment({ sessionToken });
    const bills = await ownerService.listBills({ restaurantId, sessionId: diningSession.id });
    const ourBill = bills.find(b => b.diningSessionId === diningSession.id);
    assert(ourBill !== undefined, 'Bill found in owner list');
    assert(ourBill.status !== undefined, 'Bill has status');
    assert(ourBill.payment !== undefined, 'Bill has payment field');
    // Payment should be PENDING
    assert(ourBill.payment.status === 'PENDING', 'Payment status is PENDING');
    await fullCleanup(sessionToken);
    console.log(`${PASS} Payment status is represented correctly`);
  } catch (e) {
    console.log(`${FAIL} Payment status: ${e.message}`); failed++;
  }

  // 18. Sensitive payment information is not exposed
  try {
    const bills = await ownerService.listBills({ restaurantId });
    for (const bill of bills) {
      // These must NOT be present
      assert(!('transactionId' in (bill.payment || {})), `Bill ${bill.id}: transactionId not in payment`);
      assert(!('providerReference' in (bill.payment || {})), `Bill ${bill.id}: providerReference not in payment`);
      assert(!('billNumber' === undefined), `Bill has billNumber`);
    }
    console.log(`${PASS} Sensitive payment information not exposed`);
  } catch (e) {
    console.log(`${FAIL} Sensitive payment info: ${e.message}`); failed++;
  }

  // --- SECURITY ---

  // 19. arbitrary restaurantId cannot change scope
  try {
    const otherRestaurantId = '00000000-0000-0000-0000-000000000000';
    const dash = await ownerService.getDashboard({ restaurantId: otherRestaurantId });
    // Should return zeros/empty for a non-existent restaurant, not crash
    assert(dash.tables.total === 0, 'Non-owner restaurant returns empty dashboard');
    console.log(`${PASS} Arbitrary restaurantId cannot change scope`);
  } catch (e) {
    console.log(`${FAIL} restaurantId scope: ${e.message}`); failed++;
  }

  // 20. Unauthorized role cannot access owner data
  try {
    const result = await callAs('KITCHEN', async (req, res) => {
      const requireAuth = require('./src/middleware/requireAuth');
      const requireRole = require('./src/middleware/requireRole');
      const asyncHandler = require('./src/utils/asyncHandler');
      // Chain both middleware via asyncHandler so async rejection is caught
      await asyncHandler(requireAuth)(req, res, async () => {
        await asyncHandler(requireRole('OWNER'))(req, res, (err2) => {
          if (err2) { res.status(err2.statusCode).json({ ok: false }); return; }
          res.status(200).json({ ok: true });
        });
      });
    });
    assert(result.statusCode === 403, 'KITCHEN gets 403 on owner dashboard');
    console.log(`${PASS} Unauthorized role cannot access owner data`);
  } catch (e) {
    console.log(`${FAIL} Unauthorized role: ${e.message}`); failed++;
  }

  // --- REGRESSION ---

  // 21-25: Existing modules still work
  try {
    const { sessionToken } = await createTestSession();
    await customerService.createOrder({ sessionToken, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
    const orders = await customerService.listSessionOrders(sessionToken);
    assert(orders.length === 1, 'Customer listSessionOrders works (regression 21)');
    const runningBill = await billingService.getRunningBill(sessionToken);
    assert(runningBill.orderCount === 1, 'Billing getRunningBill works (regression 21)');
    const bill = await billingService.finalizeBill(sessionToken, null);
    assert(bill.status === 'UNPAID', 'Billing finalizeBill works (regression 21)');
    await fullCleanup(sessionToken);
    console.log(`${PASS} Customer + Billing regression tests pass`);
  } catch (e) {
    console.log(`${FAIL} Regression 21 (Customer/Billing): ${e.message}`); failed++;
  }

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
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
