// validate({ body, query, params }) — shared Zod validation middleware.
//   router.post('/login', validate({ body: loginSchema }), controller);
// - body: parsed result REPLACES req.body (safe: body-parser owns that prop).
// - query/params: Express 4 exposes them via getters, so parsed results are
//   attached as req.validated.query / req.validated.params instead.
// - Failures → 400 { success: false, message: 'Validation failed', errors: [...] }.

function validate({ body, query, params } = {}) {
  return (req, res, next) => {
    try {
      if (body) {
        req.body = body.parse(req.body ?? {});
      }
      const validated = { ...req.validated };
      if (query) validated.query = query.parse(req.query);
      if (params) validated.params = params.parse(req.params);
      if (query || params) req.validated = validated;
      return next();
    } catch (err) {
      if (err && err.name === 'ZodError') {
        return res.status(400).json({
          success: false,
          message: 'Validation failed',
          errors: err.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
            code: issue.code,
          })),
        });
      }
      return next(err);
    }
  };
}

module.exports = validate;
