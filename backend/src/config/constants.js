// Single-café business constants shared by customer/kitchen/billing flows.
// GST math MUST match the frontend (lib/cart.ts): 5%, rounded to the rupee.

const GST_RATE_PCT = 5;
const MAX_QTY_PER_ITEM = 20;
const MAX_ITEMS_PER_ORDER = 50;
const MAX_NOTE_LENGTH = 500;

module.exports = { GST_RATE_PCT, MAX_QTY_PER_ITEM, MAX_ITEMS_PER_ORDER, MAX_NOTE_LENGTH };
