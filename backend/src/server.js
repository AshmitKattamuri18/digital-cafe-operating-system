const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const env = require('./config/env');
const errorHandler = require('./middleware/errorHandler');
const { success } = require('./utils/apiResponse');

const app = express();
app.use(cors({ origin: env.CORS_ORIGIN }));
app.use(express.json());

// Health check — verify this responds before building anything else
app.get('/health', (req, res) => success(res, { status: 'ok' }, 'Server is running'));

// ---- Mount routes below as each phase is built ----
// app.use('/api/menu', require('./routes/customer.routes'));
// app.use('/api/orders', require('./routes/order.routes'));
// app.use('/api/session', require('./routes/session.routes'));
// app.use('/api/bills', require('./routes/bill.routes'));
// app.use('/api/payments', require('./routes/payment.routes'));

app.use(errorHandler); // must be last

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: env.CORS_ORIGIN } });

io.on('connection', (socket) => {
  console.log('socket connected:', socket.id);
  // socket.join(`table:${tableId}`) / socket.join(`restaurant:${restaurantId}:kitchen`) go here in Phase 8
});

server.listen(env.PORT, () => {
  console.log(`Server listening on port ${env.PORT}`);
});

module.exports = { app, server, io };
