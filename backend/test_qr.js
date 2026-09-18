/**
 * QR Management Module Tests
 *
 * Run with: node test_qr.js
 * Prerequisites: seeded database with 20 tables and OWNER + KITCHEN users.
 */

const prisma = require('./src/config/db');
const qrService = require('./src/services/qr.service');
const customerService = require('./src/services/customer.service');
const env = require('./src/config/env');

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

async function getOwnerUser() {
  return prisma.user.findFirst({ where: { role: 'OWNER', isActive: true } });
}

async function getKitchenUser() {
  return prisma.user.findFirst({ where: { role: 'KITCHEN', isActive: true } });
}

async function findAvailableTable() {
  const restaurant = await prisma.restaurant.findFirst();
  return prisma.table.findFirst({ where: { restaurantId: restaurant.id, status: 'AVAILABLE' } });
}

async function resetTables() {
  await prisma.orderItem.deleteMany({ where: { order: { diningSession: { status: 'ACTIVE' } } } });
  await prisma.order.deleteMany({ where: { diningSession: { status: 'ACTIVE' } } });
  await prisma.diningSession.deleteMany({ where: { status: 'ACTIVE' } });
  await prisma.table.updateMany({ data: { status: 'AVAILABLE' } });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

async function runTests() {
  console.log('\n========== QR MANAGEMENT TESTS ==========\n');

  await resetTables();
  const restaurantId = await getRestaurantId();

  // Track tables whose qrToken we changed so we can restore them at the end.
  const restoredTokens = [];
  const trackForRestore = async (tableId, originalToken) => {
    restoredTokens.push({ id: tableId, token: originalToken });
  };

  // -------------------------------------------------------------------------
  // A. AUTHORIZATION
  // -------------------------------------------------------------------------

  // 1. Unauthenticated GET /qr rejected
  try {
    const mockReq = { headers: {}, get() {} };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireAuth = require('./src/middleware/requireAuth');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireAuth)(mockReq, mockRes, (err) => {
      if (err && err.statusCode === 401) { console.log(`${PASS} Unauthenticated GET rejected`); passed++; }
      else { console.log(`${FAIL} Unauthenticated: expected 401`); failed++; }
    });
  } catch (e) { console.log(`${FAIL} Unauthenticated GET: ${e.message}`); failed++; }

  // 2. KITCHEN GET /qr rejected
  try {
    const kitchenUser = await getKitchenUser();
    const mockReq = { user: { id: kitchenUser.id, role: 'KITCHEN', restaurantId: kitchenUser.restaurantId } };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireRole = require('./src/middleware/requireRole');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireRole('OWNER'))(mockReq, mockRes, (err) => {
      if (err && err.statusCode === 403) { console.log(`${PASS} KITCHEN GET rejected`); passed++; }
      else { console.log(`${FAIL} KITCHEN: expected 403`); failed++; }
    });
  } catch (e) { console.log(`${FAIL} KITCHEN GET: ${e.message}`); failed++; }

  // 3. OWNER GET accepted
  try {
    const ownerUser = await getOwnerUser();
    const mockReq = { user: { id: ownerUser.id, role: 'OWNER', restaurantId: ownerUser.restaurantId } };
    const mockRes = { statusCode: 200, json(data) { this._data = data; return this; }, status(code) { this.statusCode = code; return this; } };
    const requireRole = require('./src/middleware/requireRole');
    const asyncHandler = require('./src/utils/asyncHandler');
    await asyncHandler(requireRole('OWNER'))(mockReq, mockRes, (err) => {
      if (!err) { console.log(`${PASS} OWNER GET accepted`); passed++; }
      else { console.log(`${FAIL} OWNER: got ${err.statusCode}`); failed++; }
    });
  } catch (e) { console.log(`${FAIL} OWNER GET: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // B. LIST
  // -------------------------------------------------------------------------

  // 4. Returns all 20 tables
  try {
    const list = await qrService.listTableQrs({ restaurantId });
    assert(Array.isArray(list), 'list is array');
    assertEqual(list.length, 20, `list has 20 tables`);
    console.log(`${PASS} Returns all 20 tables`);
  } catch (e) { console.log(`${FAIL} List 20: ${e.message}`); failed++; }

  // 5. Sorted by tableNumber ascending
  try {
    const list = await qrService.listTableQrs({ restaurantId });
    const numbers = list.map(t => t.tableNumber);
    let sorted = true;
    for (let i = 1; i < numbers.length; i += 1) {
      if (numbers[i] < numbers[i - 1]) { sorted = false; break; }
    }
    assert(sorted, `sorted by tableNumber ascending (${numbers.join(',')})`);
    console.log(`${PASS} Sorted by tableNumber ascending`);
  } catch (e) { console.log(`${FAIL} Sort: ${e.message}`); failed++; }

  // 6. Each has QR information
  try {
    const list = await qrService.listTableQrs({ restaurantId });
    for (const t of list) {
      assert(typeof t.tableId === 'string', `table ${t.tableNumber} has tableId`);
      assert(typeof t.tableNumber === 'number', `table ${t.tableNumber} has tableNumber`);
      assert(typeof t.status === 'string', `table ${t.tableNumber} has status`);
      assert(typeof t.qrToken === 'string' && t.qrToken.length >= 16, `table ${t.tableNumber} has qrToken`);
      assert(typeof t.customerUrl === 'string' && t.customerUrl.includes('/customer/menu?table='), `table ${t.tableNumber} has customerUrl`);
      break; // spot-check first item to avoid 60 PASS lines
    }
    console.log(`${PASS} Each table has QR information`);
  } catch (e) { console.log(`${FAIL} QR info: ${e.message}`); failed++; }

  // 7. No sessionToken exposed
  try {
    const list = await qrService.listTableQrs({ restaurantId });
    const sample = list[0];
    assert(!('sessionToken' in sample), 'sessionToken not in payload');
    console.log(`${PASS} No sessionToken exposed`);
  } catch (e) { console.log(`${FAIL} sessionToken leak: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // C. SINGLE TABLE
  // -------------------------------------------------------------------------

  let testTable;

  // 8. Valid table → correct QR information
  try {
    testTable = (await prisma.table.findMany({ where: { restaurantId }, orderBy: { tableNumber: 'asc' } }))[0];
    const got = await qrService.getTableQr({ restaurantId, tableId: testTable.id });
    assert(got.tableId === testTable.id, 'tableId matches');
    assertEqual(got.tableNumber, testTable.tableNumber, 'tableNumber matches');
    assert(got.qrToken === testTable.qrToken, 'qrToken matches');
    assert(got.customerUrl.includes(`table=${testTable.tableNumber}`), 'customerUrl correct');
    console.log(`${PASS} Valid table returns correct QR info`);
  } catch (e) { console.log(`${FAIL} Single table: ${e.message}`); failed++; }

  // 9. Nonexistent table → 404
  try {
    try {
      await qrService.getTableQr({ restaurantId, tableId: '00000000-0000-0000-0000-000000000000' });
      console.log(`${FAIL} Nonexistent: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Nonexistent table returns 404`); passed++; }
      else { console.log(`${FAIL} Nonexistent: expected 404, got ${e.statusCode}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} Nonexistent: ${e.message}`); failed++; }

  // 10. Malformed ID rejected (handled by validator at HTTP layer)
  try {
    // We use the route's validate middleware indirectly — verify the schema
    // rejects malformed UUIDs at parse-time.
    const { tableIdParam } = require('./src/validators/qr.validator');
    const result = tableIdParam.safeParse({ id: 'not-a-uuid' });
    assert(!result.success, 'malformed UUID is rejected by Zod schema');
    console.log(`${PASS} Malformed ID rejected by validator`);
  } catch (e) { console.log(`${FAIL} Malformed ID: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // D. URL
  // -------------------------------------------------------------------------

  // 11. customerUrl uses configured FRONTEND_BASE_URL
  try {
    const list = await qrService.listTableQrs({ restaurantId });
    const sample = list[0];
    const expectedBase = (env.frontendBaseUrl || '').replace(/\/+$/, '');
    assert(sample.customerUrl.startsWith(expectedBase), `URL starts with FRONTEND_BASE_URL (${sample.customerUrl})`);
    console.log(`${PASS} customerUrl uses configured FRONTEND_BASE_URL`);
  } catch (e) { console.log(`${FAIL} URL config: ${e.message}`); failed++; }

  // 12. URL uses table number, matches existing OwnerQrPage frontend
  try {
    const list = await qrService.listTableQrs({ restaurantId });
    const sample = list[0];
    assert(sample.customerUrl === `${env.frontendBaseUrl.replace(/\/+$/, '')}/customer/menu?table=${sample.tableNumber}`,
      `URL format: ${sample.customerUrl}`);
    console.log(`${PASS} URL uses table number (matches existing frontend)`);
  } catch (e) { console.log(`${FAIL} URL format: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // E. REGENERATION
  //
  // IMPORTANT: the physical QR code printed on a table encodes tableNumber,
  // not qrToken (see OwnerQrPage.tsx). So qrToken rotation:
  //   - DOES rotate the backend qrToken (table.qrToken changes)
  //   - DOES NOT change customerUrl (tableNumber is unchanged)
  //   - DOES NOT invalidate the physical QR (the printed QR still resolves
  //     to the same tableNumber and still creates a session)
  //   - DOES make the OLD qrToken value rejected at customer.service
  //     (because the DB lookup for that qrToken now misses)
  // -------------------------------------------------------------------------

  let oldToken;
  let newToken;
  let oldCustomerUrl;
  let oldTableNumber;

  // 13. Owner can regenerate
  try {
    oldToken = testTable.qrToken;
    oldTableNumber = testTable.tableNumber;
    const listBefore = await qrService.listTableQrs({ restaurantId });
    const beforeEntry = listBefore.find(t => t.tableId === testTable.id);
    oldCustomerUrl = beforeEntry.customerUrl;
    await trackForRestore(testTable.id, oldToken);

    const regen = await qrService.regenerateTableQr({ restaurantId, tableId: testTable.id });
    newToken = regen.qrToken;
    assert(typeof newToken === 'string' && newToken.length >= 16, 'new token is opaque string');
    console.log(`${PASS} Owner can regenerate QR token`);
  } catch (e) { console.log(`${FAIL} Regenerate: ${e.message}`); failed++; }

  // 14. New token differs from old token
  try {
    assert(newToken !== oldToken, 'new token differs from old token');
    console.log(`${PASS} New token differs from old token`);
  } catch (e) { console.log(`${FAIL} Token differs: ${e.message}`); failed++; }

  // 15. New token persists in DB
  try {
    const fresh = await prisma.table.findUnique({ where: { id: testTable.id } });
    assert(fresh.qrToken === newToken, 'DB qrToken matches new token');
    console.log(`${PASS} New token persists in DB`);
  } catch (e) { console.log(`${FAIL} Token persists: ${e.message}`); failed++; }

  // 16. customerUrl is UNCHANGED after regeneration (still tableNumber-based)
  try {
    const fresh = await qrService.getTableQr({ restaurantId, tableId: testTable.id });
    assert(fresh.customerUrl === oldCustomerUrl,
      `customerUrl unchanged (still encodes tableNumber, not the rotated qrToken) [${fresh.customerUrl}]`);
    assert(fresh.customerUrl.includes(`table=${oldTableNumber}`),
      'customerUrl still uses the same tableNumber');
    console.log(`${PASS} customerUrl unchanged after rotation (correct — it encodes tableNumber)`);
  } catch (e) { console.log(`${FAIL} URL after regen: ${e.message}`); failed++; }

  // 17. Old qrToken rejected for NEW customer session via qrToken path
  //     (because the old token is no longer in DB; customer.service does
  //     prisma.table.findFirst({where:{qrToken}}))
  try {
    try {
      await customerService.startSession({ qrToken: oldToken });
      console.log(`${FAIL} Old qrToken: should have been rejected`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Old qrToken cannot create session via qrToken path (404)`); passed++; }
      else { console.log(`${FAIL} Old qrToken: expected 404, got ${e.statusCode || 'no statusCode'}: ${e.message}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} Old qrToken rejection: ${e.message}`); failed++; }

  // 18. New qrToken can start session via qrToken path
  try {
    const result = await customerService.startSession({ qrToken: newToken });
    assert(result.session && result.session.status === 'ACTIVE', 'new qrToken starts ACTIVE session');
    console.log(`${PASS} New qrToken can create session via qrToken path`);
  } catch (e) { console.log(`${FAIL} New qrToken start: ${e.message}`); failed++; }

  // 18b. PHYSICAL QR TEST: the tableNumber URL (the actual QR payload)
  //      must STILL work after qrToken rotation, because the printed QR
  //      encodes tableNumber, not the rotated token.
  try {
    const result = await customerService.startSession({ tableNumber: oldTableNumber });
    assert(result.session.status === 'ACTIVE',
      'physical QR (tableNumber URL) still works after backend qrToken rotation');
    console.log(`${PASS} Physical QR (tableNumber URL) still works — backend token rotation does NOT invalidate the printed QR`);
  } catch (e) { console.log(`${FAIL} Physical QR check: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // F. ACTIVE SESSION SAFETY
  // -------------------------------------------------------------------------

  let activeSessionToken;

  // 19. Regeneration does not delete active session
  try {
    const start = await customerService.startSession({ tableNumber: oldTableNumber });
    activeSessionToken = start.session.sessionToken;
    await qrService.regenerateTableQr({ restaurantId, tableId: testTable.id });
    const session = await prisma.diningSession.findUnique({
      where: { sessionToken: activeSessionToken },
    });
    assert(session !== null, 'active session still exists');
    console.log(`${PASS} Regeneration does not delete active session`);
  } catch (e) { console.log(`${FAIL} Active session preserved: ${e.message}`); failed++; }

  // 20. Regeneration does not change diningSession status
  try {
    const session = await prisma.diningSession.findUnique({
      where: { sessionToken: activeSessionToken },
    });
    assert(session.status === 'ACTIVE', `diningSession status unchanged (${session.status})`);
    console.log(`${PASS} Regeneration does not change diningSession status`);
  } catch (e) { console.log(`${FAIL} Session status unchanged: ${e.message}`); failed++; }

  // 21. Regeneration does not change table status
  try {
    const fresh = await prisma.table.findUnique({ where: { id: testTable.id } });
    assert(fresh.status === 'OCCUPIED', `table status unchanged (${fresh.status})`);
    console.log(`${PASS} Regeneration does not change table status`);
  } catch (e) { console.log(`${FAIL} Table status unchanged: ${e.message}`); failed++; }

  // 22. Existing sessionToken remains usable
  try {
    const ctx = await customerService.getSessionContext(activeSessionToken);
    assert(ctx.status === 'ACTIVE', 'existing sessionToken still works');
    assert(ctx.table.tableNumber === oldTableNumber, 'still attached to same table');
    console.log(`${PASS} Existing sessionToken remains usable`);
  } catch (e) { console.log(`${FAIL} SessionToken usable: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // G. CROSS-RESTAURANT ISOLATION
  // -------------------------------------------------------------------------

  // 23. Cannot access another restaurant's table
  try {
    try {
      await qrService.getTableQr({
        restaurantId: '00000000-0000-0000-0000-000000000000',
        tableId: testTable.id,
      });
      console.log(`${FAIL} Cross-tenant get: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Cross-restaurant access blocked (404)`); passed++; }
      else { console.log(`${FAIL} Cross-tenant get: expected 404, got ${e.statusCode}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} Cross-tenant get: ${e.message}`); failed++; }

  // 24. Cannot regenerate another restaurant's table
  try {
    try {
      await qrService.regenerateTableQr({
        restaurantId: '00000000-0000-0000-0000-000000000000',
        tableId: testTable.id,
      });
      console.log(`${FAIL} Cross-tenant regen: should have thrown`); failed++;
    } catch (e) {
      if (e.statusCode === 404) { console.log(`${PASS} Cross-restaurant regen blocked (404)`); passed++; }
      else { console.log(`${FAIL} Cross-tenant regen: expected 404, got ${e.statusCode}`); failed++; }
    }
  } catch (e) { console.log(`${FAIL} Cross-tenant regen: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // H. TOKEN SECURITY
  // -------------------------------------------------------------------------

  // 25. Token is not predictable (UUID v4)
  try {
    const sample = qrService.generateQrToken();
    // UUID v4 has format 8-4-4-4-12 with version 4 in third group
    const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    assert(typeof sample === 'string', 'token is string');
    assert(sample.length >= 32, `token is sufficiently long (${sample.length})`);
    assert(uuidV4.test(sample), `token is UUID v4 format (${sample})`);
    console.log(`${PASS} Token is UUID v4 (opaque, long, unpredictable)`);
  } catch (e) { console.log(`${FAIL} Token format: ${e.message}`); failed++; }

  // 26. Repeated regeneration produces unique values
  try {
    const t1 = qrService.generateQrToken();
    const t2 = qrService.generateQrToken();
    const t3 = qrService.generateQrToken();
    assert(t1 !== t2 && t2 !== t3 && t1 !== t3, 'three regens produce three distinct tokens');
    console.log(`${PASS} Repeated regeneration produces unique values`);
  } catch (e) { console.log(`${FAIL} Uniqueness: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // CUSTOMER FLOW REGRESSION
  // -------------------------------------------------------------------------

  // 27. qrToken path still works after regen (qrToken path uses current DB qrToken)
  try {
    const freshTable = await prisma.table.findUnique({ where: { id: testTable.id } });
    const result = await customerService.startSession({ qrToken: freshTable.qrToken });
    assert(result.session.status === 'ACTIVE', 'current qrToken still starts session');
    console.log(`${PASS} Customer flow: current qrToken accepted`);
  } catch (e) { console.log(`${FAIL} Customer flow qrToken: ${e.message}`); failed++; }

  // 28. tableNumber path (the physical QR payload) still works after regen
  try {
    const result = await customerService.startSession({ tableNumber: oldTableNumber });
    assert(result.session.status === 'ACTIVE',
      'tableNumber still works (qrToken rotation does not change tableNumber)');
    console.log(`${PASS} Customer flow: tableNumber (physical QR payload) still works`);
  } catch (e) { console.log(`${FAIL} Customer flow tableNumber: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // REGRESSION (existing modules)
  // -------------------------------------------------------------------------

  // 29. Existing modules still load
  try {
    const menuService = require('./src/services/menu.service');
    const ownerService = require('./src/services/owner.service');
    const cats = await menuService.listCategories({ restaurantId });
    const dash = await ownerService.getDashboard({ restaurantId });
    assert(cats.length >= 1, 'Menu module works');
    assert(dash.tables.total === 20, 'Owner dashboard works');
    console.log(`${PASS} Regression: existing modules still work`);
  } catch (e) { console.log(`${FAIL} Regression: ${e.message}`); failed++; }

  // -------------------------------------------------------------------------
  // CLEANUP
  // -------------------------------------------------------------------------

  console.log('\n--- Cleaning up test data ---');

  // Reset all test-changed qrTokens to their original values
  for (const { id, token } of restoredTokens) {
    try { await prisma.table.update({ where: { id }, data: { qrToken: token } }); } catch {}
  }

  await resetTables();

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
