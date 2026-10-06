// Express app factory — all middleware wiring lives here so server.js stays thin
// (server.js only creates the HTTP server + Socket.IO and listens).

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const env = require('./config/env');
const apiRoutes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function createApp() {
  const app = express();

  // Security headers
  app.use(helmet());

  // Cross-origin access for the customer/kitchen/owner frontends
  app.use(
    cors({
      origin: env.frontendOrigins.includes('*') ? true : env.frontendOrigins,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  // Request logging (dev format locally, combined in production)
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));

  // Cashfree webhook must receive the raw request body
  // so its signature can be verified exactly as Cashfree sent it.
  app.use(
    '/api/cashfree/webhook',
    express.raw({ type: 'application/json', limit: '1mb' })
  );

  // Normal JSON bodies for all other APIs
  app.use(express.json({ limit: '1mb' }));

  // All API routes under /api
  app.use('/api', apiRoutes);
  // 404 for unknown routes + centralised error responses (both { success: false })
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
