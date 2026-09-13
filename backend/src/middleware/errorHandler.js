const AppError = require('../utils/AppError');
const env = require('../config/env');

// Must be registered after all routes.
function notFoundHandler(req, res, next) {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

// Centralized error handler.
function errorHandler(err, req, res, next) {
  // Malformed JSON bodies from express.json()
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: 'Malformed JSON in request body',
    });
  }

  const statusCode =
    err instanceof AppError && err.statusCode
      ? err.statusCode
      : err.status || 500;

  const safeStatus =
    Number.isInteger(statusCode) && statusCode >= 400 && statusCode < 600
      ? statusCode
      : 500;

  const code = err.code || 'INTERNAL_ERROR';

  const message =
    safeStatus === 500 && env.nodeEnv === 'production'
      ? 'Something went wrong. Please try again.'
      : err.message || 'Something went wrong';

  const payload = {
    success: false,
    message,
    error: {
      code,
      message,
    },
  };

  // Zod validation details are safe to expose during development.
  if (env.nodeEnv !== 'production' && err.details) {
    payload.details = err.details;
  }

  // Stack traces are development-only.
  if (env.nodeEnv !== 'production' && safeStatus === 500) {
    payload.stack = err.stack;
  }

  return res.status(safeStatus).json(payload);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};