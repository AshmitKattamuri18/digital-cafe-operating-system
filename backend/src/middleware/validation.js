const { error } = require('../utils/apiResponse');

// Usage: validate(mySchema) as route middleware, where mySchema is a Joi schema.
// validate(mySchema, 'query') to validate req.query instead of req.body.
function validate(schema, property = 'body') {
  return (req, res, next) => {
    const { error: validationError, value } = schema.validate(req[property], {
      abortEarly: false,
      stripUnknown: true,
    });

    if (validationError) {
      const details = validationError.details.map((d) => d.message);
      return error(res, 400, 'VALIDATION_ERROR', 'Request validation failed', details);
    }

    req[property] = value;
    next();
  };
}

module.exports = validate;
