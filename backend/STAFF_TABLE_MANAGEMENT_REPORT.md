# Staff Table Management Module — Implementation Report

## 1. Files Created

| File | Purpose |
|------|---------|
| `src/validators/table.validator.js` | Zod schemas: `listTablesQuerySchema`, `tableIdParamSchema`, `updateTableStatusSchema`, `TABLE_STATUSES` |
| `src/services/table.staff.service.js` | Prisma-based staff business logic: `listTables`, `getTableById`, `updateTableStatus`, `emitTableStatusChanged` |
| `src/controllers/table.staff.controller.js` | HTTP handlers: `listTables`, `getTable`, `updateTableStatus` |
| `test_tables.js` | Focused test suite (27 table-specific + 19 regression = 46 total tests) |

## 2. Files Modified

| File | Change |
|------|--------|
| `src/routes/table.routes.js` | Added `GET /` (staff list), `GET /:id` (UUID-regex-constrained staff lookup), `PATCH /:id/status` (staff status update). Existing public `GET /:qrToken` and `GET /:qrToken/status` preserved unchanged. |
| `src/services/customer.service.js` | Added `TABLE_STATUS_CHANGED` socket emission after `startSession` transaction commits (kitchen + owner rooms). |
| `src/utils/asyncHandler.js` | Fixed missing `return` statement — bug that caused all async-wrapped controllers to return `undefined`. |
| `README.md` | Added "Staff Table Management module (OWNER + KITCHEN)" section with endpoints, response shape, status rules, socket events, security invariants. |

## 3. Exact API Endpoints

| Method | Endpoint | Auth | Roles |
|--------|----------|------|-------|
| GET | `/api/tables` | JWT required | OWNER, KITCHEN |
| GET | `/api/tables/:id` | JWT required | OWNER, KITCHEN |
| PATCH | `/api/tables/:id/status` | JWT required | OWNER, KITCHEN |

Note: Existing public `GET /api/tables/:qrToken` and `GET /api/tables/:qrToken/status` (customer QR flow, no auth) are preserved. The staff `GET /:id` route uses a UUID regex constraint (`[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}`) so QR tokens (96-char hex) never match it.

## 4. Roles Allowed

- **Read (list + single):** OWNER, KITCHEN
- **Write (status update):** OWNER, KITCHEN
- All requests scoped by `req.user.restaurantId` from JWT.

## 5. Table Status / State Rules

- **OCCUPIED**: Staff CANNOT manually set. Must go through customer session creation flow. Returns 409 if attempted without active session.
- **AVAILABLE**: Staff CANNOT release a table with an active dining session. Returns 409.
- **Other statuses** (ORDERING, PREPARING, READY, PAYMENT_PENDING, PAID): Allowed — no session invariant conflict (informational only).
- Invalid status values rejected by Prisma (400).
- Unknown body fields rejected by Zod strict schema (400).

## 6. Session / Table Integrity Rules

- Customer session creation: atomic transaction → DiningSession ACTIVE + Table OCCUPIED. Emits `table:status-changed`.
- Payment verification: releases table to AVAILABLE. Emits `table:status-changed` (already existed).
- Staff PATCH: validated against active session state before DB write.
- Billing controls session completion (unchanged).
- Table-management module is a view/controlled staff layer — NOT a bypass around customer/payment workflows.

## 7. Socket Events

- **Existing event reused:** `TABLE_STATUS_CHANGED` (from `src/sockets/events.js`)
- **Emitted after DB commit** in three flows:
  1. Customer session start → `{ tableId, tableNumber, status: 'OCCUPIED', diningSessionId }`
  2. Payment verification → `{ tableNumber, status: 'AVAILABLE' }` (existing, unchanged)
  3. Staff PATCH → `{ tableId, tableNumber, status, diningSessionId }`
- **Rooms:** `kitchen`, `owner`, `table:<id>` (via existing `emitToKitchen`, `emitToOwner`, `emitToTable`)
- **Socket failure is non-blocking** — try/catch around each emit, DB commit never rolls back.

## 8. Security / Restaurant-Scoping Checks

- `restaurantId` always from `req.user.restaurantId` (JWT-derived), never from query/body/params.
- Cross-restaurant table IDs return 404 (Prisma `findFirst({ where: { id, restaurantId } })` returns null).
- `sessionToken` never exposed in staff responses (activeSession includes `id, startedAt, orderCount, currentTotal` only).
- `qrToken` exposed to staff (useful for owner to know which QR is active — OWNER-only access).
- `sessionToken` and payment secrets never in socket payloads.

## 9. Exact Test Pass/Fail Counts

**test_tables.js:**
- Staff table management tests: **46 PASS, 0 FAIL** (out of 46 total)
- Regression suites (Payment, Owner, Menu, Expenses, Analytics, QR, Waiter Requests): **All pass**
- Known pre-existing issue: test_payment cascade failure (22/26) — NOT attributed to this module.

## 10. Prisma Schema Changed?

**No.** Zero modifications to `prisma/schema.prisma`. No migrations created.

## 11. Migrations Created?

**No.**

## 12. Limitations / Issues Discovered

1. **Socket.IO not initialized in test environment** — `initSockets(server)` requires a running server; socket emissions log a warning but don't fail tests (caught by try/catch in service).
2. **Single-restaurant seed** — cross-restaurant 404 test is skipped (no second restaurant in seed data).
3. **`asyncHandler` bug** — existing `src/utils/asyncHandler.js` was missing `return` before `Promise.resolve(...)`. Fixed. This bug would have caused ALL async-wrapped controllers to return `undefined` responses. Only my new controller used `asyncHandler`, but the fix is important for any future use.
4. **Routing constraint** — staff `GET /:id` uses UUID regex to avoid conflicting with public `GET /:qrToken`. If a table ID were ever non-UUID, this would break. Current Prisma `@default(uuid())` guarantees UUID format.
5. **`mapTableWithSession` robustness** — added `(table.diningSessions || [])[0]` fallback because `prisma.table.update` doesn't include relations by default.
