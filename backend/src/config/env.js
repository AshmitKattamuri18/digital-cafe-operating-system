const dotenv = require('dotenv');

dotenv.config();

function required(name, fallback) {
  if (process.env[name]) return process.env[name];

  if (fallback !== undefined && process.env.NODE_ENV !== 'production') {
    console.warn(`[config] ${name} not set — using development fallback.`);
    return fallback;
  }

  throw new Error(`Missing required environment variable: ${name}`);
}

const nodeEnv = process.env.NODE_ENV || 'development';

const port = Number(process.env.PORT || 5000);

const databaseUrl = required(
  'DATABASE_URL',
  'postgresql://postgres:postgres@localhost:5432/cafe_os?schema=public'
);

const jwtSecret = required(
  'JWT_SECRET',
  'dev-only-change-me-before-production'
);

const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '8h';

const frontendBaseUrl =
  process.env.FRONTEND_BASE_URL ||
  process.env.FRONTEND_URL ||
  'http://localhost:5173';

const frontendOrigins = (
  process.env.FRONTEND_URL ||
  process.env.CORS_ORIGIN ||
  'http://localhost:5173'
)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

module.exports = {
  nodeEnv,
  port,
  databaseUrl,
  jwtSecret,
  jwtExpiresIn,
  frontendBaseUrl,
  frontendOrigins,

  // Legacy compatibility for existing remote files
  NODE_ENV: nodeEnv,
  PORT: port,
  DATABASE_URL: databaseUrl,
  JWT_SECRET: jwtSecret,
  JWT_EXPIRES_IN: jwtExpiresIn,
  CORS_ORIGIN: frontendOrigins,
};
