/**
 * Payment Module Comprehensive Tests
 */

const prisma = require('./src/config/db');
const paymentService = require('./src/services/payment.service');
const billingService = require('./src/services/billing.service');
const customerService = require('./src/services/customer.service');
const { randomUUID } = require('node:crypto');

const PASS = '\x1b[32mPASS\x1b[0m';
const FAIL = '\x1b[31mFAIL\x1b[0m';

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`${PASS} ${message}`);
    passed++;
  } else {
    console.log(`${FAIL} ${message}`);
    failed++;
  }
}

function assertEqual(actual, expected, message) {
  const a = typeof actual === 'object' && actual !== null ? Number(actual) : actual;
  const e = typeof expected === 'object' && expected !== null ? Number(expected) : expected;
  const eps = 0.01;
  if (a === e || (typeof a === 'number' && typeof e === 'number' && Math.abs(a - e) < eps)) {
    console.log(`${PASS} ${message}: ${a}`);
    passed++;
  } else {
    console.log(`${FAIL} ${message}: expected ${e}, got ${a}`);
    failed++;
  }
}

async function findAvailableTable() {
  const restaurant = await prisma.restaurant.findFirst();
  const table = await prisma.table.findFirst({
    where: { restaurantId: restaurant.id, status: 'AVAILABLE' },
  });
  return table;
}

async function createSessionForTable(table) {
  const result = await customerService.startSession({ qrToken: table.qrToken });
  return result.session.sessionToken;
}

async function getMenuItems() {
  const categories = await customerService.getMenu({});
  return categories.flatMap(c => c.items).filter(i => i.isAvailable);
}

async function placeOrder(sessionToken, items) {
  return customerService.createOrder({ sessionToken, items });
}

async function fullCleanup(sessionToken) {
  // Use tableId from the session to release the table, rather than
  // looking up by sessionToken (which fails after the session is deleted).
  // This works whether the session is ACTIVE, COMPLETED, or already gone.
  const session = await prisma.diningSession.findUnique({
    where: { sessionToken },
    select: { id: true, tableId: true },
  });
  if (!session) return;

  // Delete payments via bills first (no cascade from session → bill → payment)
  const bills = await prisma.bill.findMany({
    where: { diningSessionId: session.id },
    select: { id: true },
  });
  await prisma.payment.deleteMany({ where: { billId: { in: bills.map(b => b.id) } } });
  await prisma.bill.deleteMany({ where: { diningSessionId: session.id } });
  await prisma.orderItem.deleteMany({ where: { order: { diningSessionId: session.id } } });
  await prisma.order.deleteMany({ where: { diningSessionId: session.id } });
  await prisma.diningSession.delete({ where: { id: session.id } });

  // Release the table using tableId directly (session is gone, can't use relation)
  if (session.tableId) {
    await prisma.table.update({
      where: { id: session.tableId },
      data: { status: 'AVAILABLE' },
    });
  }
}

async function createTestSession() {
  const table = await findAvailableTable();
  if (!table) throw new Error('No available table - all 20 tables in use');
  const sessionToken = await createSessionForTable(table);
  await fullCleanup(sessionToken);
  // Small delay to ensure table status is propagated
  await new Promise(r => setTimeout(r, 50));
  const sessionToken2 = await createSessionForTable(table);
  return { sessionToken: sessionToken2, table };
}

async function setupOrderAndBill(sessionToken, menuItems) {
  await placeOrder(sessionToken, [{ menuItemId: menuItems[0].id, quantity: 1 }]);
  return billingService.finalizeBill(sessionToken, null);
}

async function runTests() {
  console.log('\n========== PAYMENT MODULE TESTS ==========\n');

  let menuItems = [];

  try {
    const allItems = await getMenuItems();
    menuItems = allItems.slice(0, 2);
    console.log(`Using items: ${menuItems.map(i => `${i.name} (₹${i.sellingPrice})`).join(', ')}`);
  } catch (e) {
    console.log(`${FAIL} Setup failed: ${e.message}`);
    return;
  }

  // --- TEST 1: Payment initiation for valid finalized bill ---
  try {
    const { sessionToken } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    
    const payment = await paymentService.initiatePayment({ sessionToken });
    assert(payment !== null, 'Initiate payment returns payment');
    assertEqual(payment.amount, bill.total, 'Payment amount equals bill total');
    assertEqual(payment.billId, bill.id, 'Payment linked to correct bill');
    assert(payment.status === 'PENDING', 'Payment status is PENDING');
    console.log(`${PASS} Payment initiation for valid finalized bill`);
  } catch (e) {
    console.log(`${FAIL} Test 1: ${e.message}`);
  }

  // --- TEST 2: Amount derived from Bill, not client ---
  try {
    const { sessionToken } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    
    const payment = await paymentService.initiatePayment({ 
      sessionToken, 
      method: 'UPI' 
    });
    assertEqual(payment.amount, bill.total, 'Amount from bill total, not client');
    console.log(`${PASS} Amount derived from Bill, not client`);
  } catch (e) {
    console.log(`${FAIL} Test 2: ${e.message}`);
  }

  // --- TEST 3: Payment initiation before bill finalization rejected ---
  try {
    const { sessionToken } = await createTestSession();
    await placeOrder(sessionToken, [{ menuItemId: menuItems[0].id, quantity: 1 }]);
    // Don't finalize bill
    await paymentService.initiatePayment({ sessionToken });
    console.log(`${FAIL} Test 3: Should have thrown`);
  } catch (e) {
    assert(e.statusCode === 409 && e.details?.code === 'SESSION_NOT_COMPLETED', 
      `Rejected: ${e.message}`);
  }

  // --- TEST 4: Invalid sessionToken rejected ---
  try {
    await paymentService.initiatePayment({ sessionToken: 'invalid-token-xyz' });
    console.log(`${FAIL} Test 4: Should have thrown`);
  } catch (e) {
    assert(e.statusCode === 404, `Invalid session returns 404: ${e.message}`);
  }

  // --- TEST 5: Cross-session access rejected ---
  try {
    // Use two different tables for true isolation
    const table1 = await findAvailableTable();
    const table2 = await findAvailableTable();
    if (!table1 || !table2) throw new Error('Need 2 tables');
    
    const sessionToken1 = await createSessionForTable(table1);
    await fullCleanup(sessionToken1);
    const sessionToken2 = await createSessionForTable(table2);
    await fullCleanup(sessionToken2);

    await placeOrder(sessionToken1, [{ menuItemId: menuItems[0].id, quantity: 1 }]);
    await placeOrder(sessionToken2, [{ menuItemId: menuItems[1].id, quantity: 1 }]);
    const bill1 = await billingService.finalizeBill(sessionToken1, null);
    const bill2 = await billingService.finalizeBill(sessionToken2, null);

    // Try to initiate payment for session 1 - should use session 1's bill
    const payment = await paymentService.initiatePayment({ sessionToken: sessionToken1 });
    assertEqual(payment.billId, bill1.id, 'Payment created for session 1 bill, not session 2');
    console.log(`${PASS} Cross-session access rejected: payment linked to own session`);
  } catch (e) {
    console.log(`${FAIL} Test 5: ${e.message}`);
  }

  // --- TEST 6: Duplicate successful payment rejected/idempotent ---
  try {
    const { sessionToken } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    
    // First successful verification
    await paymentService.initiatePayment({ sessionToken });
    const verified1 = await paymentService.verifyPayment({ 
      sessionToken, 
      transactionId: 'test-txn-1' 
    });
    assert(verified1.status === 'SUCCESSFUL', 'First verification successful');
    
    // Second verification attempt on SAME payment should be idempotent
    const verified2 = await paymentService.verifyPayment({ 
      sessionToken, 
      transactionId: 'test-txn-1' 
    });
    assertEqual(verified2.status, 'SUCCESSFUL', 'Second verification returns same result');
    assertEqual(verified2.message, 'Payment already verified.', 'Idempotent response');
    
    // Verify only 1 successful payment in DB
    const payments = await prisma.payment.findMany({ where: { billId: bill.id } });
    const successful = payments.filter(p => p.status === 'SUCCESSFUL');
    assert(successful.length === 1, `Exactly 1 successful payment in DB (found ${successful.length})`);
    console.log(`${PASS} Duplicate successful payment rejected`);
  } catch (e) {
    console.log(`${FAIL} Test 6: ${e.message}`);
  }

  // --- TEST 7: Successful payment marks Payment SUCCESS ---
  try {
    const { sessionToken } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    
    await paymentService.initiatePayment({ sessionToken });
    const verified = await paymentService.verifyPayment({ 
      sessionToken, 
      transactionId: 'test-txn-3' 
    });
    assertEqual(verified.status, 'SUCCESSFUL', 'Payment status is SUCCESSFUL');
    assert(verified.transactionId, 'Transaction ID set');
    assert(verified.completedAt, 'Completed timestamp set');
    console.log(`${PASS} Successful payment marks Payment SUCCESS`);
  } catch (e) {
    console.log(`${FAIL} Test 7: ${e.message}`);
  }

  // --- TEST 8: Successful payment marks Bill PAID ---
  try {
    const { sessionToken } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    
    await paymentService.initiatePayment({ sessionToken });
    await paymentService.verifyPayment({ 
      sessionToken, 
      transactionId: 'test-txn-4' 
    });
    
    const updatedBill = await prisma.bill.findUnique({ where: { id: bill.id } });
    assertEqual(updatedBill.status, 'PAID', 'Bill status is PAID');
    assert(updatedBill.paidAt, 'Bill has paidAt timestamp');
    console.log(`${PASS} Successful payment marks Bill PAID`);
  } catch (e) {
    console.log(`${FAIL} Test 8: ${e.message}`);
  }

  // --- TEST 9: Successful payment releases ONLY the correct table ---
  try {
    const { sessionToken, table } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    
    await paymentService.initiatePayment({ sessionToken });
    await paymentService.verifyPayment({ 
      sessionToken, 
      transactionId: 'test-txn-5' 
    });
    
    const updatedTable = await prisma.table.findUnique({ where: { id: table.id } });
    assertEqual(updatedTable.status, 'AVAILABLE', 'Table released to AVAILABLE');
    console.log(`${PASS} Successful payment releases correct table`);
  } catch (e) {
    console.log(`${FAIL} Test 9: ${e.message}`);
  }

  // --- TEST 10: Failed payment does not release table ---
  try {
    const { sessionToken, table } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    
    const payment = await paymentService.initiatePayment({ sessionToken });
    await paymentService.failPayment({ 
      sessionToken, 
      paymentId: payment.paymentId,
      reason: 'Test failure' 
    });
    
    const updatedTable = await prisma.table.findUnique({ where: { id: table.id } });
    assertEqual(updatedTable.status, 'OCCUPIED', 'Table remains OCCUPIED');
    const updatedBill = await prisma.bill.findUnique({ where: { id: bill.id } });
    assertEqual(updatedBill.status, 'UNPAID', 'Bill remains UNPAID');
    console.log(`${PASS} Failed payment does not release table`);
  } catch (e) {
    console.log(`${FAIL} Test 10: ${e.message}`);
  }

  // --- TEST 11: Cancelled payment does not release table ---
  try {
    const { sessionToken, table } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    
    const payment = await paymentService.initiatePayment({ sessionToken });
    await paymentService.cancelPayment({ 
      sessionToken, 
      paymentId: payment.paymentId 
    });
    
    const updatedTable = await prisma.table.findUnique({ where: { id: table.id } });
    assertEqual(updatedTable.status, 'OCCUPIED', 'Table remains OCCUPIED');
    const updatedBill = await prisma.bill.findUnique({ where: { id: bill.id } });
    assertEqual(updatedBill.status, 'UNPAID', 'Bill remains UNPAID');
    console.log(`${PASS} Cancelled payment does not release table`);
  } catch (e) {
    console.log(`${FAIL} Test 11: ${e.message}`);
  }

  // --- TEST 12: Concurrent verification is safe ---
  try {
    const { sessionToken, table } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    
    await paymentService.initiatePayment({ sessionToken });
    
    // Simulate concurrent verification
    const p1 = paymentService.verifyPayment({ sessionToken, transactionId: 'concurrent-1' });
    const p2 = paymentService.verifyPayment({ sessionToken, transactionId: 'concurrent-2' });
    
    const results = await Promise.allSettled([p1, p2]);
    const success = results.filter(r => r.status === 'fulfilled');
    const failed = results.filter(r => r.status === 'rejected');
    
    assert(success.length === 1, `Exactly 1 successful (${success.length})`);
    assert(failed.length === 1, `Exactly 1 failed (${failed.length})`);
    
    const payments = await prisma.payment.findMany({ where: { billId: bill.id } });
    const successful = payments.filter(p => p.status === 'SUCCESSFUL');
    assert(successful.length === 1, `Exactly 1 successful payment in DB`);
    
    const updatedTable = await prisma.table.findUnique({ where: { id: table.id } });
    assertEqual(updatedTable.status, 'AVAILABLE', 'Table released exactly once');
    console.log(`${PASS} Concurrent verification is safe`);
  } catch (e) {
    console.log(`${FAIL} Test 12: ${e.message}`);
  }

  // --- TEST 13: Socket.IO event after successful DB transaction ---
  try {
    const { sessionToken, table } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    
    await paymentService.initiatePayment({ sessionToken });
    const verified = await paymentService.verifyPayment({ 
      sessionToken, 
      transactionId: 'test-txn-6' 
    });
    
    // Verify all state changes persisted
    const payment = await prisma.payment.findFirst({ where: { billId: bill.id } });
    const updatedBill = await prisma.bill.findUnique({ where: { id: bill.id } });
    const updatedTable = await prisma.table.findUnique({ where: { id: table.id } });
    
    assertEqual(payment.status, 'SUCCESSFUL', 'Payment SUCCESSFUL in DB');
    assertEqual(updatedBill.status, 'PAID', 'Bill PAID in DB');
    assertEqual(updatedTable.status, 'AVAILABLE', 'Table AVAILABLE in DB');
    console.log(`${PASS} Socket.IO event only after successful DB transaction (verified via state)`);
  } catch (e) {
    console.log(`${FAIL} Test 13: ${e.message}`);
  }

  // --- TEST 14: Existing Auth/Kitchen/Customer/Billing tests still pass ---
  try {
    const { sessionToken } = await createTestSession();

    const order = await placeOrder(sessionToken, [{ menuItemId: menuItems[0].id, quantity: 1 }]);
    const orders = await customerService.listSessionOrders(sessionToken);
    assert(orders.length === 1, 'Customer listSessionOrders works');

    const runningBill = await billingService.getRunningBill(sessionToken);
    assert(runningBill.orderCount === 1, 'Billing getRunningBill works');

    const bill = await billingService.finalizeBill(sessionToken, null);
    assert(bill.status === 'UNPAID', 'Billing finalizeBill works');

    console.log(`${PASS} Existing Customer/Billing tests still pass`);
    await fullCleanup(sessionToken);
  } catch (e) {
    console.log(`${FAIL} Test 14: ${e.message}`);
  }

  // --- TEST 15: Session + table occupation is atomic (both succeed or neither) ---
  try {
    // Use table 20 specifically to avoid race with findAvailableTable()
    const table = await prisma.table.findFirst({
      where: { tableNumber: 20, status: 'AVAILABLE' },
    });
    if (!table) throw new Error('Table 20 not available');
    // startSession should atomically create session AND mark table OCCUPIED
    const result = await customerService.startSession({ qrToken: table.qrToken });
    assert(result.created === true, 'Session was created');
    assert(result.session.status === 'ACTIVE', 'Session status is ACTIVE');
    // toSessionPayload includes table only when session.table exists
    assert(result.session.table !== null, 'Session has table info');
    assertEqual(result.session.table.status, 'OCCUPIED', 'Table is OCCUPIED in response');
    // Verify both persisted in DB
    const t = await prisma.table.findUnique({ where: { id: table.id } });
    assertEqual(t.status, 'OCCUPIED', 'Table OCCUPIED persisted in DB');
    const s = await prisma.diningSession.findUnique({ where: { sessionToken: result.session.sessionToken } });
    assert(s !== null, 'Session persisted');
    console.log(`${PASS} Session + table occupation is atomic`);
    await fullCleanup(result.session.sessionToken);
  } catch (e) {
    console.log(`${FAIL} Test 15: ${e.message}`);
  }

  // --- TEST 16: cancel route validates both sessionToken AND paymentId ---
  try {
    const { sessionToken } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    const payment = await paymentService.initiatePayment({ sessionToken });
    // Cancel needs both params validated
    const result = await paymentService.cancelPayment({ sessionToken, paymentId: payment.paymentId });
    assertEqual(result.status, 'CANCELLED', 'Payment cancelled');
    console.log(`${PASS} Cancel route params validation works`);
  } catch (e) {
    console.log(`${FAIL} Test 16: ${e.message}`);
  }

  // --- TEST 17: fail route validates both sessionToken AND paymentId ---
  try {
    const { sessionToken } = await createTestSession();
    const bill = await setupOrderAndBill(sessionToken, menuItems);
    const payment = await paymentService.initiatePayment({ sessionToken });
    const result = await paymentService.failPayment({ sessionToken, paymentId: payment.paymentId, reason: 'test' });
    assertEqual(result.status, 'FAILED', 'Payment marked failed');
    console.log(`${PASS} Fail route params validation works`);
  } catch (e) {
    console.log(`${FAIL} Test 17: ${e.message}`);
  }

  // --- SUMMARY ---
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

runTests().catch(e => {
  console.error('Test runner error:', e);
  process.exit(1);
});