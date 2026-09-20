const crypto = require('crypto');

function generateBillNumber() {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `BILL-${ts}-${rand}`;
}

module.exports = { generateBillNumber };
