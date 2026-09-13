// Shared error class — throw/catch this in controllers & services so the
// central error middleware can return a consistent { success, message } shape.

class AppError extends Error {
  constructor(message, statusCode = 500, details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details; // e.g. Zod field errors — only sent in non-production if safe
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
