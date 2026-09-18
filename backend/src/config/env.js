require('dotenv').config();

const nodeEnv = process.env.NODE_ENV || 'development';
const port = Number(process.env.PORT || 4000);

const databaseUrl = process.env.DATABASE_URL;

const jwtSecret = process.env.JWT_SECRET || 'dev-secret-change-me';
const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '7d';

const frontendBaseUrl =
  process.env.FRONTEND_BASE_URL || 'http://localhost:3000';

const frontendOrigins = (process.env.CORS_ORIGIN || frontendBaseUrl)
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const gstRate = Number(process.env.GST_RATE || 0.05);

module.exports = {
  nodeEnv,
  port,
  databaseUrl,
  jwtSecret,
  jwtExpiresIn,
  frontendBaseUrl,
  frontendOrigins,
  gstRate,

  // Legacy compatibility for existing remote files
  NODE_ENV: nodeEnv,
  PORT: port,
  DATABASE_URL: databaseUrl,
  JWT_SECRET: jwtSecret,
  JWT_EXPIRES_IN: jwtExpiresIn,
  CORS_ORIGIN: frontendOrigins,
  GST_RATE: gstRate,
};
