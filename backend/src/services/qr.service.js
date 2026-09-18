// Owner QR Management service.
//
// ARCHITECTURAL NOTE — IMPORTANT:
// The active frontend OwnerQrPage (src/pages/owner/OwnerQrPage.tsx)
// encodes the table number, NOT the qrToken, into the physical QR code:
//     /customer/menu?table=<tableNumber>
// The customer hook (useTableContext.ts) reads ?table= and resolves the
// table by number. POST /api/customer/session accepts either qrToken or
// tableNumber. As a result:
//
//   - Rotating Table.qrToken does NOT invalidate the physical QR code
//     printed on a table — that QR encodes tableNumber, which is unchanged.
//   - The qrToken is a server-side credential that may be used by future
//     rotated-QR flows or by an alternative QR-payload frontend; it is
//     preserved here for that purpose, not for immediate QR invalidation.
//   - customerUrl therefore exposes the tableNumber URL — the actual
//     payload the printed QR contains.
//
// This module:
//   1. Exposes qrToken + tableNumber + customerUrl for owner-side QR management.
//   2. Rotates Table.qrToken when requested (atomic write of a new opaque
//      UUID v4 token; collision-retry on the @unique constraint).
//   3. Does NOT touch DiningSession/Order/Bill/Payment/Table.status on
//      rotation — active sessions are unaffected.
//   4. Clearly documents that qrToken rotation is a backend-token rotation,
//      not a physical-QR invalidation (the printed QR continues to work
//      because it encodes the table number, which is unchanged).
//
// Token generation: crypto.randomUUID() — same scheme used by prisma/seed.js
// and scripts/generateTables.js. qrToken is @unique, so a rare collision
// surfaces as Prisma P2002 and is retried up to a small bound.

const crypto = require('node:crypto');
const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const env = require('../config/env');

const MAX_REGEN_ATTEMPTS = 5;

/** Build the customer-facing URL — matches the active frontend OwnerQrPage. */
function buildCustomerUrl(tableNumber) {
  const base = (env.frontendBaseUrl || '').replace(/\/+$/, '');
  return `${base}/customer/menu?table=${tableNumber}`;
}

/** Generate a fresh opaque QR token using the project's existing scheme. */
function generateQrToken() {
  return crypto.randomUUID();
}

/** Serialize a Table into the owner-facing QR payload. */
function toQrPayload(table) {
  return {
    tableId: table.id,
    tableNumber: table.tableNumber,
    status: table.status,
    qrToken: table.qrToken,
    // The customerUrl reflects the ACTUAL physical QR payload (tableNumber),
    // not the backend qrToken. See the ARCHITECTURAL NOTE above.
    customerUrl: buildCustomerUrl(table.tableNumber),
  };
}

/**
 * Fetch all 20 café tables for the authenticated owner, sorted by tableNumber.
 * Restaurant scope always comes from req.user.restaurantId.
 */
async function listTableQrs({ restaurantId }) {
  const tables = await prisma.table.findMany({
    where: { restaurantId },
    orderBy: { tableNumber: 'asc' },
  });
  return tables.map(toQrPayload);
}

/**
 * Fetch a single table's QR info.
 * Cross-restaurant tables return 404 (no leak).
 */
async function getTableQr({ restaurantId, tableId }) {
  const table = await prisma.table.findFirst({
    where: { id: tableId, restaurantId },
  });
  if (!table) throw new AppError('Table not found.', 404);
  return toQrPayload(table);
}

/**
 * Regenerate a table's backend qrToken.
 *
 * What this DOES:
 *   - Persists a new opaque qrToken on Table.qrToken (atomic update).
 *   - Future customer session creation attempts that pass the OLD qrToken
 *     will be rejected (customer.service.resolveTable looks up by qrToken;
 *     a rotated-away token is no longer in the DB).
 *
 * What this does NOT do (and is by design):
 *   - Invalidate the physical QR code printed on the table. The active
 *     OwnerQrPage encodes ?table=<tableNumber> into the QR — the table
 *     number does not change when qrToken is rotated. Customers scanning
 *     the existing physical QR will continue to land on the same table
 *     via the tableNumber path.
 *   - Touch any DiningSession, Order, Bill, Payment, or Table.status row.
 *
 * If true physical-QR invalidation is required (e.g. a table physically
 * moved to a different café), the right primitive is a full Table swap,
 * not qrToken rotation.
 */
async function regenerateTableQr({ restaurantId, tableId }) {
  const existing = await prisma.table.findFirst({
    where: { id: tableId, restaurantId },
  });
  if (!existing) throw new AppError('Table not found.', 404);

  let updated = null;
  for (let attempt = 0; attempt < MAX_REGEN_ATTEMPTS; attempt += 1) {
    const newToken = generateQrToken();
    try {
      updated = await prisma.table.update({
        where: { id: tableId },
        data: { qrToken: newToken },
      });
      break;
    } catch (e) {
      // P2002 = unique constraint violation on qrToken; retry with a fresh token.
      if (e && e.code === 'P2002') continue;
      throw e;
    }
  }
  if (!updated) {
    throw new AppError('Failed to regenerate QR token; please retry.', 500);
  }
  return toQrPayload(updated);
}

module.exports = {
  listTableQrs,
  getTableQr,
  regenerateTableQr,
  // Exported for tests / utility
  buildCustomerUrl,
  generateQrToken,
};
