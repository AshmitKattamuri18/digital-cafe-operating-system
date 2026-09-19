const crypto = require('crypto');

// Readable, sortable-ish, and collision-resistant. The real uniqueness
// guarantee is the DB's UNIQUE constraint on orders.order_number —
// order.service retries generation on the rare collision.
function generateOrderNumber() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `ORD-${ts}-${rand}`;
}

module.exports = { generateOrderNumber };
