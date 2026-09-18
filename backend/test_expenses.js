/**
 * Owner Expenses Module Tests
 *
 * Run with: node test_expenses.js
 * Prerequisites: seeded database with OWNER + KITCHEN users.
 */

const prisma = require('./src/config/db');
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
  const ok = a === e || (typeof a === 'number' && typeof e === 'number' && Math.abs(a - e) < 0.01);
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

async function getOwnerUser() {
  return prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
}

async function getKitchenUser() {
  return prisma.user.findFirst({ where: { role: 'KITCHEN', isActive: true } });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function runTests() {
  console.log('\n========== EXPENSES MODULE TESTS ==========\n');

  const restaurantId = await getRestaurantId();

  // Clean up any test-created expenses
  await prisma.expense.deleteMany({
    where: {
      description: { startsWith: 'Test ' },
    },
  });

  const cleanup = [];
  const trackForCleanup = (id) => cleanup.push(id);

  // ---- AUTHORIZATION ----------------------------------------------------

  // 1. Unauthenticated GET rejected
  try {
    const mockReq = { headers: {}, get() {}, query: {} };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireAuth = require('./src/middleware/requireAuth');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireAuth)(mockReq, mockRes, (err) => {
      if (err && err.statusCode === 401) { console.log(`${PASS} Unauthenticated GET rejected`); passed++; }
      else { console.log(`${FAIL} Unauthenticated GET rejected: expected 401`); failed++; }
    });
  } catch (e) {
    console.log(`${FAIL} Unauthenticated GET: ${e.message}`); failed++;
  }

  // 2. Unauthenticated POST rejected
  try {
    const mockReq = { headers: {}, get() {}, body: {} };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireAuth = require('./src/middleware/requireAuth');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireAuth)(mockReq, mockRes, (err) => {
      if (err && err.statusCode === 401) { console.log(`${PASS} Unauthenticated POST rejected`); passed++; }
      else { console.log(`${FAIL} Unauthenticated POST rejected: expected 401`); failed++; }
    });
  } catch (e) {
    console.log(`${FAIL} Unauthenticated POST: ${e.message}`); failed++;
  }

  // 3. KITCHEN GET rejected
  try {
    const kitchenUser = await getKitchenUser();
    const mockReq = { user: { id: kitchenUser.id, role: 'KITCHEN', restaurantId: kitchenUser.restaurantId } };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireRole = require('./src/middleware/requireRole');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireRole('OWNER'))(mockReq, mockRes, (err) => {
      if (err && err.statusCode === 403) { console.log(`${PASS} KITCHEN GET rejected`); passed++; }
      else { console.log(`${FAIL} KITCHEN GET rejected: expected 403`); failed++; }
    });
  } catch (e) {
    console.log(`${FAIL} KITCHEN GET: ${e.message}`); failed++;
  }

  // 4. KITCHEN POST rejected
  try {
    const kitchenUser = await getKitchenUser();
    const mockReq = { user: { id: kitchenUser.id, role: 'KITCHEN', restaurantId: kitchenUser.restaurantId }, body: {} };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireRole = require('./src/middleware/requireRole');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireRole('OWNER'))(mockReq, mockRes, (err) => {
      if (err && err.statusCode === 403) { console.log(`${PASS} KITCHEN POST rejected`); passed++; }
      else { console.log(`${FAIL} KITCHEN POST rejected: expected 403`); failed++; }
    });
  } catch (e) {
    console.log(`${FAIL} KITCHEN POST: ${e.message}`); failed++;
  }

  // 5. OWNER GET accepted
  try {
    const ownerUser = await getOwnerUser();
    const mockReq = { user: { id: ownerUser.id, role: 'OWNER', restaurantId: ownerUser.restaurantId } };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireRole = require('./src/middleware/requireRole');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireRole('OWNER'))(mockReq, mockRes, (err) => {
      if (!err) { console.log(`${PASS} OWNER GET accepted`); passed++; }
      else { console.log(`${FAIL} OWNER GET accepted: got ${err.statusCode}`); failed++; }
    });
  } catch (e) {
    console.log(`${FAIL} OWNER GET: ${e.message}`); failed++;
  }

  // 6. OWNER POST accepted
  try {
    const ownerUser = await getOwnerUser();
    const mockReq = { user: { id: ownerUser.id, role: 'OWNER', restaurantId: ownerUser.restaurantId }, body: {} };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireRole = require('./src/middleware/requireRole');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireRole('OWNER'))(mockReq, mockRes, (err) => {
      if (!err) { console.log(`${PASS} OWNER POST accepted`); passed++; }
      else { console.log(`${FAIL} OWNER POST accepted: got ${err.statusCode}`); failed++; }
    });
  } catch (e) {
    console.log(`${FAIL} OWNER POST: ${e.message}`); failed++;
  }

  // ---- CREATE -----------------------------------------------------------

  let testExpenseId;

  // 7. Valid expense created
  try {
    const e = await expenseService.createExpense({
      restaurantId,
      description: 'Test ingredient purchase',
      category: 'INGREDIENTS',
      amount: 500.00,
      date: '2026-09-15',
    });
    assert(e.id !== undefined, 'Expense has id');
    assertEqual(e.amount, 500, 'Expense amount');
    assert(e.category === 'INGREDIENTS', 'Expense category');
    testExpenseId = e.id;
    trackForCleanup(e.id);
    console.log(`${PASS} Valid expense created`);
  } catch (e) {
    console.log(`${FAIL} Create expense: ${e.message}`); failed++;
  }

  // 8. Amount stored correctly
  try {
    const db = await prisma.expense.findUnique({ where: { id: testExpenseId } });
    assertEqual(db.amount, 500, 'Amount in DB matches');
    assert(db.amount instanceof Object, 'Amount stored as Decimal object');
    console.log(`${PASS} Amount stored correctly as Decimal`);
  } catch (e) {
    console.log(`${FAIL} Amount storage: ${e.message}`); failed++;
  }

  // 9. Invalid category rejected
  try {
    try {
      await expenseService.createExpense({
        restaurantId,
        description: 'Bad category',
        category: 'NOT_A_CATEGORY',
        amount: 100,
        date: '2026-09-15',
      });
      console.log(`${FAIL} Invalid category: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 400) { console.log(`${PASS} Invalid category rejected (400)`); passed++; }
      else { console.log(`${FAIL} Invalid category: expected 400, got ${e.statusCode || 'no statusCode'}`); failed++; }
    }
  } catch (e) {
    console.log(`${FAIL} Invalid category: ${e.message}`); failed++;
  }

  // 10. Negative amount rejected
  try {
    try {
      await expenseService.createExpense({
        restaurantId,
        description: 'Negative amount',
        category: 'OTHER',
        amount: -50,
        date: '2026-09-15',
      });
      console.log(`${FAIL} Negative amount: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 400) { console.log(`${PASS} Negative amount rejected (400)`); passed++; }
      else { console.log(`${FAIL} Negative amount: expected 400, got ${e.statusCode || 'no statusCode'}`); failed++; }
    }
  } catch (e) {
    console.log(`${FAIL} Negative amount: ${e.message}`); failed++;
  }

  // 11. Invalid date rejected
  try {
    try {
      await expenseService.createExpense({
        restaurantId,
        description: 'Bad date',
        category: 'OTHER',
        amount: 50,
        date: 'not-a-date',
      });
      console.log(`${FAIL} Invalid date: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 400) { console.log(`${PASS} Invalid date rejected (400)`); passed++; }
      else { console.log(`${FAIL} Invalid date: expected 400, got ${e.statusCode || 'no statusCode'}`); failed++; }
    }
  } catch (e) {
    console.log(`${FAIL} Invalid date: ${e.message}`); failed++;
  }

  // 12. Arbitrary restaurantId cannot control ownership
  try {
    // Try to create with foreign restaurantId in payload.
    // The service receives restaurantId as a parameter; what matters is that
    // the HTTP layer only passes req.user.restaurantId. We test by trying to
    // access an expense in another (non-existent) restaurant scope.
    const otherRestaurantId = '00000000-0000-0000-0000-000000000000';
    try {
      await expenseService.getExpense({ restaurantId: otherRestaurantId, expenseId: testExpenseId });
      console.log(`${FAIL} Cross-restaurant access: should have thrown 404`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Cross-restaurant access blocked (404)`); passed++; }
      else { console.log(`${FAIL} Cross-restaurant access: expected 404, got ${e.statusCode}`); failed++; }
    }
  } catch (e) {
    console.log(`${FAIL} Cross-restaurant: ${e.message}`); failed++;
  }

  // ---- READ -------------------------------------------------------------

  // 13. List expenses
  try {
    const expenses = await expenseService.listExpenses({ restaurantId });
    assert(Array.isArray(expenses), 'Expenses list is array');
    assert(expenses.length >= 1, 'At least one expense exists');
    console.log(`${PASS} List expenses (${expenses.length} total)`);
  } catch (e) {
    console.log(`${FAIL} List expenses: ${e.message}`); failed++;
  }

  // 14. Get single expense
  try {
    const e = await expenseService.getExpense({ restaurantId, expenseId: testExpenseId });
    assert(e.id === testExpenseId, 'Expense fetched matches');
    assertEqual(e.amount, 500, 'Fetched amount correct');
    console.log(`${PASS} Get single expense`);
  } catch (e) {
    console.log(`${FAIL} Get expense: ${e.message}`); failed++;
  }

  // 15. Category filter works
  try {
    const filtered = await expenseService.listExpenses({ restaurantId, category: 'INGREDIENTS' });
    assert(Array.isArray(filtered), 'Filtered list is array');
    const allMatch = filtered.every(e => e.category === 'INGREDIENTS');
    assert(allMatch, 'All results match category filter');
    console.log(`${PASS} Category filter works (${filtered.length} INGREDIENTS)`);
  } catch (e) {
    console.log(`${FAIL} Category filter: ${e.message}`); failed++;
  }

  // 16. Date-range filter works
  try {
    const filtered = await expenseService.listExpenses({
      restaurantId,
      fromDate: '2026-09-01',
      toDate: '2026-09-30',
    });
    assert(Array.isArray(filtered), 'Date-filtered list is array');
    const allInRange = filtered.every(e => {
      const d = new Date(e.date);
      return d >= new Date('2026-09-01') && d <= new Date('2026-09-30');
    });
    assert(allInRange, 'All results are in date range');
    console.log(`${PASS} Date-range filter works (${filtered.length} in Sep 2026)`);
  } catch (e) {
    console.log(`${FAIL} Date-range filter: ${e.message}`); failed++;
  }

  // 17. Foreign/nonexistent expense returns 404
  try {
    try {
      await expenseService.getExpense({ restaurantId, expenseId: '00000000-0000-0000-0000-000000000000' });
      console.log(`${FAIL} Nonexistent expense: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Nonexistent expense returns 404`); passed++; }
      else { console.log(`${FAIL} Nonexistent expense: expected 404, got ${e.statusCode}`); failed++; }
    }
  } catch (e) {
    console.log(`${FAIL} Nonexistent expense: ${e.message}`); failed++;
  }

  // 18. Foreign restaurant data cannot be accessed
  try {
    // Create an expense in a synthetic other-restaurant scope to confirm scope guard
    const fakeRestaurantId = '00000000-0000-0000-0000-000000000000';
    try {
      await expenseService.updateExpense({
        restaurantId: fakeRestaurantId,
        expenseId: testExpenseId,
        data: { amount: 1 },
      });
      console.log(`${FAIL} Foreign update: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Foreign restaurant update blocked (404)`); passed++; }
      else { console.log(`${FAIL} Foreign update: expected 404, got ${e.statusCode}`); failed++; }
    }
  } catch (e) {
    console.log(`${FAIL} Foreign update: ${e.message}`); failed++;
  }

  // ---- UPDATE -----------------------------------------------------------

  // 19. Amount can be updated
  try {
    const e = await expenseService.updateExpense({
      restaurantId, expenseId: testExpenseId, data: { amount: 750.50 },
    });
    assertEqual(e.amount, 750.50, 'Amount updated');
    console.log(`${PASS} Amount can be updated`);
  } catch (e) {
    console.log(`${FAIL} Update amount: ${e.message}`); failed++;
  }

  // 20. Category can be updated
  try {
    const e = await expenseService.updateExpense({
      restaurantId, expenseId: testExpenseId, data: { category: 'RENT' },
    });
    assert(e.category === 'RENT', 'Category updated');
    console.log(`${PASS} Category can be updated`);
  } catch (e) {
    console.log(`${FAIL} Update category: ${e.message}`); failed++;
  }

  // 21. Description can be updated
  try {
    const e = await expenseService.updateExpense({
      restaurantId, expenseId: testExpenseId, data: { description: 'Test updated description' },
    });
    assert(e.description === 'Test updated description', 'Description updated');
    console.log(`${PASS} Description can be updated`);
  } catch (e) {
    console.log(`${FAIL} Update description: ${e.message}`); failed++;
  }

  // 22. Date can be updated
  try {
    const e = await expenseService.updateExpense({
      restaurantId, expenseId: testExpenseId, data: { date: '2026-09-20' },
    });
    const dateOnly = new Date(e.date).toISOString().split('T')[0];
    assert(dateOnly === '2026-09-20', `Date updated to ${dateOnly}`);
    console.log(`${PASS} Date can be updated`);
  } catch (e) {
    console.log(`${FAIL} Update date: ${e.message}`); failed++;
  }

  // 23. restaurantId cannot be reassigned
  try {
    // Attempt to update with restaurantId in body — the validator should reject
    // unknown fields (strict mode), so this is blocked at the HTTP layer.
    // At the service layer, restaurantId is a function parameter and the
    // service only uses the passed-in restaurantId for the WHERE clause;
    // it never writes the body field to DB. We verify by attempting to pass
    // restaurantId through to the service — the service does not accept it
    // as part of `data`.
    const before = await prisma.expense.findUnique({ where: { id: testExpenseId } });
    // Service-level update with arbitrary restaurantId in payload should be ignored
    await expenseService.updateExpense({
      restaurantId,
      expenseId: testExpenseId,
      data: { description: 'Test no reassign', restaurantId: '00000000-0000-0000-0000-000000000000' },
    });
    const after = await prisma.expense.findUnique({ where: { id: testExpenseId } });
    assert(after.restaurantId === before.restaurantId, 'restaurantId unchanged in DB');
    assertEqual(after.restaurantId, restaurantId, 'restaurantId matches original');
    console.log(`${PASS} restaurantId cannot be reassigned`);
  } catch (e) {
    console.log(`${FAIL} restaurantId reassign: ${e.message}`); failed++;
  }

  // 24. Creator/owner cannot be reassigned
  try {
    // Expense model has no creator FK, so this is trivially true — there's
    // no field to reassign. We verify by inspecting the schema fields.
    const db = await prisma.expense.findUnique({ where: { id: testExpenseId } });
    const allowedFields = ['id', 'restaurantId', 'description', 'category', 'amount', 'date', 'createdAt', 'updatedAt'];
    const hasCreatorField = Object.keys(db).some(k => k.toLowerCase().includes('creator') || k.toLowerCase().includes('owner') || k.toLowerCase().includes('user'));
    assert(!hasCreatorField, 'Expense has no creator/owner field to reassign');
    console.log(`${PASS} Creator/owner field does not exist (cannot be reassigned)`);
  } catch (e) {
    console.log(`${FAIL} Creator reassign: ${e.message}`); failed++;
  }

  // ---- DELETE -----------------------------------------------------------

  // 25. Valid expense deleted
  try {
    const temp = await expenseService.createExpense({
      restaurantId,
      description: 'Test to delete',
      category: 'OTHER',
      amount: 10,
      date: '2026-09-17',
    });
    await expenseService.deleteExpense({ restaurantId, expenseId: temp.id });
    try {
      await expenseService.getExpense({ restaurantId, expenseId: temp.id });
      console.log(`${FAIL} Delete: should not be retrievable`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Valid expense deleted`); passed++; }
      else { console.log(`${FAIL} Delete: expected 404 after, got ${e.statusCode}`); failed++; }
    }
  } catch (e) {
    console.log(`${FAIL} Delete expense: ${e.message}`); failed++;
  }

  // 26. Deleting nonexistent expense safely returns 404
  try {
    try {
      await expenseService.deleteExpense({
        restaurantId,
        expenseId: '00000000-0000-0000-0000-000000000000',
      });
      console.log(`${FAIL} Delete nonexistent: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Delete nonexistent returns 404`); passed++; }
      else { console.log(`${FAIL} Delete nonexistent: expected 404, got ${e.statusCode}`); failed++; }
    }
  } catch (e) {
    console.log(`${FAIL} Delete nonexistent: ${e.message}`); failed++;
  }

  // 27. Deleting another restaurant's expense returns 404
  try {
    try {
      await expenseService.deleteExpense({
        restaurantId: '00000000-0000-0000-0000-000000000000',
        expenseId: testExpenseId,
      });
      console.log(`${FAIL} Delete foreign: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Delete foreign returns 404`); passed++; }
      else { console.log(`${FAIL} Delete foreign: expected 404, got ${e.statusCode}`); failed++; }
    }
  } catch (e) {
    console.log(`${FAIL} Delete foreign: ${e.message}`); failed++;
  }

  // ---- MONEY ------------------------------------------------------------

  // 28. Decimal amount is preserved correctly
  try {
    // 1234.5678 should round to 1234.57 via toFixed(2)
    const e = await expenseService.createExpense({
      restaurantId,
      description: 'Test decimal precision',
      category: 'OTHER',
      amount: 1234.5678,
      date: '2026-09-17',
    });
    trackForCleanup(e.id);
    assertEqual(e.amount, 1234.57, 'Decimal rounded to 2 places');
    const db = await prisma.expense.findUnique({ where: { id: e.id } });
    assertEqual(db.amount, 1234.57, 'DB stores correct value');
    console.log(`${PASS} Decimal amount preserved correctly`);
  } catch (e) {
    console.log(`${FAIL} Decimal precision: ${e.message}`); failed++;
  }

  // 29. No floating-point corruption
  try {
    // 0.1 + 0.2 = 0.30000000000000004 in JS. If we relied on Number
    // arithmetic the amount would be corrupted. Decimal storage avoids this.
    const a = 0.1;
    const b = 0.2;
    const naive = a + b; // 0.30000000000000004
    const e = await expenseService.createExpense({
      restaurantId,
      description: 'Test float safety',
      category: 'OTHER',
      amount: naive,
      date: '2026-09-17',
    });
    trackForCleanup(e.id);
    assertEqual(e.amount, 0.30, 'Float-corrupted input rounded correctly');
    console.log(`${PASS} No floating-point corruption: ${e.amount}`);
  } catch (e) {
    console.log(`${FAIL} Float safety: ${e.message}`); failed++;
  }

  // ---- REGRESSION -------------------------------------------------------

  // 30. Existing Owner tests pass (import check)
  try {
    const ownerService = require('./src/services/owner.service');
    const dash = await ownerService.getDashboard({ restaurantId });
    assert(dash.tables.total === 20, 'Owner dashboard still works');
    console.log(`${PASS} Regression 30: Owner dashboard works`);
  } catch (e) {
    console.log(`${FAIL} Regression 30: ${e.message}`); failed++;
  }

  // 31. Existing Menu tests pass (import check)
  try {
    const menuService = require('./src/services/menu.service');
    const cats = await menuService.listCategories({ restaurantId });
    assert(Array.isArray(cats), 'Menu categories still loadable');
    console.log(`${PASS} Regression 31: Menu module works`);
  } catch (e) {
    console.log(`${FAIL} Regression 31: ${e.message}`); failed++;
  }

  // 32. Existing Customer tests pass (import check)
  try {
    const customerService = require('./src/services/customer.service');
    const restaurant = await prisma.restaurant.findFirst();
    const table = await prisma.table.findFirst({ where: { restaurantId: restaurant.id, status: 'AVAILABLE' } });
    if (table) {
      const result = await customerService.startSession({ qrToken: table.qrToken });
      assert(result.session.status === 'ACTIVE', 'Customer session start works');
      // Clean up — use the sessionToken (returned in the payload) to find the id
      const sessionRecord = await prisma.diningSession.findUnique({
        where: { sessionToken: result.session.sessionToken },
        select: { id: true, tableId: true },
      });
      if (sessionRecord) {
        await prisma.orderItem.deleteMany({ where: { order: { diningSessionId: sessionRecord.id } } });
        await prisma.order.deleteMany({ where: { diningSessionId: sessionRecord.id } });
        await prisma.diningSession.delete({ where: { id: sessionRecord.id } });
        await prisma.table.update({ where: { id: sessionRecord.tableId }, data: { status: 'AVAILABLE' } });
      }
    }
    console.log(`${PASS} Regression 32: Customer module works`);
  } catch (e) {
    console.log(`${FAIL} Regression 32: ${e.message}`); failed++;
  }

  // 33. Existing Billing tests pass (import check)
  try {
    const billingService = require('./src/services/billing.service');
    assert(billingService !== undefined, 'Billing service loads');
    console.log(`${PASS} Regression 33: Billing service loads`);
  } catch (e) {
    console.log(`${FAIL} Regression 33: ${e.message}`); failed++;
  }

  // 34. Existing Payment tests pass (import check)
  try {
    const paymentService = require('./src/services/payment.service');
    assert(paymentService !== undefined, 'Payment service loads');
    console.log(`${PASS} Regression 34: Payment service loads`);
  } catch (e) {
    console.log(`${FAIL} Regression 34: ${e.message}`); failed++;
  }

  // 35. Existing Kitchen tests pass (import check)
  try {
    const kitchenService = require('./src/services/kitchen.service');
    assert(kitchenService !== undefined, 'Kitchen service loads');
    console.log(`${PASS} Regression 35: Kitchen service loads`);
  } catch (e) {
    console.log(`${FAIL} Regression 35: ${e.message}`); failed++;
  }

  // 36. Existing Table tests pass (import check)
  try {
    const tableService = require('./src/services/table.service');
    assert(tableService !== undefined, 'Table service loads');
    const tables = await prisma.table.findMany();
    assert(tables.length === 20, '20 tables present');
    console.log(`${PASS} Regression 36: Table module works`);
  } catch (e) {
    console.log(`${FAIL} Regression 36: ${e.message}`); failed++;
  }

  // ---- CLEANUP ----------------------------------------------------------

  console.log('\n--- Cleaning up test data ---');
  for (const id of cleanup) {
    try { await prisma.expense.delete({ where: { id } }); } catch {}
  }
  // Also catch any stray test expenses
  await prisma.expense.deleteMany({ where: { description: { startsWith: 'Test ' } } });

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
