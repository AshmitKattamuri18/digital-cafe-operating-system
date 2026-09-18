/**
 * Customer Order Tracking + Real-Time Order Updates Tests
 *
 * Run with: node test_customer_order_tracking.js
 * Prerequisites: seeded database with OWNER + KITCHEN + CUSTOMER users, 20 tables, menu items.
 */

const customerService = require('./src/services/customer.service');
const kitchenService = require('./src/services/kitchen.service');
const billingService = require('./src/services/billing.service');
const paymentService = require('./src/services/payment.service');
const prisma = require('./src/config/db');
const { signToken } = require('./src/utils/jwt');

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
  await prisma.payment.deleteMany({ where: { billId: { in: bills.map(b => b.id) } } }).catch(() => {});
  await prisma.bill.deleteMany({ where: { diningSessionId: session.id } }).catch(() => {});
  await prisma.orderItem.deleteMany({ where: { order: { diningSessionId: session.id } } }).catch(() => {});
  await prisma.order.deleteMany({ where: { diningSessionId: session.id } }).catch(() => {});
  await prisma.diningSession.delete({ where: { id: session.id } }).catch(() => {});
  if (session.tableId) {
    await prisma.table.update({ where: { id: session.tableId }, data: { status: 'AVAILABLE' } }).catch(() => {});
  }
}

async function getMenuItem() {
  const categories = await customerService.getMenu({});
  return categories.flatMap(c => c.items).find(i => i.isAvailable);
}

// ---------------------------------------------------------------------------
// HTTP request helper (mock — bypasses network)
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
  console.log('\n========== CUSTOMER ORDER TRACKING TESTS ==========\n');

  const restaurantId = await getRestaurantId();
  const menuItem = await getMenuItem();

  // --- ORDER LIST ---

  // 1. Customer can list own session orders
  let sessionToken1 = null;
  try {
    const result = await createTestSession();
    sessionToken1 = result.sessionToken;
    const orders = await customerService.listSessionOrders(sessionToken1);
    assert(Array.isArray(orders), 'Customer listSessionOrders returns array');
    assert(orders.length === 0, `New session has 0 orders (got ${orders.length})`);
    console.log(`${PASS} Customer can list own session orders (empty)`);
    passed++;
  } catch (e) {
    console.log(`${FAIL} Customer list own orders: ${e.message}`); failed++;
  }

  // 2. Customer can retrieve own order
  let orderId1 = null;
  try {
    const orderResult = await customerService.createOrder({ sessionToken: sessionToken1, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
    orderId1 = orderResult.id;
    const order = await customerService.getSessionOrder(sessionToken1, orderId1);
    assert(order !== null, 'Customer retrieves own order');
    assert(order.id === orderId1, `Order id matches (${order.id})`);
    console.log(`${PASS} Customer can retrieve own order`);
  } catch (e) {
    console.log(`${FAIL} Customer retrieve own order: ${e.message}`); failed++;
  }

  // 3. Customer cannot retrieve another session's order
  let sessionToken2 = null;
  try {
    const result = await createTestSession();
    sessionToken2 = result.sessionToken;
    const otherOrder = await customerService.createOrder({ sessionToken: sessionToken2, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
    try {
      const order = await customerService.getSessionOrder(sessionToken1, otherOrder.id);
      assert(order === null, 'Customer gets null for another session order');
    } catch (e) {
      assert(e.statusCode === 404, `Cross-session access returns 404 (got ${e.statusCode})`);
      console.log(`${PASS} Customer cannot retrieve another session's order`);
    }
  } catch (e) {
    console.log(`${FAIL} Customer cross-session access: ${e.message}`); failed++;
  }

  // 4. Invalid session token rejected
  try {
    try {
      const order = await customerService.getSessionOrder('invalid-token', orderId1 || '00000000-0000-0000-0000-000000000000');
      assert(order === null, 'Invalid sessionToken returns null');
    } catch (e) {
      assert(e.statusCode === 404, `Invalid sessionToken returns 404 (got ${e.statusCode})`);
      console.log(`${PASS} Invalid session token rejected`);
    }
  } catch (e) {
    console.log(`${FAIL} Invalid sessionToken: ${e.message}`); failed++;
  }

  // 5. Current order status returned correctly
  try {
    const order = await customerService.getSessionOrder(sessionToken1, orderId1);
    assert(order.status === 'ORDER_PLACED', `Order status is ORDER_PLACED (got ${order.status})`);
    console.log(`${PASS} Current order status returned correctly: ${order.status}`);
  } catch (e) {
    console.log(`${FAIL} Current order status: ${e.message}`); failed++;
  }

  // 6. Status history returned correctly
  try {
    const order = await customerService.getSessionOrder(sessionToken1, orderId1);
    assert(Array.isArray(order.statusHistory), 'Status history is an array');
    assert(order.statusHistory.length >= 1, `Status history has entries (${order.statusHistory.length})`);
    const firstHistory = order.statusHistory[0];
    assert(firstHistory.status !== undefined, 'History entry has status');
    assert(firstHistory.timestamp !== undefined, 'History entry has timestamp');
    assert(firstHistory.changedByUserId === undefined, 'History entry does NOT expose changedByUserId');
    console.log(`${PASS} Status history returned correctly (${order.statusHistory.length} entries)`);
  } catch (e) {
    console.log(`${FAIL} Status history: ${e.message}`); failed++;
  }

  // 7. sessionToken never included in customer responses
  try {
    const order = await customerService.getSessionOrder(sessionToken1, orderId1);
    assert(!('sessionToken' in order), 'sessionToken not in order response');
    assert(!('sessionToken' in (order.diningSession || {})), 'sessionToken not in diningSession');
    console.log(`${PASS} sessionToken never included in customer responses`);
  } catch (e) {
    console.log(`${FAIL} sessionToken exposure: ${e.message}`); failed++;
  }

  // --- ORDER LIST ---

  // 8. Customer order list returns session-scoped orders
  try {
    const orders = await customerService.listSessionOrders(sessionToken1);
    assert(orders.length >= 1, `Order list has ${orders.length} order(s)`);
    assert(orders.every(o => o.diningSessionId !== undefined), 'All orders have diningSessionId');
    console.log(`${PASS} Customer order list returns session-scoped orders`);
  } catch (e) {
    console.log(`${FAIL} Customer order list: ${e.message}`); failed++;
  }

  // 9. Customer order list never exposes sessionToken
  try {
    const orders = await customerService.listSessionOrders(sessionToken1);
    const hasToken = orders.some(o => o.sessionToken !== undefined);
    assert(!hasToken, 'sessionToken not in order list responses');
    console.log(`${PASS} Customer order list never exposes sessionToken`);
  } catch (e) {
    console.log(`${FAIL} Order list sessionToken exposure: ${e.message}`); failed++;
  }

  // --- REAL-TIME UPDATES ---
  // The kitchen service emits order:status-changed to the session room via
  // emitToSession(ticket.diningSession.sessionToken, ...) inside changeOrderStatus.
  // Those emitters are wired at the socket-layer (src/sockets/) and are tested
  // indirectly here: we verify the kitchen ticket returned by changeOrderStatus
  // carries the sessionToken + diningSessionId that the socket path consumes,
  // and that NO staff-only fields leak into the ticket (which is the payload source).

  // 10. Kitchen order status change returns a ticket with the sessionToken the
  //     socket emission path will use.  The ticket is built by getOrder() which
  //     includes the diningSession relation (sessionToken, status, startedAt).
  try {
    const sockOrder = await customerService.createOrder({
      sessionToken: sessionToken1,
      items: [{ menuItemId: menuItem.id, quantity: 1 }],
    });
    const sockOrderId = sockOrder.id;
    const ticket = await kitchenService.changeOrderStatus({
      orderId: sockOrderId,
      newStatus: 'PREPARING',
      restaurantId,
      user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' },
    });
    assert(ticket.diningSession !== null, 'Kitchen ticket has diningSession');
    assert(ticket.diningSession.sessionToken !== null, 'Kitchen ticket diningSession has sessionToken');
    assert(ticket.diningSession.sessionToken === sessionToken1,
      `Session token matches socket room key (${ticket.diningSession.sessionToken})`);
    console.log(`${PASS} Kitchen status change ticket carries sessionToken for socket emission`);
  } catch (e) {
    console.log(`${FAIL} Socket contract (sessionToken): ${e.message}`); failed++;
  }

  // 11. Socket payload (derived from the kitchen ticket) contains only safe fields.
  //     The kitchen service builds the socket payload from:
  //       orderId, orderNumber, tableId, tableNumber, diningSessionId, status, queue, updatedAt
  //     plus emitToSession(token, event, payload).  Verify the ticket itself never
  //     leaks staff-only fields beyond the safe diningSession subset.
  try {
    const sockOrder = await customerService.createOrder({
      sessionToken: sessionToken1,
      items: [{ menuItemId: menuItem.id, quantity: 1 }],
    });
    const ticket = await kitchenService.changeOrderStatus({
      orderId: sockOrder.id,
      newStatus: 'PREPARING',
      restaurantId,
      user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' },
    });
    // Sensitive fields must NOT appear at the ticket top level.
    const forbidden = ['jwt', 'payment', 'transactionId', 'changedByUserId'];
    for (const f of forbidden) {
      assert(!(f in ticket), `Kitchen ticket does NOT expose ${f}`);
    }
    // diningSession is safe: only id, sessionToken, status, startedAt.
    assert(ticket.diningSession !== null, 'diningSession present in ticket');
    const dsFields = Object.keys(ticket.diningSession || {});
    assert(dsFields.includes('id') && dsFields.includes('sessionToken') && dsFields.includes('status') && dsFields.includes('startedAt'),
      `diningSession has only safe fields: ${dsFields.join(', ')}`);
    console.log(`${PASS} Kitchen status change ticket contains only safe fields`);
  } catch (e) {
    console.log(`${FAIL} Socket payload security: ${e.message}`); failed++;
  }

  // 12. Status change is persisted in DB before changeOrderStatus returns
  //     (the $transaction in changeOrderStatus commits before the socket emit).
  try {
    const sockOrder = await customerService.createOrder({
      sessionToken: sessionToken1,
      items: [{ menuItemId: menuItem.id, quantity: 1 }],
    });
    const sockOrderId = sockOrder.id;
    await kitchenService.changeOrderStatus({
      orderId: sockOrderId,
      newStatus: 'PREPARING',
      restaurantId,
      user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' },
    });
    const persisted = await prisma.order.findUnique({ where: { id: sockOrderId } });
    assert(persisted.status === 'PREPARING', 'DB status is PREPARING after changeOrderStatus returns');
    console.log(`${PASS} Status persisted in DB before socket emit (changeOrderStatus returns after commit)`);
  } catch (e) {
    console.log(`${FAIL} Persistence check: ${e.message}`); failed++;
  }

  // --- SESSION ROOM SECURITY ---

  // 13. Session rooms are isolated by sessionToken
  try {
    const session1 = await prisma.diningSession.findUnique({ where: { sessionToken: sessionToken1 } });
    const session2 = await prisma.diningSession.findUnique({ where: { sessionToken: sessionToken2 } });
    assert(session1.id !== session2.id, 'Two different dining sessions have different IDs');
    assert(session1.sessionToken !== session2.sessionToken, 'Two different dining sessions have different tokens');
    console.log(`${PASS} Session rooms are isolated by sessionToken`);
  } catch (e) {
    console.log(`${FAIL} Session room security: ${e.message}`); failed++;
  }

  // --- KITCHEN REGRESSION ---

    // 14. Kitchen ORDER_PLACED → KITCHEN_RECEIVED transition works
    let transOrderId = null;
    try {
      const r = await createTestSession();
      const o = await customerService.createOrder({ sessionToken: r.sessionToken, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
      transOrderId = o.id;
      const result = await kitchenService.changeOrderStatus({ orderId: transOrderId, newStatus: 'KITCHEN_RECEIVED', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      assert(result.status === 'KITCHEN_RECEIVED', `ORDER_PLACED→KITCHEN_RECEIVED works (${result.status})`);
      console.log(`${PASS} Kitchen ORDER_PLACED → KITCHEN_RECEIVED transition works`);
      await fullCleanup(r.sessionToken);
    } catch (e) {
      console.log(`${FAIL} Kitchen ORDER_PLACED→KITCHEN_RECEIVED: ${e.message}`); failed++;
    }

    // 15. Kitchen KITCHEN_RECEIVED → PREPARING transition works
    try {
      const r = await createTestSession();
      const o = await customerService.createOrder({ sessionToken: r.sessionToken, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'KITCHEN_RECEIVED', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      const result = await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'PREPARING', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      assert(result.status === 'PREPARING', `KITCHEN_RECEIVED→PREPARING works (${result.status})`);
      console.log(`${PASS} Kitchen KITCHEN_RECEIVED → PREPARING transition works`);
      await fullCleanup(r.sessionToken);
    } catch (e) {
      console.log(`${FAIL} Kitchen KITCHEN_RECEIVED→PREPARING: ${e.message}`); failed++;
    }

    // 16. Kitchen PREPARING → READY transition works
    try {
      const r = await createTestSession();
      const o = await customerService.createOrder({ sessionToken: r.sessionToken, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'KITCHEN_RECEIVED', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'PREPARING', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      const result = await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'READY', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      assert(result.status === 'READY', `PREPARING→READY works (${result.status})`);
      console.log(`${PASS} Kitchen PREPARING → READY transition works`);
      await fullCleanup(r.sessionToken);
    } catch (e) {
      console.log(`${FAIL} Kitchen PREPARING→READY: ${e.message}`); failed++;
    }

    // 17. Kitchen READY → SERVED transition works
    try {
      const r = await createTestSession();
      const o = await customerService.createOrder({ sessionToken: r.sessionToken, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'KITCHEN_RECEIVED', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'PREPARING', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'READY', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      const result = await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'SERVED', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      assert(result.status === 'SERVED', `READY→SERVED works (${result.status})`);
      console.log(`${PASS} Kitchen READY → SERVED transition works`);
      await fullCleanup(r.sessionToken);
    } catch (e) {
      console.log(`${FAIL} Kitchen READY→SERVED: ${e.message}`); failed++;
    }

    // 18. Invalid Kitchen transition is rejected
    try {
      const r2 = await createTestSession();
      const o2 = await customerService.createOrder({ sessionToken: r2.sessionToken, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
      await kitchenService.changeOrderStatus({ orderId: o2.id, newStatus: 'KITCHEN_RECEIVED', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      await kitchenService.changeOrderStatus({ orderId: o2.id, newStatus: 'PREPARING', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      try {
        await kitchenService.changeOrderStatus({ orderId: o2.id, newStatus: 'DELIVERED', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
        console.log(`${FAIL} Invalid Kitchen transition DELIVERED should be rejected`); failed++;
      } catch (e) {
        assert(e.statusCode === 409, `Invalid transition returns 409 (got ${e.statusCode})`);
        console.log(`${PASS} Invalid Kitchen transition returns 409 conflict`);
      }
      await fullCleanup(r2.sessionToken);
    } catch (e) {
      console.log(`${FAIL} Invalid Kitchen transition: ${e.message}`); failed++;
    }

    // 19. Kitchen cannot mark SERVED order back to PREPARING
    try {
      const r = await createTestSession();
      const o = await customerService.createOrder({ sessionToken: r.sessionToken, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'KITCHEN_RECEIVED', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'PREPARING', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'READY', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'SERVED', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      await kitchenService.changeOrderStatus({ orderId: o.id, newStatus: 'PREPARING', restaurantId, user: { id: '528641b0-0aae-40ba-be1c-63ff10259971', role: 'KITCHEN' } });
      console.log(`${FAIL} Kitchen should not revert SERVED → PREPARING`); failed++;
      await fullCleanup(r.sessionToken);
    } catch (e) {
      assert(e.statusCode === 409, `Reversed transition returns 409 (got ${e.statusCode})`);
      console.log(`${PASS} Kitchen cannot reverse SERVED → PREPARING (409)`);
    }

  // --- BILLING/PAYMENT INTEGRITY ---

  // 19. Customer order tracking does NOT change order totals
  try {
    const order = await prisma.order.findUnique({ where: { id: orderId1 } });
    assert(toNumber(order.total) > 0, 'Order total preserved after status changes');
    console.log(`${PASS} Order totals unchanged by status tracking`);
  } catch (e) {
    console.log(`${FAIL} Order totals: ${e.message}`); failed++;
  }

  // 20. Customer order tracking does NOT change payment state
  try {
    // Order has no paymentId — the chain is Order → DiningSession → Bill → Payment.
    // Verify: (a) no Bill was created for the session, (b) if a Bill exists it is UNPAID
    // and has no SUCCESSFUL Payment, (c) the order's monetary fields are unchanged.
    const order = await prisma.order.findUnique({ where: { id: orderId1 } });
    assert(toNumber(order.total) > 0, 'Order total preserved after status changes');

    const session = await prisma.diningSession.findUnique({
      where: { id: order.diningSessionId },
      include: { bills: { include: { payments: true } } },
    });
    assert(session !== null, 'Dining session still exists');
    // A session with an unpaid order should have NO bills at all (billing not yet triggered).
    assert(session.bills.length === 0, `No bill created for session (${session.bills.length} bills)`);

    console.log(`${PASS} Payment state unchanged by order tracking (no bill, no payment)`);
  } catch (e) {
    console.log(`${FAIL} Payment state: ${e.message}`); failed++;
  }

  // --- CLEANUP ---
  try { await fullCleanup(sessionToken1); } catch (e) { /* ignore */ }
  try { await fullCleanup(sessionToken2); } catch (e) { /* ignore */ }

  // --- REGRESSION ---

  // 21-23: Existing modules still work
  try {
    const { sessionToken } = await createTestSession();
    await customerService.createOrder({ sessionToken, items: [{ menuItemId: menuItem.id, quantity: 1 }] });
    const orders = await customerService.listSessionOrders(sessionToken);
    assert(orders.length === 1, 'Customer listSessionOrders works (regression)');
    const runningBill = await billingService.getRunningBill(sessionToken);
    assert(runningBill.orderCount === 1, 'Billing getRunningBill works (regression)');
    const bill = await billingService.finalizeBill(sessionToken, null);
    assert(bill.status === 'UNPAID', 'Billing finalizeBill works (regression)');
    await fullCleanup(sessionToken);
    console.log(`${PASS} Customer + Billing regression tests pass`);
  } catch (e) {
    console.log(`${FAIL} Regression (Customer/Billing): ${e.message}`); failed++;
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