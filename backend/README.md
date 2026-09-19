# Digital Café Operating System — Backend

Backend API for a **single-café** Digital Café OS: customer menu website, kitchen/chef website,
owner/management website, table QR identification, ordering with running + final bills, UPI payment
verification, kitchen order management, waiter requests, table management, expenses, profit/loss,
reports, and real-time updates between customer, kitchen and owner.

> **Status — Step 1 (foundation only).** Express server, health check, central error handling,
> stub API namespaces, Socket.IO wiring, Prisma/PostgreSQL connection config. No business logic yet
> (no auth, ordering, kitchen, payments, analytics — those come in later steps).

## Tech stack

Node.js · Express.js · PostgreSQL · Prisma ORM · Socket.IO · dotenv · CORS · Helmet · Morgan ·
bcryptjs · jsonwebtoken · Zod (validation, from Step 2 onwards)

## Prerequisites

- Node.js ≥ 18
- PostgreSQL running locally (or any reachable Postgres URL)

## 1. Install dependencies

```bash
cd backend
npm install
```

## 2. Configure `.env`

```bash
cp .env.example .env   # Windows (git-bash): cp works; or copy the file manually
```

Then edit `.env`:

| Variable       | Meaning                                    |
| -------------- | ------------------------------------------ |
| `PORT`         | Port the API listens on (default `5000`)   |
| `DATABASE_URL` | PostgreSQL connection string for Prisma    |
| `JWT_SECRET`   | Signing secret for auth tokens (later)     |
| `FRONTEND_URL` | Frontend origin(s) allowed by CORS/ Socket |

## 3. Start PostgreSQL

Local Postgres must be running and the database in `DATABASE_URL` must exist, e.g.:

```bash
createdb cafe_os
# then, once models exist (later step): npx prisma migrate dev
```

Step 1 needs no tables — only the connection string. Run `npx prisma generate` to verify the
Prisma client builds against `prisma/schema.prisma`.

## 4. Start the backend

```bash
npm run dev   # development (nodemon + restarts)
npm start     # production (plain node)
```

Server URL: `http://localhost:5000` (or your `PORT`).

## 5. Health check

```bash
curl http://localhost:5000/api/health
# {"success":true,"message":"Digital Cafe OS backend is running"}
```

Socket.IO handshakes on the same origin: `http://localhost:5000` (polling path `/socket.io/`).

## Folder structure

```
backend/
├── src/
│   ├── config/      # env.js (dotenv, single settings source), db.js (Prisma singleton)
│   ├── controllers/ # (Step 2+) one file per module, thin HTTP layer
│   ├── middleware/  # errorHandler.js (404 + central errors); auth/validate later
│   ├── routes/      # index.js (central router + module stubs); *.routes.js later
│   ├── services/    # (Step 2+) business logic, Prisma access
│   ├── models/      # (later) plain helpers if ever needed — Prisma schema is the model
│   ├── sockets/     # index.js (initSockets/getIO); event handlers later
│   ├── utils/       # AppError.js, asyncHandler.js (shared by both developers)
│   └── validators/  # (Step 2+) Zod schemas, one file per module
│   ├── app.js       # Express factory (middleware + routes + errors)
│   └── server.js    # Entry: HTTP server + Socket.IO + listen (no business logic)
├── prisma/
│   └── schema.prisma  # Step 1: connection only; domain models in a later step
├── .env               # local secrets (git-ignored)
├── .env.example       # placeholders (committed)
└── package.json
```

## Future module structure (one router + controller + service + validator each)

`/api/auth` · `/api/customer` · `/api/orders` · `/api/kitchen` · `/api/owner` · `/api/menu` ·
`/api/tables` · `/api/bills` · `/api/payments` · `/api/expenses` · `/api/analytics` · `/api/qr` ·
`/api/waiter-requests`

Each currently returns `501 { success:false, message:"<name> module not implemented yet" }`.

## Database (Prisma + PostgreSQL)

```bash
npx prisma migrate dev --name <migration_name>  # create + apply migration
npm run db:seed                                 # seed restaurant, 20 tables, menu, dev users
npx prisma studio                               # visual DB browser
```

### Development seed credentials (local only — seeded by `npm run db:seed`)

| Role    | Email                    | Password    |
| ------- | ------------------------ | ----------- |
| OWNER   | owner@digitalcafe.local  | Owner@123   |
| KITCHEN | kitchen@digitalcafe.local | Kitchen@123 |

Passwords are stored bcrypt-hashed. Change or remove these accounts before any production use.

## Authentication & shared infrastructure (Step 3)

### Login

```bash
curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"owner@digitalcafe.local","password":"Owner@123"}'
# {"success":true,"message":"Login successful","token":"<JWT>","user":{...}}
```

- JWT claims: `userId`, `role`, `restaurantId`. Expiry 8h (`JWT_EXPIRES_IN` overrides).
- Wrong credentials → 401 generic message (no user enumeration); disabled account → 403.
- Login is rate-limited (100 attempts / 15 min per IP).

### Authenticated requests

Send `Authorization: Bearer <token>` on staff endpoints. `GET /api/auth/me`
returns the current user (never `passwordHash`).

### Logout

JWTs are stateless — there is no server-side logout endpoint. Clients log out
by discarding the stored token. No token blacklist exists at this stage.

### Reusable building blocks for future modules

| Helper | Location | Use |
| ------ | -------- | --- |
| `requireAuth` | `src/middleware/requireAuth.js` | gate staff routes (401); sets `req.user` |
| `requireRole(...roles)` | `src/middleware/requireRole.js` | role gate AFTER `requireAuth` (403) |
| `validate({body,query,params})` | `src/middleware/validate.js` | Zod validation → 400 `{success:false,message,errors}` |
| `AppError` | `src/utils/AppError.js` | `throw new AppError(msg, statusCode)` |
| `asyncHandler` | `src/utils/asyncHandler.js` | wrap async controllers |
| `successResponse(res, body, status?)` | `src/utils/ApiResponse.js` | `{success:true, ...body}` envelope |
| `signToken/verifyToken` | `src/utils/jwt.js` | JWT issue/verify |

Error shape everywhere: `{success:false, message}` (+ `errors[]` for validation).
Stacks appear only outside production; malformed JSON → 400.

### Socket.IO

- Same origin as the API (`http://localhost:5000`), path `/socket.io/`.
- Event names: `src/sockets/events.js` (`SOCKET_EVENTS`); rooms: `kitchen`,
  `owner`, `table:<id>`, `session:<token>` (`ROOM` helpers).
- Emit from future services via `src/sockets/emitters.js`:
  `emitToKitchen / emitToOwner / emitToTable / emitToSession / emitToAll`
  — payloads must already be safe (no hashes, tokens, secrets).
- Staff sockets authenticate with their JWT (`handshake.auth.token`);
  KITCHEN auto-joins `kitchen`, OWNER joins `owner` + `kitchen`.
  Customer kiosks connect as guests for now; session-scoped customer socket
  auth arrives in a later step.


## Billing module

Customer-facing billing uses the `sessionToken` as the credential (same
pattern as the customer dining module). Staff can look up bills by id.

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| GET | `/billing/session/:sessionToken` | Running bill — aggregates all orders in the active session |
| POST | `/billing/session/:sessionToken/finalize` | Finalize the running bill → create a `Bill` record (UNPAID) |
| GET | `/billing/:id` | Staff: view bill by id (requires `OWNER` or `KITCHEN` role) |

- Running bill is computed server-side from `OrderItem.unitPrice` snapshots
  (preserves historical menu pricing; a later price change does not alter
  an already-placed order).
- Subtotal, GST (5%, whole-rupee rounding), and grand total are always
  recomputed from the DB — client-supplied values are never accepted.
- Finalization is transaction-safe: a Prisma transaction creates the `Bill`
  and checks for duplicates. A session can have exactly one Bill.
- Finalizing creates a `Bill` (status `UNPAID`) but does **not** release the
  table or mark the session as paid — payment/UPI is a separate module.
- Socket.IO: `bill:finalized` emits to `session:<token>`, `kitchen`, and
  `owner` rooms after the DB transaction commits.
## Kitchen module

## Payment module

Customer-facing payment uses the `sessionToken` as the credential (same
pattern as the customer dining/billing modules). Staff can look up payments by id.

### Endpoints

| Method | Endpoint | Auth | Purpose |
| ------ | -------- | ---- | ------- |
| POST | `/payments/session/:sessionToken` | sessionToken | Initiate payment → creates PENDING payment |
| POST | `/payments/session/:sessionToken/verify` | sessionToken | Verify payment → marks SUCCESSFUL (dev/mock) |
| POST | `/payments/session/:sessionToken/cancel/:paymentId` | sessionToken | Cancel a pending payment |
| POST | `/payments/session/:sessionToken/fail/:paymentId` | sessionToken | Mark a pending payment as failed |
| GET | `/payments/bill/:billId` | OWNER, KITCHEN | List payments for a bill |
| GET | `/payments/:id` | OWNER, KITCHEN | Get a single payment by id |

### Request/response examples

**Initiate payment**
```bash
curl -X POST http://localhost:5000/api/payments/session/YOUR_SESSION_TOKEN \
  -H "Content-Type: application/json" \
  -d '{"method":"UPI"}'
# 201 → {success:true, message:"Payment initiated.", payment:{paymentId, billId, amount, method, status:"PENDING"}}
```

**Verify payment (development/mock)**
```bash
curl -X POST http://localhost:5000/api/payments/session/YOUR_SESSION_TOKEN/verify \
  -H "Content-Type: application/json" \
  -d '{"transactionId":"upi-txn-123"}'
# 200 → {success:true, payment:{paymentId, status:"SUCCESSFUL", transactionId, completedAt}}
```

**Cancel payment**
```bash
curl -X POST http://localhost:5000/api/payments/session/YOUR_SESSION_TOKEN/cancel/PAYMENT_ID \
  -H "Content-Type: application/json" -d '{}'
```

**Fail payment**
```bash
curl -X POST http://localhost:5000/api/payments/session/YOUR_SESSION_TOKEN/fail/PAYMENT_ID \
  -H "Content-Type: application/json" -d '{"reason":"Insufficient funds"}'
```

### Security invariants

- **Amount is always derived from `Bill.total`** — client-supplied amounts are never accepted.
- Payment can only be initiated for a **COMPLETED** session (bill finalized).
- A customer can only access their own session's payment — cross-session access returns 404.
- Staff endpoints are gated by JWT + role.

### Development/mock verification — NOT real UPI

> ⚠️ **Important**: Payment verification uses a **development/mock path**. There is no
> real UPI/bank gateway integration. In `NODE_ENV !== 'production'`, verification
> always succeeds and logs `[DEVELOPMENT MODE] Payment verification simulated.`.
> The `transactionId` is stored on the payment record but no actual bank call is made.
> Replace this with a real gateway callback handler before production use.

### Payment state machine

```
Payment:
  INITIATED/PENDING → SUCCESSFUL  (on verifyPayment)
  PENDING            → FAILED      (on failPayment)
  PENDING            → CANCELLED   (on cancelPayment)
  (SUCCESSFUL cannot be changed)
```

### Table release (only on successful payment)

Atomic transaction (all-or-nothing):
```
Payment.status   PENDING  → SUCCESSFUL
Bill.status      UNPAID   → PAID
Table.status     OCCUPIED → AVAILABLE
DiningSession    COMPLETED (unchanged)
```

Failed/cancelled payments do **not** release the table.

### Concurrency safety

- Two simultaneous `verifyPayment` calls: exactly one succeeds, the other receives
  404 "No pending payment found" (the payment is already SUCCESSFUL).
- The `transactionId` unique constraint also guards against double-verification.
- `initiatePayment` is idempotent: calling it again returns the existing PENDING payment.

### Socket.IO events (after DB transaction commits)

| Event | Rooms | Trigger |
| ----- | ----- | ------- |
| `payment:initiated` | session, kitchen, owner | payment created |
| `payment:verified` | session, kitchen, owner | payment SUCCESSFUL |
| `table:status-changed` | session, kitchen, owner | table released |

Socket emission is non-blocking and errors are caught (DB commit is never rolled back due to a failed emit).

## Owner Dashboard module

> Analytics, expense management, menu CRUD, QR generation, and report exports are
> intentionally deferred to later modules.

### Authorization

All endpoints require:
- `Authorization: Bearer <JWT>` header
- JWT `role` claim must be `OWNER`

Single-café: `restaurantId` is always sourced from the JWT, never from the request.

### Endpoints

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| GET | `/owner/dashboard` | Operational snapshot: table counts, active sessions/orders, order-status breakdown, bills-by-status, outstanding amount |
| GET | `/owner/tables` | All 20 tables with status and active-session info |
| GET | `/owner/sessions` | Dining sessions (active by default). `?status=ACTIVE,COMPLETED` |
| GET | `/owner/orders` | Orders. `?status=PREPARING&tableNumber=3` |
| GET | `/owner/bills` | Bills + payment status. `?status=UNPAID` |

### Dashboard snapshot fields

```json
{
  "tables": { "total": 20, "available": 14, "occupied": 6, ... },
  "activeSessions": 6,
  "activeOrders": 12,
  "ordersByStatus": { "ORDER_PLACED": 3, "PREPARING": 5, "READY": 2, ... },
  "billsByStatus": { "UNPAID": 2, "PAYMENT_PENDING": 1, "PAID": 8 },
  "outstandingAmount": 2196.00
}
```

### Security invariants

- No `sessionToken` appears in any owner response.
- Financial totals are always derived from the DB (`Order.subtotal/gst/total`, `Bill.total`).
- Client-supplied `restaurantId`, totals, or ownership are never trusted.
- `transactionId`, `providerReference`, and other payment secrets are never returned.

### Socket.IO

Owner sockets join the `owner` room automatically on authentication.
They receive all events already emitted to `owner` (see Payment, Kitchen modules).
No new socket events were added — existing `payment:initiated`, `payment:verified`,
`table:status-changed`, `order:status-changed`, and `bill:finalized` cover owner visibility.

## Staff Table Management module (OWNER + KITCHEN)

> Fills the gap between the public customer QR flow and the OWNER-only dashboard.
> Kitchen staff can now view table state and trigger controlled status changes.

### Authorization

- `GET /api/tables` and `GET /api/tables/:id` — OWNER **or** KITCHEN JWT.
- `PATCH /api/tables/:id/status` — OWNER **or** KITCHEN JWT.
- `restaurantId` is always derived from the JWT; client-supplied values are never trusted.
- Foreign-restaurant table IDs return 404.

### Endpoints

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| GET | `/api/tables` | List all 20 tables with active-session context |
| GET | `/api/tables/:id` | Single table by Prisma UUID `id` (not tableNumber) |
| PATCH | `/api/tables/:id/status` | Manual status change with session invariants |

### Table response shape (both list and single)

```json
{
  "table": {
    "id": "uuid",
    "tableNumber": 3,
    "status": "OCCUPIED",
    "qrToken": "opaque-token",
    "activeSession": {
      "id": "uuid",
      "startedAt": "2026-09-18T14:00:00Z",
      "orderCount": 2,
      "currentTotal": 648.00
    }
  }
}
```

- `activeSession` is `null` for AVAILABLE tables.
- `currentTotal` is summed from `Order.total` (authoritative DB snapshots, never recomputed from current menu prices).
- `sessionToken` is **never** exposed to staff.
- Tables are ordered by `tableNumber` ascending.

### Manual status-transition rules

| Requested | Allowed? | Condition |
| --------- | -------- | --------- |
| `OCCUPIED` | ❌ 409 | Staff cannot fabricate occupancy — use the customer QR/session flow. |
| `AVAILABLE` | ❌ 409 | Cannot release a table while an active `DiningSession` exists. |
| Other valid `TableStatus` values | ✅ | No session invariant conflict (informational only). |

### Socket.IO events

| Event | Rooms | Trigger |
| ----- | ----- | ------- |
| `table:status-changed` | `kitchen`, `owner`, `table:<id>` | Session start (OCCUPIED), payment release (AVAILABLE), staff PATCH |

Payload: `{ tableId, tableNumber, status, diningSessionId }`.
Socket failure is non-blocking (DB commit never rolls back).

### Security invariants

- No `sessionToken` in any staff response.
- `restaurantId` always from JWT — cross-restaurant IDs → 404.
- Status transitions validated against active `DiningSession` state.

> Analytics, expense management, QR generation, and report exports are intentionally deferred.

### Authorization

All endpoints require `Authorization: Bearer <JWT>` with `role: OWNER`.
KITCHEN is not permitted. Single-café: `restaurantId` is always derived from the JWT.

### Endpoints

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| GET | `/menu/categories` | List all categories with item counts |
| POST | `/menu/categories` | Create a category (409 if name duplicates) |
| PATCH | `/menu/categories/:id` | Update name, description, displayOrder, isActive |
| DELETE | `/menu/categories/:id` | Delete (409 if items exist; DB-level `onDelete: Restrict`) |
| GET | `/menu/items` | List items. `?categoryId=&isAvailable=true\|false` |
| POST | `/menu/items` | Create an item |
| GET | `/menu/items/:id` | Get one item |
| PATCH | `/menu/items/:id` | Update any field |
| DELETE | `/menu/items/:id` | Delete (409 if used in historical orders; use isAvailable=false instead) |

### Price history invariant

Changing `sellingPrice` on a MenuItem does **not** alter `OrderItem.unitPrice` or
`OrderItem.itemTotal` for already-placed orders. The customer order flow always reads
`MenuItem.sellingPrice` fresh from the DB at order time and stores a price snapshot.

### Availability invariant

When `isAvailable = false`, the customer order creation service immediately rejects
attempts to order that item (409 `"..." is currently unavailable.`). No client-side
toggle can bypass this check.

### Deletion constraints

- **Category with items**: Delete returns 409. Remove or reassign items first.
- **MenuItem used in orders**: Delete returns 409. Set `isAvailable = false` instead.
  Historical `OrderItem` records are preserved and never deleted.

### Socket.IO events

| Event | Payload | Rooms | Trigger |
| ----- | ------- | ----- | ------- |
| `menu:updated` | `{type, action, (item\|category)}` | `owner` | Any structural menu change |
| `menu:availability-changed` | `{itemId, isAvailable}` | `owner` | Availability toggle |

## Expenses module (Owner only)

> Analytics, reporting, charts, and profit calculations are intentionally deferred
> to a future module. This module is a focused CRUD API for owner bookkeeping.

### Authorization

All endpoints require `Authorization: Bearer <JWT>` with `role: OWNER`.
KITCHEN is not permitted. Single-café: `restaurantId` is always derived from the JWT.

### Endpoints

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| GET | `/expenses` | List expenses. `?category=&fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD` |
| GET | `/expenses/:id` | Get one expense |
| POST | `/expenses` | Create an expense |
| PATCH | `/expenses/:id` | Update mutable fields (description, category, amount, date) |
| DELETE | `/expenses/:id` | Delete an expense |

### Request body (POST / PATCH)

```json
{
  "description": "Ingredient purchase for weekend",
  "category": "INGREDIENTS",
  "amount": 1234.56,
  "date": "2026-09-17"
}
```

### Categories (must match the `ExpenseCategory` enum)

`INGREDIENTS`, `ELECTRICITY`, `GAS`, `STAFF_SALARY`, `RENT`, `PACKAGING`, `MAINTENANCE`, `OTHER`.

### Money & date handling

- `amount` is stored as `Decimal(10, 2)` and rounded to 2 decimal places.
- JS floating-point input (e.g. `0.1 + 0.2`) is rounded before persistence, never multiplied.
- `date` is `YYYY-MM-DD` (Postgres `@db.Date`); no timezone shift.
- Server never trusts client-supplied `restaurantId`; ownership is always JWT-derived.

### Security invariants

- All endpoints gated by `requireAuth` + `requireRole('OWNER')`.
- Cross-restaurant access returns safe 404, never leaks the expense.
- `restaurantId` cannot be reassigned via PATCH (validator strict mode ignores unknown fields).
- No creator/owner FK exists in the schema — there is nothing to reassign.

### Socket.IO events

| Event | Payload | Rooms | Trigger |
| ----- | ------- | ----- | ------- |
| `expense:created` | `{expense}` | `owner` | expense created |
| `expense:updated` | `{expense}` | `owner` | expense updated |
| `expense:deleted` | `{expenseId}` | `owner` | expense deleted |

## Analytics & Reports module (Owner only, READ-ONLY)

> JSON aggregates only — no PDF/Excel export in this module.
> Real-time socket events are not added; the owner dashboard fetches on demand.

### Authorization

All endpoints require `Authorization: Bearer <JWT>` with `role: OWNER`.
Single-café: `restaurantId` is always derived from the JWT. KITCHEN is rejected.

### Date range

All endpoints accept optional query params:

- `fromDate=YYYY-MM-DD`
- `toDate=YYYY-MM-DD`

Rules:
- Strict `YYYY-MM-DD` regex; malformed dates → 400.
- `fromDate <= toDate` required; otherwise 400.
- Both omitted → default to current calendar month (UTC).
- Only `fromDate` → through today (UTC).
- Only `toDate` → 30 days before through `toDate`.
- Dates are interpreted as UTC calendar days, matching Postgres `@db.Date` (Expense.date) and `DateTime` (Order.createdAt, Payment.completedAt).

### Endpoints

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| GET | `/analytics/overview` | Compact summary for the selected period |
| GET | `/analytics/sales` | Daily + aggregate sales series |
| GET | `/analytics/orders` | Order status + daily counts |
| GET | `/analytics/menu-performance` | Item + category sales from snapshots |
| GET | `/analytics/expenses` | Expense totals by category + daily |
| GET | `/analytics/reports` | Combined report-ready aggregate |

### Metric definitions

| Metric | Definition |
| ------ | ---------- |
| `revenue` | `SUM(Payment.amount) WHERE Payment.status = SUCCESSFUL AND bill.restaurantId matches` |
| `orderCount` | `COUNT(Order) WHERE createdAt in range` (all orders, paid or not) |
| `paidCount` | Count of Orders whose bill has been PAID with `paidAt` in range |
| `averageOrderValue` | `SUM(Order.total) / COUNT(Order)` — over ALL orders in range (population: orderCount). May include unpaid orders. |
| `averagePaidOrderValue` | `SUM(Order.total) / paidCount` — population matches `revenue` (only orders whose bill is PAID within range). The AOV to use when paired with `revenue`. |
| `expenses` | `SUM(Expense.amount) WHERE date in range` |
| `netAfterRecordedExpenses` | `revenue - expenses` (labelled explicitly; NOT a profit figure — does not include COGS, staff costs from orders, etc.) |
| `item sales` | Aggregated from `OrderItem.unitPrice`/`itemTotal` **snapshots**, never current `MenuItem.sellingPrice`. Items deleted/deactivated after being ordered still report historical sales. |
| `orderByStatus` | Prisma `groupBy` over `Order.status` |
| `paidBills` | `COUNT(Bill WHERE status = PAID AND paidAt in range)` |
| `tableCoverage` | `distinct(tableId from Order in range) / total tables`. **This is coverage / activity, NOT occupancy-duration utilization** — the current schema does not store per-table occupied duration history. True time-based utilization would require `occupiedAt`/`vacatedAt` columns which are not in the schema. |
| `successfulPayments` | Count of `Payment.status = SUCCESSFUL` in range |

### Money safety

- All amounts are `Decimal(10,2)` in the DB.
- Service uses `Prisma.Decimal` for new values and `Number(decimal)` for read aggregates.
- No floating-point arithmetic on authoritiative money; only for ratio/percentage displays.
- Historical `OrderItem.unitPrice`/`itemTotal` are immutable snapshots; never re-derived from current menu prices.

### Security

- All queries scoped to `req.user.restaurantId`.
- Client cannot supply `restaurantId` (validator strict mode ignores unknown fields).
- Cross-tenant queries return zero aggregates (no leak).
- No `sessionToken`, password hashes, or payment secrets exposed.

## QR Management module (Owner only)

> Reuses the existing `Table.qrToken` column — no schema changes required.
>
> **Architectural note (important):** The active frontend
> `OwnerQrPage` (`src/pages/owner/OwnerQrPage.tsx`) encodes the
> **table number**, not the qrToken, into the physical QR code:
> `${FRONTEND_BASE_URL}/customer/menu?table=<tableNumber>`. The customer
> hook (`src/hooks/useTableContext.ts`) reads `?table=` and resolves the
> table by number. **Therefore rotating `Table.qrToken` does NOT
> invalidate the physical QR code printed on a table** — that QR encodes
> the table number, which is unchanged. The `qrToken` field is a
> server-side credential, preserved here for future rotated-QR flows and
> for any alternative QR-payload frontend, but it does not gate entry
> via the current printed QR.

### Authorization

All endpoints require `Authorization: Bearer <JWT>` with `role: OWNER`.
Single-café: `restaurantId` is always derived from the JWT.

### Endpoints

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| GET | `/qr` | List QR info for all 20 tables |
| GET | `/qr/:tableId` | Get QR info for one table |
| POST | `/qr/:tableId/regenerate` | Rotate the table's backend `qrToken` |

### Response payload

```json
{
  "tableId": "uuid",
  "tableNumber": 5,
  "status": "AVAILABLE",
  "qrToken": "uuid-v4",
  "customerUrl": "http://localhost:5173/customer/menu?table=5"
}
```

`customerUrl` is the URL of the actual physical QR code — it encodes
the table number, not the qrToken.

### Customer URL format

`${FRONTEND_BASE_URL}/customer/menu?table=<tableNumber>`

This is the URL of the physical QR code. It matches the active frontend
`OwnerQrPage` exactly.

### QR token security

- Tokens are generated via `crypto.randomUUID()` (UUID v4) — opaque, 36 chars.
- Generated fresh on each regeneration; collisions are extremely rare and
  retried up to 5 times before erroring.
- Tokens are stored in `Table.qrToken` (`@unique`) — no parallel identifier.
- **After rotation, the old qrToken value is no longer valid** for the
  backend `customer.service` `qrToken` lookup path (the DB row no longer
  carries it). However, the physical printed QR (which encodes
  `tableNumber`) continues to resolve the table and create sessions.

### Regeneration behavior

Regenerating a table's `qrToken` is a **backend-token rotation**. It updates
`Table.qrToken` only. It does NOT:

- delete or modify `DiningSession` records
- change `Table.status`
- modify orders, bills, or payments
- invalidate existing `sessionToken`s
- invalidate the physical printed QR (which encodes the unchanged tableNumber)

Already-running customer sessions continue via their opaque `sessionToken`.

### When to use this endpoint

The `/regenerate` endpoint is useful when:

- The backend needs to invalidate a previously-issued `qrToken` value
  (e.g. compromised internal use of the token).
- A future frontend rolls out QR-payload-by-qrToken support — only then
  will rotation invalidate the customer-facing URL.

It is NOT sufficient on its own to invalidate a currently-printed QR
code in the active frontend, because the active QR encodes the table
number. To invalidate a printed QR, replace the printed QR code itself
(reprint with the new URL).

### Socket.IO events

| Event | Payload | Rooms | Trigger |
| ----- | ------- | ----- | ------- |
| `qr:regenerated` | `{tableId, tableNumber}` | `owner` | qrToken rotated |

The new `qrToken` itself is never placed in the socket payload (sockets
are public to owner sockets and tokens are sensitive enough not to
broadcast).

## Kitchen module

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| GET | `/orders?status=&queue=` | Active tickets (default excludes SERVED/PAID). `queue=new\|preparing\|ready\|served\|delayed\|all`; `status=` takes real enums (`ORDER_PLACED,PREPARING`) |
| GET | `/orders/:id` | One ticket with items, session, timing |
| PATCH | `/orders/:id/status` | Body `{status}` only — prices/totals/ownership always come from the DB |
| GET | `/requests?status=` | Waiter requests (default PENDING + ACKNOWLEDGED) |
| PATCH | `/requests/:id` | Body `{action: acknowledge\|resolve}` |

- Legal transitions: `ORDER_PLACED→KITCHEN_RECEIVED|PREPARING`,
  `KITCHEN_RECEIVED→PREPARING`, `PREPARING→READY`, `READY→SERVED`.
  Anything else (incl. kitchen setting `PAID`) → 409. Every change writes an
  `OrderStatusHistory` row in the same transaction, recording the staff user.
- Each ticket carries `queue` (new/preparing/ready/served),
  `allowedNext[]` (valid buttons for the UI), `estPrepMins`,
  `prepStartedAt` (derived from status history — no extra schema field),
  `elapsedPrepMins`, and `delayState` (ok/approaching at 80% of estimate/delayed past it).
- Socket fan-out on every mutation: `order:status-changed` → kitchen + table +
  session rooms; `waiter:request-updated` → kitchen + table room.
  `notifyNewOrder()` / `notifyWaiterRequestCreated()` are exported for the
  future customer-ordering flow (kitchen never creates orders itself).
- No table-status mutation: the table lifecycle belongs to the session/billing
  flow (later step); kitchen only reads table numbers.

## Customer dining module (public — sessionToken is the credential)

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| POST | `/customer/session` | Body `{qrToken}` xor `{tableNumber}` → start or resume the table's ACTIVE session (201 created / 200 resumed) |
| GET | `/customer/session/:sessionToken` | Session + table context |
| GET | `/customer/menu?categoryId=` | Active categories with available items only; prices from DB, `foodCost` never exposed |
| POST | `/customer/orders` | Body `{sessionToken, items:[{menuItemId, quantity, notes?}]}` → 201, totals computed server-side |
| GET | `/customer/orders?sessionToken=` | Orders of one session, newest first |
| GET | `/customer/orders/:id?sessionToken=` | One order — 404 unless it belongs to the session |
| POST | `/customer/waiter-requests` | Body `{sessionToken, type, message?}` → create a waiter request for the current session/table |
| GET | `/customer/waiter-requests?sessionToken=` | All waiter requests for the current session, newest first |

- Order math (paise integers, GST 5% rounded — identical to frontend `lib/cart.ts`):
  totals, GST and snapshots come from `MenuItem` rows re-read at order time.
  Extra body fields (price/total/status/ids) are strict-rejected; availability
  re-checked per item; quantities 1–20, ≤50 lines; initial status is always
  `ORDER_PLACED` with a system `OrderStatusHistory` row, all in one transaction.
- Customer sockets join `session:<token>` rooms (token verified against the DB;
  unknown tokens rejected). Staff `kitchen`/`owner` rooms stay role-gated.
- Known limitation: no idempotency key exists on `Order` (schema unchanged by
  design), so a blind client retry creates a second order — the frontend must
  disable double-submit and confirm via `GET /orders` before resending.

## Waiter Requests module

The waiter-requests endpoints are split across the customer surface (public,
sessionToken-authorized) and the kitchen surface (KITCHEN/OWNER JWT).

### Customer endpoints

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| POST | `/customer/waiter-requests` | Body `{sessionToken, type: 'WAITER'\|'PAYMENT_ASSISTANCE', message?}` → 201 |
| GET | `/customer/waiter-requests?sessionToken=` | Own session's waiter requests, newest first |

- The sessionToken is the sole authority. `restaurantId`, `tableId`, `status`,
  and timestamps are derived server-side from the verified `DiningSession`.
  The validator is strict — unknown body fields (e.g. `restaurantId`,
  `tableId`, `status`) are rejected.
- An inactive (`COMPLETED`/`CANCELLED`) dining session cannot create a
  new waiter request — the call returns 409.
- The list endpoint never returns another session's requests — `requireSession`
  resolves the dining session, and the query is scoped by `diningSessionId`.

### Kitchen / staff endpoints

These are part of the existing Kitchen module and require `KITCHEN` or `OWNER`
JWT. They were already implemented by the kitchen module and reused here
without modification.

| Method | Endpoint | Purpose |
| ------ | -------- | ------- |
| GET | `/kitchen/requests?status=` | List waiter requests. Default: `PENDING,ACKNOWLEDGED`. `status` accepts a comma-separated subset of the `WaiterRequestStatus` enum. |
| PATCH | `/kitchen/requests/:id` | Body `{action: 'acknowledge'\|'resolve'}` — transition a request. |

### State machine

```
PENDING ──acknowledge──▶ ACKNOWLEDGED ──resolve──▶ RESOLVED
   │                                                    │
   └──────────────── resolve ──────────────────────────▶│
                                                       │
   Any transition from RESOLVED (or CANCELLED) returns 409.
```

- `PENDING → ACKNOWLEDGED`: staff acknowledges.
- `PENDING → RESOLVED` and `ACKNOWLEDGED → RESOLVED`: both allowed (staff may
  resolve directly without first acknowledging).
- `RESOLVED → ACKNOWLEDGED`, `RESOLVED → RESOLVED`: rejected with 409.
- `ACKNOWLEDGED → ACKNOWLEDGED`: rejected with 409.

### Ownership / security

- Cross-restaurant access returns 404 (no leak). The `where` clause always
  carries `restaurantId: req.user.restaurantId` for staff endpoints and
  `diningSessionId: <verified>` for customer endpoints.
- Client-supplied `restaurantId`/`tableId` are not accepted by the validators
  (`.strict()`). The service signature does not even read those fields.
- The session must be `ACTIVE` to create a waiter request.

### Socket.IO events

| Event | Payload | Rooms | Trigger |
| ----- | ------- | ----- | ------- |
| `waiter:request-created` | `{id, type, status, tableId, diningSessionId}` | `kitchen`, `table:<id>` | Customer creates a request (emitted after DB persist) |
| `waiter:request-updated` | `{requestId, type, status, tableId, tableNumber, diningSessionId}` | `kitchen`, `table:<id>` | Staff acknowledge or resolve (emitted after DB persist) |

The emit is wrapped in the project's existing `safeEmit` helper so socket
failures never roll back the database transaction.

## Two-developer conventions

- No business logic in `server.js` / `app.js`.
- Controllers = HTTP only → call services → services touch Prisma.
- Shared code goes in `utils/` or `middleware/`, never duplicated per module.
- One folder/file per module keeps Git merges clean.
