// Shared success envelope: { success: true, ...body }.
// Keeps every module's 2xx shape identical without forcing a nested `data` key
// (auth returns { message, token, user } flat — see auth.controller.js).

function successResponse(res, body = {}, statusCode = 200) {
  return res.status(statusCode).json({ success: true, ...body });
}

module.exports = { successResponse };
