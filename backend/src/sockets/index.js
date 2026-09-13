// Socket.IO foundation. Attaches to the same HTTP server as Express so the
// frontend needs only one URL. No business logic here — future modules emit
// via sockets/emitters.js using names from sockets/events.js.
//
// Connection model:
//   - staffSocketAuth runs first (staff JWT → socket.user; customers → guest)
//   - KITCHEN sockets auto-join `kitchen`; OWNER sockets join `owner` AND
//     `kitchen` (owners watch the kitchen feed too)
//   - clients may additionally join table:/session: rooms via `room:join`
//     (staff rooms are role-gated; customer scoping arrives in a later step)

const { Server } = require('socket.io');
const env = require('../config/env');
const { ROOM } = require('./events');
const { staffSocketAuth } = require('./auth');

let io = null;

function initSockets(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: env.frontendOrigins,
      methods: ['GET', 'POST'],
    },
  });

  io.use(staffSocketAuth);

  io.on('connection', (socket) => {
    // eslint-disable-next-line no-console
    console.log(`[socket] client connected: ${socket.id} role=${(socket.user && socket.user.role) || 'guest'}`);

    if (socket.user && socket.user.role === 'KITCHEN') {
      socket.join(ROOM.kitchen());
    }
    if (socket.user && socket.user.role === 'OWNER') {
      socket.join(ROOM.kitchen());
      socket.join(ROOM.owner());
    }

    socket.on('room:join', (room, ack) => {
      const respond = (ok, message) => {
        if (typeof ack === 'function') ack({ ok, room, message });
      };
      if (typeof room !== 'string') return respond(false, 'Room must be a string');

      if (room === ROOM.kitchen() || room === ROOM.owner()) {
        const allowed =
          (socket.user && socket.user.role === 'KITCHEN' && room === ROOM.kitchen()) ||
          (socket.user && socket.user.role === 'OWNER');
        if (!allowed) return respond(false, 'Staff role required for this room');
      }
      // table:/session: rooms are open for now — session-scoped auth later.
      socket.join(room);
      return respond(true, `Joined ${room}`);
    });

    socket.on('disconnect', (reason) => {
      // eslint-disable-next-line no-console
      console.log(`[socket] client disconnected: ${socket.id} (${reason})`);
    });
  });

  return io;
}

function getIO() {
  if (!io) throw new Error('Socket.IO not initialised — call initSockets(server) first.');
  return io;
}

module.exports = { initSockets, getIO };
