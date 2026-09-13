// Entry point: `npm run dev` (nodemon) or `npm start` (node).
// Creates Express app -> HTTP server -> Socket.IO, then listens.
// No business logic here by convention — keep modules in routes/controllers/services.

const http = require('http');
const createApp = require('./app');
const env = require('./config/env');
const { initSockets } = require('./sockets');

const app = createApp();
const httpServer = http.createServer(app);

initSockets(httpServer);

httpServer.listen(env.port, () => {
  // eslint-disable-next-line no-console
  console.log(`Digital Cafe OS backend running on http://localhost:${env.port} [${env.nodeEnv}]`);
});

process.on('unhandledRejection', (err) => {
  // eslint-disable-next-line no-console
  console.error('[unhandledRejection]', err);
});
