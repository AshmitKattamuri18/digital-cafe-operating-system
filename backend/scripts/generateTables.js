const targetUrl = `${env.frontendBaseUrl}/menu?table=${qrToken}`;
// One-off setup script — NOT an HTTP endpoint. Run manually per restaurant:
//   node scripts/generateTables.js <restaurantId> [count]
//
// Creates `count` tables (default 20) with unique QR tokens, writes a PNG
// QR code per table into ./qr-codes/, each encoding a URL the customer's
// phone camera opens straight into the menu for that table.

const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');

const env = require('../src/config/env');
const { pool } = require('../src/config/database');
const Table = require('../src/models/Table');

async function main() {
  const restaurantId = process.argv[2];
  const count = parseInt(process.argv[3], 10) || 20;

  if (!restaurantId) {
    console.error('Usage: node scripts/generateTables.js <restaurantId> [count]');
    process.exit(1);
  }

  const outDir = path.join(__dirname, '..', 'qr-codes');
  fs.mkdirSync(outDir, { recursive: true });

  const existing = await Table.listByRestaurant(restaurantId);
  let nextTableNumber = existing.length > 0
    ? Math.max(...existing.map((t) => t.table_number)) + 1
    : 1;

  for (let i = 0; i < count; i++) {
    const tableNumber = nextTableNumber++;
    const qrToken = crypto.randomUUID();

    const table = await Table.create({ restaurantId, tableNumber, qrToken });
    const targetUrl = `${env.frontendBaseUrl}/menu?table=${qrToken}`;
    const filePath = path.join(outDir, `table-${tableNumber}.png`);
    await QRCode.toFile(filePath, targetUrl, { width: 400, margin: 2 });

    console.log(`Table ${tableNumber} -> ${table.id} | ${targetUrl} | saved ${filePath}`);
  }

  await pool.end();
  console.log(`Done. ${count} tables created starting at table_number ${nextTableNumber - count}.`);
}

main().catch((err) => {
  console.error('Failed to generate tables:', err);
  process.exit(1);
});
