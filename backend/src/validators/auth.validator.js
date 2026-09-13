// Auth request schemas (Zod). Future modules add their own files here
// (e.g. menu.validator.js) and reuse validate() from middleware.

const { z } = require('zod');

const loginSchema = z
  .object({
    email: z.string().min(1, 'Email is required').email('Invalid email address'),
    password: z.string().min(1, 'Password is required'),
  })
  .strict();

module.exports = { loginSchema };
