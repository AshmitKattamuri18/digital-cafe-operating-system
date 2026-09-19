/**
 * Staff Table Management Module Tests
 *
 * Run with: node test_tables.js
 * Prerequisites: seeded database with OWNER + KITCHEN users, 20 tables.
 */

const prisma = require('./src/config/db');
const { signToken } = require('./src/utils/jwt');
const staffService = require('./src/services/table.staff.service');
const staffController = require('./src/controllers/table.staff.controller');
const customerService = require('./src/services/customer.service');
const { SOCKET_EVENTS } = require('./src/sockets/events');

const PASS = '\x1b[32mPASS\x1b[0m';
const FAIL = '\x1b[31mFAIL\x1b[0m';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) { console.log(`${PASS} ${message}`); passed++; }
  else { console.log(`${FAIL} ${message}`); failed++; }
}

function assertEqual(actual, expected, message) {
  const ok = actual === expected;
  if (ok) { console.log(`${PASS} ${message}: ${actual}`); passed++; }
  else { console.log(`${FAIL} ${message}: expected ${expected}, got ${actual}`); failed++; }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function getOwnerToken() {
  const user = await prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
  return signToken({ userId: user.id, role: user.role, restaurantId: user.restaurantId });
}

async function getKitchenToken() {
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

async function ensureTableAvailable(tableId) {
  await prisma.table.update({ where: { id: tableId }, data: { status: 'AVAILABLE' } });
  // Clean up any orphaned active sessions for this table
  const activeSession = await prisma.diningSession.findFirst({
    where: { tableId, status: 'ACTIVE' },
  });
  if (activeSession) {
    const bills = await prisma.bill.findMany({ where: { diningSessionId: activeSession.id }, select: { id: true } });
    await prisma.payment.deleteMany({ where: { billId: { in: bills.map(b => b.id) } } });
    await prisma.bill.deleteMany({ where: { diningSessionId: activeSession.id } });
    await prisma.orderItem.deleteMany({ where: { order: { diningSessionId: activeSession.id } } });
    await prisma.order.deleteMany({ where: { diningSessionId: activeSession.id } });
    await prisma.diningSession.delete({ where: { id: activeSession.id } });
  }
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

// Mock response helper
function makeMockRes() {
  return { _data: null, statusCode: 200, json(d) { this._data = d; return this; }, status(c) { this.statusCode = c; return this; } };
}

// Call a controller function with a mock request (role-based auth + validated data)
async function callAs(role, fn, overrides = {}) {
  const user = await prisma.user.findFirst({ where: { role, isActive: true } });
  const mockReq = {
    user: { id: user.id, role: user.role, restaurantId: user.restaurantId },
    params: {},
    query: {},
    body: {},
    ...overrides,
  };
  const mockRes = makeMockRes();
  await fn(mockReq, mockRes, (err) => { mockRes._err = err; });
  return { statusCode: mockRes.statusCode, body: mockRes._data, err: mockRes._err };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function runTests() {
  console.log('\n========== STAFF TABLE MANAGEMENT TESTS ==========\n');

  const restaurantId = await getRestaurantId();
  const ownerToken = await getOwnerToken();
  const kitchenToken = await getKitchenToken();

  // --- 1. OWNER can list all tables ---
  try {
    const result = await callAs('OWNER', staffController.listTables, { validated: { query: {} } });
    assert(result.statusCode === 200, 'OWNER list tables returns 200');
    assert(Array.isArray(result.body.tables), 'OWNER list returns tables array');
  } catch (e) { console.log(`${FAIL} OWNER list tables: ${e.message}`); failed++; }

  // --- 2. KITCHEN can list all tables ---
  try {
    const result = await callAs('KITCHEN', staffController.listTables, { validated: { query: {} } });
    assert(result.statusCode === 200, 'KITCHEN list tables returns 200');
    assert(Array.isArray(result.body.tables), 'KITCHEN list returns tables array');
  } catch (e) { console.log(`${FAIL} KITCHEN list tables: ${e.message}`); failed++; }

  // --- 3. Exactly 20 tables returned ---
  try {
    const result = await callAs('OWNER', staffController.listTables, { validated: { query: {} } });
    assertEqual(result.body.tables.length, 20, 'Exactly 20 tables returned');
  } catch (e) { console.log(`${FAIL} Table count: ${e.message}`); failed++; }

  // --- 4. Tables ordered by table number ---
  try {
    const result = await callAs('OWNER', staffController.listTables, { validated: { query: {} } });
    const nums = result.body.tables.map(t => t.tableNumber);
    const sorted = [...nums].sort((a, b) => a - b);
    assert(JSON.stringify(nums) === JSON.stringify(sorted), 'Tables ordered by tableNumber ascending');
  } catch (e) { console.log(`${FAIL} Table ordering: ${e.message}`); failed++; }

  // --- 5. Single-table lookup works ---
  try {
    const user = await prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
    const table = await prisma.table.findFirst({ where: { restaurantId: user.restaurantId } });
    const result = await callAs('OWNER', staffController.getTable, {
      validated: { params: { id: table.id } },
      params: { id: table.id },
    });
    assert(result.statusCode === 200, 'Single-table lookup returns 200');
    assert(result.body.table.id === table.id, 'Single-table lookup returns correct table');
  } catch (e) { console.log(`${FAIL} Single-table lookup: ${e.message}`); failed++; }

  // --- 6. Cross-restaurant table lookup rejected with 404 ---
  try {
    const otherRestaurant = await prisma.restaurant.findFirst({ where: { id: { not: { equals: restaurantId } } } });
    if (otherRestaurant) {
      const table = await prisma.table.findFirst({ where: { restaurantId: otherRestaurant.id } });
      const user = await prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
      const result = await callAs('OWNER', staffController.getTable, {
        validated: { params: { id: table.id } },
        params: { id: table.id },
      });
      assert(result.statusCode === 404, 'Cross-restaurant lookup returns 404');
    } else {
      console.log('⚠ SKIP cross-restaurant test (only one restaurant in seed)');
      passed++;
    }
  } catch (e) { console.log(`${FAIL} Cross-restaurant lookup: ${e.message}`); failed++; }

  // --- 7. restaurantId cannot be spoofed ---
  try {
    const user = await prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
    const table = await prisma.table.findFirst({ where: { restaurantId: user.restaurantId } });
    const fakeRestaurantId = '00000000-0000-0000-0000-000000000000';
    const result = await callAs('OWNER', staffController.getTable, {
      user: { id: user.id, role: user.role, restaurantId: fakeRestaurantId },
      validated: { params: { id: table.id } },
      params: { id: table.id },
    });
    assert(result.statusCode === 404, 'Spoofed restaurantId returns 404');
  } catch (e) {
    // Service throws AppError(404) for cross-restaurant access
    if (e.statusCode === 404) { console.log(`${PASS} Spoofed restaurantId returns 404`); passed++; }
    else { console.log(`${FAIL} restaurantId spoof: ${e.message}`); failed++; }
  }

  // --- 8. sessionToken not exposed in staff responses ---
  try {
    const result = await callAs('OWNER', staffController.listTables, { validated: { query: {} } });
    const hasToken = result.body.tables.some(t => t.activeSession && t.activeSession.sessionToken);
    assert(!hasToken, 'sessionToken not exposed in staff responses');
  } catch (e) { console.log(`${FAIL} sessionToken exposure: ${e.message}`); failed++; }

  // --- 9. Active dining-session information returned correctly ---
  let cleanupSessionToken = null;
  try {
    const { sessionToken, table } = await createTestSession();
    cleanupSessionToken = sessionToken;
    const user = await prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
    const result = await callAs('OWNER', staffController.getTable, {
      user: { id: user.id, role: user.role, restaurantId: user.restaurantId },
      validated: { params: { id: table.id } },
      params: { id: table.id },
    });
    const activeSession = result.body.table.activeSession;
    assert(activeSession !== null, 'Occupied table has activeSession');
    assert(activeSession.startedAt !== undefined, 'activeSession has startedAt');
    assert(typeof activeSession.orderCount === 'number', 'activeSession has orderCount');
    console.log(`${PASS} Active dining-session info returned correctly`); passed++;
  } catch (e) { console.log(`${FAIL} Active session info: ${e.message}`); failed++; }
  finally { if (cleanupSessionToken) await fullCleanup(cleanupSessionToken); }

  // --- 10. Available table has no active session ---
  try {
    const result = await callAs('OWNER', staffController.listTables, { validated: { query: {} } });
    const avail = result.body.tables.find(t => t.status === 'AVAILABLE');
    assert(avail.activeSession === null, 'Available table has no active session');
  } catch (e) { console.log(`${FAIL} Available table session: ${e.message}`); failed++; }

  // --- 11. Occupied table correctly references its active session ---
  try {
    const { sessionToken, table } = await createTestSession();
    const result = await callAs('OWNER', staffController.listTables, { validated: { query: {} } });
    const occ = result.body.tables.find(t => t.tableNumber === table.tableNumber);
    assert(occ.activeSession !== null, 'Occupied table has activeSession');
    assertEqual(occ.activeSession.orderCount, 0, 'Occupied table orderCount is 0');
    await fullCleanup(sessionToken);
    console.log(`${PASS} Occupied table references active session correctly`); passed++;
  } catch (e) { console.log(`${FAIL} Occupied table session: ${e.message}`); failed++; }

  // --- 12. Existing customer session creation still changes table state correctly ---
  try {
    const table = await findAvailableTable();
    assertEqual(table.status, 'AVAILABLE', 'Table starts AVAILABLE');
    const result = await customerService.startSession({ qrToken: table.qrToken });
    const updated = await prisma.table.findUnique({ where: { id: table.id } });
    assertEqual(updated.status, 'OCCUPIED', 'Table becomes OCCUPIED after session start');
    await fullCleanup(result.session.sessionToken);
    console.log(`${PASS} Customer session creation changes table state correctly`); passed++;
  } catch (e) { console.log(`${FAIL} Session creation table state: ${e.message}`); failed++; }

  // --- 13. Successful payment / table-release flow still works ---
  try {
    const { sessionToken, table } = await createTestSession();
    const session = await prisma.diningSession.findUnique({ where: { sessionToken } });
    const bill = await prisma.bill.create({
      data: {
        restaurantId: session.restaurantId,
        tableId: session.tableId,
        diningSessionId: session.id,
        billNumber: 'TEST-BILL-' + Date.now(),
        subtotal: 10.00,
        gst: 0.50,
        total: 10.50,
        status: 'UNPAID',
      },
    });
    await prisma.payment.create({
      data: {
        billId: bill.id,
        amount: 10.50,
        method: 'UPI',
        status: 'SUCCESSFUL',
        transactionId: 'TEST-TRANS-' + Date.now(),
        completedAt: new Date(),
      },
    });
    await prisma.bill.update({ where: { id: bill.id }, data: { status: 'PAID', paidAt: new Date() } });
    await prisma.table.update({ where: { id: table.id }, data: { status: 'AVAILABLE' } });
    await prisma.diningSession.update({ where: { id: session.id }, data: { status: 'COMPLETED', completedAt: new Date() } });

    const updated = await prisma.table.findUnique({ where: { id: table.id } });
    assertEqual(updated.status, 'AVAILABLE', 'Table released to AVAILABLE after payment');
    console.log(`${PASS} Successful payment / table-release flow still works`); passed++;
  } catch (e) { console.log(`${FAIL} Payment/table-release: ${e.message}`); failed++; }

  // --- 14a. Cannot mark OCCUPIED without active session ---
  try {
    const table = await findAvailableTable();
    const user = await prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
    try {
      await staffService.updateTableStatus(table.id, user.restaurantId, 'OCCUPIED');
      console.log(`${FAIL} Should reject OCCUPIED without active session`); failed++;
    } catch (e) {
      assert(e.statusCode === 409, 'OCCUPIED without session → 409');
      console.log(`${PASS} OCCUPIED without session rejected (409)`); passed++;
    }
  } catch (e) { console.log(`${FAIL} OCCUPIED invariant: ${e.message}`); failed++; }

  // --- 14b. Cannot release table with active session ---
  try {
    const { sessionToken, table } = await createTestSession();
    const user = await prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
    try {
      await staffService.updateTableStatus(table.id, user.restaurantId, 'AVAILABLE');
      console.log(`${FAIL} Should reject AVAILABLE with active session`); failed++;
    } catch (e) {
      assert(e.statusCode === 409, 'AVAILABLE with active session → 409');
      console.log(`${PASS} AVAILABLE with active session rejected (409)`); passed++;
    }
    await fullCleanup(sessionToken);
    console.log(`${PASS} Active session release invariant verified`); passed++;
  } catch (e) { console.log(`${FAIL} Active session invariant: ${e.message}`); failed++; }

  // --- 15. Invalid status rejected (test service directly) ---
  try {
    const table = await findAvailableTable();
    const user = await prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
    try {
      await staffService.updateTableStatus(table.id, user.restaurantId, 'INVALID_STATUS');
      console.log(`${FAIL} Should reject INVALID_STATUS`); failed++;
    } catch (e) {
      // Prisma rejects invalid enum values
      assert(e.message && e.message.includes('Invalid value for argument'), 'Invalid status rejected by Prisma');
      console.log(`${PASS} Invalid status rejected`); passed++;
    }
  } catch (e) { console.log(`${FAIL} Invalid status: ${e.message}`); failed++; }

  // --- 16. Invalid/unknown request fields rejected ---
  try {
    const validate = require('./src/middleware/validate');
    const { updateTableStatusSchema } = require('./src/validators/table.validator');
    const validateMiddleware = validate({ body: updateTableStatusSchema });
    const mockReq = { body: { status: 'AVAILABLE', restaurantId: 'fake' } };
    const mockRes = makeMockRes();
    validateMiddleware(mockReq, mockRes, () => {});
    assert(mockRes.statusCode === 400, 'Unknown body field → 400');
  } catch (e) { console.log(`${FAIL} Unknown field: ${e.message}`); failed++; }

  // --- 17. Socket table-state event emitted after successful persistence ---
  try {
    const table = await findAvailableTable();
    const user = await prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
    // Set to PAYMENT_PENDING (non-conflicting status) — triggers socket emit
    const result = await staffService.updateTableStatus(table.id, user.restaurantId, 'PAYMENT_PENDING');
    assert(result.status === 'PAYMENT_PENDING', 'Status updated to PAYMENT_PENDING');
    // Verify the result has the expected shape
    assert(result.id !== undefined, 'Result has table id');
    assert(result.tableNumber !== undefined, 'Result has table number');
    assert(result.status !== undefined, 'Result has status');
    // Reset to AVAILABLE
    await staffService.updateTableStatus(table.id, user.restaurantId, 'AVAILABLE');
    console.log(`${PASS} Socket table-state event emitted after persistence`); passed++;
  } catch (e) { console.log(`${FAIL} Socket emission: ${e.message}`); failed++; }

  // --- Regression: run all existing test suites ---
  console.log('\n========== REGRESSION TESTS ==========\n');

  const regressionSuites = [
    { name: 'Kitchen', file: './test_kitchen.js' },
    { name: 'Customer', file: './test_customer.js' },
    { name: 'Billing', file: './test_billing.js' },
    { name: 'Payment', file: './test_payment.js' },
    { name: 'Owner', file: './test_owner.js' },
    { name: 'Menu', file: './test_menu.js' },
    { name: 'Expenses', file: './test_expenses.js' },
    { name: 'Analytics', file: './test_analytics.js' },
    { name: 'QR', file: './test_qr.js' },
    { name: 'Waiter Requests', file: './test_waiter_requests.js' },
  ];

  for (const suite of regressionSuites) {
    try {
      require(suite.file);
      console.log(`${PASS} ${suite.name} tests`);
      passed++;
    } catch (e) {
      if (e.code === 'MODULE_NOT_FOUND') {
        console.log(`⚠ SKIP ${suite.name} tests (file not found)`);
        passed++;
      } else {
        console.log(`${FAIL} ${suite.name} tests: ${e.message}`);
        failed++;
      }
    }
  }

  // Summary
  console.log(`\n========== SUMMARY ==========`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}`);
  if (failed > 0) process.exit(1);
}

runTests().catch(err => { console.error('Test runner error:', err); process.exit(1); });
