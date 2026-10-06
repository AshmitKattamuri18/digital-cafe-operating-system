// Kitchen timing helpers — pure functions, no DB.
// Mirrors the frontend delay model (warn at 80% of estimate, breach past it):
// only PREPARING orders can flag; everything else reports "ok".
// prepStartedAt is DERIVED from OrderStatusHistory (latest entry INTO
// PREPARING) — no schema change needed for the live timer.

function getPrepStartedAt(statusHistory) {
  const hits = (statusHistory || []).filter((h) => h.status === 'PREPARING');
  if (!hits.length) return null;
  return hits[hits.length - 1].changed_at;
}

function getEstPrepMins(order) {
  if (order.preparationTime != null) return order.preparationTime;
  const snapshotMax = Math.max(0, ...(order.items || []).map((i) => i.preparationTime ?? 0));
  return snapshotMax > 0 ? snapshotMax : null;
}

function getTimingMeta(order, now = new Date()) {
  const prepStartedAt = getPrepStartedAt(order.statusHistory);
  const estPrepMins = getEstPrepMins(order);

  if (order.status !== 'PREPARING' || !prepStartedAt || estPrepMins == null) {
    return {
      prepStartedAt: prepStartedAt ? new Date(prepStartedAt).toISOString() : null,
      elapsedPrepMins: prepStartedAt
        ? Math.max(0, Math.round((now - new Date(prepStartedAt)) / 60000))
        : null,
      estPrepMins,
      delayState: 'ok',
    };
  }

  const elapsedPrepMins = Math.max(0, (now - new Date(prepStartedAt)) / 60000);
  let delayState = 'ok';
  if (elapsedPrepMins > estPrepMins) delayState = 'delayed';
  else if (elapsedPrepMins >= estPrepMins * 0.8) delayState = 'approaching';

  return {
    prepStartedAt: new Date(prepStartedAt).toISOString(),
    elapsedPrepMins: Math.round(elapsedPrepMins),
    estPrepMins,
    delayState,
  };
}

module.exports = { getPrepStartedAt, getEstPrepMins, getTimingMeta };
