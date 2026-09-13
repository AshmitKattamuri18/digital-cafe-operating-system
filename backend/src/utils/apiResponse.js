// Matches docs/API_CONTRACT.md — always respond through these helpers,
// never res.json({...}) directly, so both modules stay consistent.

function success(res, data = {}, message = '', statusCode = 200, pagination = null) {
  const body = { success: true, data, message };
  if (pagination) body.pagination = pagination;
  return res.status(statusCode).json(body);
}

function error(res, statusCode, code, message, details = null) {
  return res.status(statusCode).json({
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  });
}

module.exports = { success, error };
