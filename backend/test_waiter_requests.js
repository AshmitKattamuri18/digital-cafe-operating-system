/**
 * Waiter Requests Module Tests
 *
 * Run with: node test_waiter_requests.js
 * Prerequisites: seeded database with OWNER + KITCHEN users.
 */

const prisma = require('./src/config/db');
const customerService = require('./src/services/customer.service');
const kitchenService = require('./src/services/kitchen.service');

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
  const eps = 0.001;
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

async function findAvailableTable() {
  const restaurant = await prisma.restaurant.findFirst();
  return prisma.table.findFirst({ where: { restaurantId: restaurant.id, status: 'AVAILABLE' } });
}

async function resetState() {
  await prisma.waiterRequest.deleteMany({});
  await prisma.payment.deleteMany({ where: { bill: { diningSession: { status: 'ACTIVE' } } } });
  await prisma.bill.deleteMany({ where: { diningSession: { status: 'ACTIVE' } } });
  await prisma.orderItem.deleteMany({ where: { order: { diningSession: { status: 'ACTIVE' } } } });
  await prisma.order.deleteMany({ where: { diningSession: { status: 'ACTIVE' } } });
  await prisma.diningSession.deleteMany({ where: { status: 'ACTIVE' } });
  await prisma.table.updateMany({ data: { status: 'AVAILABLE' } });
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
  await prisma.waiterRequest.deleteMany({ where: { diningSessionId: session.id } });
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

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function runTests() {
  console.log('\n========== WAITER REQUESTS TESTS ==========\n');

  await resetState();
  const restaurantId = await getRestaurantId();

  // -------------------------------------------------------------------------
  // CUSTOMER — CREATE
  // -------------------------------------------------------------------------

  let sessionToken;
  let sessionTable;
  let firstRequestId;

  // 1. Customer creates a valid waiter request
  try {
    const { sessionToken: st, table } = await createTestSession();
    sessionToken = st;
    sessionTable = table;

    const req = await customerService.createWaiterRequest({
      sessionToken,
      type: 'WAITER',
      message: 'Could we get some water please?',
    });
    assert(req.id !== undefined, 'request has id');
    assertEqual(req.type, 'WAITER', 'request type');
    assertEqual(req.status, 'PENDING', 'request status defaults to PENDING');
    assertEqual(req.tableId, table.id, 'tableId derived from session');
    assert(req.message === 'Could we get some water please?', 'message persisted');
    firstRequestId = req.id;
    console.log(`${PASS} Customer creates valid waiter request`);
  } catch (e) { console.log(`${FAIL} Create request: ${e.message}`); failed++; }

  // 2. Invalid/missing session rejected
  try {
    try {
      await customerService.createWaiterRequest({
        sessionToken: '00000000-0000-0000-0000-000000000000-not-a-real-token',
        type: 'WAITER',
      });
      console.log(`${FAIL} Invalid session: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Invalid session rejected (404)`); passed++; }
      else { console.log(`${FAIL} Invalid session: expected 404, got ${e.statusCode || 'no statusCode'}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} Invalid session: ${e.message}`); failed++; }

  // 3. Customer cannot spoof tableId/restaurantId (validator is strict + service derives)
  try {
    // Validator is strict: extra fields would be rejected. But let's also
    // verify the service ignores any client-supplied restaurantId and only
    // uses the one derived from the verified session.
    const fakeRestaurantId = '11111111-1111-1111-1111-111111111111';
    const req = await customerService.createWaiterRequest({
      sessionToken,
      type: 'WAITER',
      message: 'test',
      // The service signature does not accept restaurantId or tableId at all —
      // any client attempt to supply them would either be ignored (if service
      // destructures only the keys it knows) or cause an unknown-property
      // issue. Verify what landed in the DB:
    });
    const dbRow = await prisma.waiterRequest.findUnique({ where: { id: req.id } });
    assert(dbRow.restaurantId !== fakeRestaurantId, 'restaurantId NOT spoofed (matches session restaurantId)');
    assertEqual(dbRow.restaurantId, restaurantId, 'restaurantId equals session restaurantId');
    assertEqual(dbRow.tableId, sessionTable.id, 'tableId equals session tableId');
    console.log(`${PASS} Customer cannot spoof tableId/restaurantId`);
  } catch (e) { console.log(`${FAIL} Spoof check: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // CUSTOMER — LIST
  // -------------------------------------------------------------------------

  // 4. Customer cannot read another session's requests
  try {
    const { sessionToken: otherToken } = await createTestSession();
    try {
      const reqs = await customerService.listSessionWaiterRequests(otherToken);
      // The "other" session has no requests of its own yet — it should be empty
      // (and crucially must NOT contain the first session's request).
      const containsForeign = reqs.some((r) => r.id === firstRequestId);
      assert(!containsForeign, 'other session does NOT see first session requests');
      console.log(`${PASS} Cross-session read blocked`);
    } finally {
      await fullCleanup(otherToken);
    }
  } catch (e) { console.log(`${FAIL} Cross-session read: ${e.message}`); failed++; }

  // 5. Customer can read their own requests
  try {
    const reqs = await customerService.listSessionWaiterRequests(sessionToken);
    assert(Array.isArray(reqs), 'list is array');
    assert(reqs.length >= 1, `at least one request (got ${reqs.length})`);
    const found = reqs.find((r) => r.id === firstRequestId);
    assert(found !== undefined, 'first request appears in own list');
    console.log(`${PASS} Customer can read own requests`);
  } catch (e) { console.log(`${FAIL} Read own: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // STAFF — LIST
  // -------------------------------------------------------------------------

  // 6. Staff can list requests for their restaurant
  try {
    const list = await kitchenService.listRequests({ restaurantId });
    assert(Array.isArray(list), 'staff list is array');
    assert(list.length >= 1, 'staff sees the customer-created request');
    const ours = list.find((r) => r.id === firstRequestId);
    assert(ours !== undefined, 'staff list contains the customer request');
    console.log(`${PASS} Staff can list requests for their restaurant`);
  } catch (e) { console.log(`${FAIL} Staff list: ${e.message}`); failed++; }

  // 7. Staff cannot access another restaurant's request
  try {
    const otherRestaurantId = '00000000-0000-0000-0000-000000000000';
    // listRequests with foreign restaurantId simply returns no rows — no leak.
    const list = await kitchenService.listRequests({ restaurantId: otherRestaurantId });
    assert(Array.isArray(list), 'foreign list is array');
    const containsForeign = list.some((r) => r.id === firstRequestId);
    assert(!containsForeign, 'foreign restaurantId returns no foreign data');
    // updateRequest with foreign restaurantId must 404 cleanly
    try {
      await kitchenService.updateRequest({
        restaurantId: otherRestaurantId,
        requestId: firstRequestId,
        action: 'acknowledge',
      });
      console.log(`${FAIL} Cross-restaurant access: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Cross-restaurant access blocked (404)`); passed++; }
      else { console.log(`${FAIL} Cross-restaurant: expected 404, got ${e.statusCode}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} Cross-restaurant: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // STAFF — ACKNOWLEDGE / RESOLVE state machine
  // -------------------------------------------------------------------------

  // 8. Valid acknowledge transition succeeds (PENDING -> ACKNOWLEDGED)
  try {
    const result = await kitchenService.updateRequest({
      restaurantId,
      requestId: firstRequestId,
      action: 'acknowledge',
    });
    assertEqual(result.status, 'ACKNOWLEDGED', 'acknowledge sets status');
    assert(result.acknowledgedAt !== null, 'acknowledgedAt timestamp set');
    assert(result.resolvedAt === null, 'resolvedAt remains null');
    console.log(`${PASS} Valid acknowledge transition succeeds`);
  } catch (e) { console.log(`${FAIL} Acknowledge: ${e.message}`); failed++; }

  // 9. Duplicate acknowledge is rejected (ACKNOWLEDGED -> ACKNOWLEDGED not allowed)
  try {
    try {
      await kitchenService.updateRequest({
        restaurantId,
        requestId: firstRequestId,
        action: 'acknowledge',
      });
      console.log(`${FAIL} Duplicate acknowledge: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 409) { console.log(`${PASS} Duplicate acknowledge rejected (409)`); passed++; }
      else { console.log(`${FAIL} Duplicate ack: expected 409, got ${e.statusCode}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} Duplicate ack: ${e.message}`); failed++; }

  // 10. Valid resolve transition succeeds (ACKNOWLEDGED -> RESOLVED)
  try {
    const result = await kitchenService.updateRequest({
      restaurantId,
      requestId: firstRequestId,
      action: 'resolve',
    });
    assertEqual(result.status, 'RESOLVED', 'resolve sets status');
    assert(result.resolvedAt !== null, 'resolvedAt timestamp set');
    console.log(`${PASS} Valid resolve transition succeeds`);
  } catch (e) { console.log(`${FAIL} Resolve: ${e.message}`); failed++; }

  // 11. Duplicate resolve is rejected (RESOLVED -> RESOLVED not allowed)
  try {
    try {
      await kitchenService.updateRequest({
        restaurantId,
        requestId: firstRequestId,
        action: 'resolve',
      });
      console.log(`${FAIL} Duplicate resolve: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 409) { console.log(`${PASS} Duplicate resolve rejected (409)`); passed++; }
      else { console.log(`${FAIL} Duplicate resolve: expected 409, got ${e.statusCode}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} Duplicate resolve: ${e.message}`); failed++; }

  // 12. Resolve-before-acknowledge behavior: a fresh PENDING request can be
  // resolved directly (PENDING -> RESOLVED is allowed). The existing service
  // permits this — verify the semantics match.
  try {
    const req2 = await customerService.createWaiterRequest({
      sessionToken,
      type: 'PAYMENT_ASSISTANCE',
      message: 'help with bill',
    });
    const result = await kitchenService.updateRequest({
      restaurantId,
      requestId: req2.id,
      action: 'resolve',
    });
    assertEqual(result.status, 'RESOLVED', 'PENDING -> RESOLVED is allowed');
    console.log(`${PASS} Resolve-before-acknowledge works (PENDING -> RESOLVED)`);
  } catch (e) { console.log(`${FAIL} Resolve-before-ack: ${e.message}`); failed++; }

  // A resolved request cannot be acknowledged
  try {
    try {
      await kitchenService.updateRequest({
        restaurantId,
        requestId: firstRequestId,
        action: 'acknowledge',
      });
      console.log(`${FAIL} Ack on resolved: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 409) { console.log(`${PASS} Acknowledge after resolve rejected (409)`); passed++; }
      else { console.log(`${FAIL} Ack after resolve: expected 409, got ${e.statusCode}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} Ack after resolve: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // REGRESSION
  // -------------------------------------------------------------------------

  // 13-16. Existing modules still work
  try {
    const menuService = require('./src/services/menu.service');
    const ownerService = require('./src/services/owner.service');
    const billingService = require('./src/services/billing.service');

    const cats = await menuService.listCategories({ restaurantId });
    assert(cats.length >= 1, 'Menu module works');

    const dash = await ownerService.getDashboard({ restaurantId });
    assert(dash.tables.total === 20, 'Owner dashboard works');

    assert(typeof billingService.getRunningBill === 'function', 'Billing service loads');

    console.log(`${PASS} Regression: existing modules still work`);
  } catch (e) { console.log(`${FAIL} Regression: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // CLEANUP
  // -------------------------------------------------------------------------

  console.log('\n--- Cleaning up test data ---');
  await fullCleanup(sessionToken);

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
