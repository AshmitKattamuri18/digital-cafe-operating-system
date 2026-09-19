// Wraps async route handlers so rejected promises reach the error middleware
// without try/catch in every controller: router.get('/', asyncHandler(listFn))

const asyncHandler = (fn) => (req, res, next) => {
  return Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = asyncHandler;
