function round2(n) {
  return Math.round(n * 100) / 100;
}

// Works fine on an empty array — all sums reduce to 0, no special-casing needed.
function computeBillTotals(orders) {
  return {
    orderCount: orders.length,
    subtotal: round2(orders.reduce((s, o) => s + Number(o.subtotal), 0)),
    gstAmount: round2(orders.reduce((s, o) => s + Number(o.gst_amount), 0)),
    total: round2(orders.reduce((s, o) => s + Number(o.total), 0)),
  };
}

module.exports = { round2, computeBillTotals };
