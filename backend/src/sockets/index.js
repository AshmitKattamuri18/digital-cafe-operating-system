// Socket.IO foundation.
// Attaches to the same HTTP server as Express.

const { Server } = require('socket.io');

const env = require('../config/env');
const prisma = require('../config/db');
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
    console.log(
      `[socket] client connected: ${socket.id} role=${
        (socket.user && socket.user.role) || 'guest'
      }`
    );

    // KITCHEN staff join both the legacy kitchen room and
    // the restaurant-specific kitchen room.
    if (socket.user && socket.user.role === 'KITCHEN') {
      socket.join(ROOM.kitchen());

      if (socket.user.restaurantId) {
        socket.join(
          ROOM.restaurantKitchen(socket.user.restaurantId)
        );
      }
    }

    // OWNER staff join owner + kitchen + restaurant-specific kitchen.
    if (socket.user && socket.user.role === 'OWNER') {
      socket.join(ROOM.kitchen());
      socket.join(ROOM.owner());

      if (socket.user.restaurantId) {
        socket.join(
          ROOM.restaurantKitchen(socket.user.restaurantId)
        );
      }
    }

    // Customer socket joins the room belonging to its table.
    socket.on('join:table', ({ tableId }, ack) => {
      if (!tableId) {
        if (typeof ack === 'function') {
          return ack({
            ok: false,
            message: 'tableId is required',
          });
        }

        return;
      }

      const room = ROOM.table(tableId);
      socket.join(room);

      if (typeof ack === 'function') {
        ack({
          ok: true,
          room,
          message: `Joined ${room}`,
        });
      }
    });

    // Existing generic room join support.
    socket.on('room:join', async (room, sessionToken, ack) => {
      const respond = (ok, message) => {
        if (typeof ack === 'function') {
          ack({ ok, room, message });
        }
      };

      if (typeof room !== 'string') {
        return respond(false, 'Room must be a string');
      }

      // Staff-only rooms.
      if (room === ROOM.kitchen() || room === ROOM.owner()) {
        const allowed =
          (socket.user &&
            socket.user.role === 'KITCHEN' &&
            room === ROOM.kitchen()) ||
          (socket.user && socket.user.role === 'OWNER');

        if (!allowed) {
          return respond(false, 'Staff role required for this room');
        }
      }

      // Session rooms are tied to a real dining session.
      if (room.startsWith('session:')) {
        try {
          const token = room.slice('session:'.length);

          const session = await prisma.diningSession.findUnique({
            where: { sessionToken: token },
            select: {
              id: true,
              tableId: true,
            },
          });

          if (!session) {
            return respond(false, 'Unknown dining session');
          }

          // Ownership verification: if client provides a sessionToken,
          // it must match the room's token.
          if (
            typeof sessionToken === 'string' &&
            sessionToken !== token
          ) {
            return respond(
              false,
              'Session token mismatch — cannot join this room'
            );
          }
        } catch (err) {
          return respond(
            false,
            'Could not verify dining session'
          );
        }
      }

      socket.join(room);
      return respond(true, `Joined ${room}`);
    });

    // Customer-initiated room leave (used when a session ends or is abandoned).
    socket.on('room:leave', ({ room } = {}) => {
      if (!room || typeof room !== 'string') return;
      socket.leave(room);
    });

    socket.on('disconnect', (reason) => {
      // eslint-disable-next-line no-console
      console.log(
        `[socket] client disconnected: ${socket.id} (${reason})`
      );
    });
  });

  return io;
}

function getIO() {
  if (!io) {
    throw new Error(
      'Socket.IO not initialised — call initSockets(server) first.'
    );
  }

  return io;
}

module.exports = { initSockets, getIO };
