const Joi = require('joi');

// Usage: validate(mySchema) as route middleware,
// where mySchema is a Joi schema.
//
// validate(mySchema, 'query') validates req.query instead of req.body.

function validate(schema, property = 'body') {
  return (req, res, next) => {
    const { error: validationError, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
    });

    if (validationError) {
      const details = validationError.details.map((d) => d.message);

      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details,
        },
      });
    }

    req[property] = value;
    next();
  };
}

module.exports = validate;