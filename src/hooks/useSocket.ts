import * as React from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './useAuth';
import { ROOM_LEAVE, AUTH_ERROR } from './socketEvents';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL ?? import.meta.env.VITE_API_URL ?? '';

// room:join uses Socket.IO's built-in acknowledgment pattern (not events).
// The backend handler signature is: socket.on('room:join', async (room, sessionToken, ack) => { ... }).
// The client emits: socket.emit('room:join', room, sessionToken, (response) => { ... }).
// Response shape: { ok: boolean, room: string, message: string }.
const ROOM_JOIN_EVENT = 'room:join';

interface UseSocketReturn {
  socket: Socket | null;
  connected: boolean;
  connecting: boolean;
  error: string | null;
  connect: () => void;
  disconnect: () => void;
  /** Join a room. For session rooms, provide the sessionToken for ownership verification.
   *  Returns { ok: boolean, room: string, message: string } via the Socket.IO ack callback. */
  joinRoom: (room: string, sessionToken?: string) => Promise<{ ok: boolean; room: string; message: string }>;
  leaveRoom: (room: string) => void;
  on: (event: string, handler: (...args: unknown[]) => void) => void;
  off: (event: string, handler: (...args: unknown[]) => void) => void;
  clearError: () => void;
}

const SocketContext = React.createContext<UseSocketReturn | null>(null);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const socketRef = React.useRef<Socket | null>(null);
  const [connected, setConnected] = React.useState(false);
  const [connecting, setConnecting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const connect = React.useCallback(() => {
    if (!auth.authenticated || !auth.getAuthToken()) {
      setError('Cannot connect: not authenticated.');
      return;
    }
    if (socketRef.current?.connected) return;

    setConnecting(true);
    setError(null);

    const socket = io(SOCKET_URL, {
      auth: { token: auth.getAuthToken()! },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    });

    socket.on('connect', () => {
      setConnected(true);
      setConnecting(false);
      setError(null);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('connect_error', (err: { message?: string; description?: string }) => {
      const msg = err?.message ?? err?.description ?? 'Socket connection failed.';
      setError(msg);
      setConnecting(false);
    });

    socket.on(AUTH_ERROR, (data: { message: string }) => {
      setError(data?.message ?? 'Authentication error.');
    });

    socketRef.current = socket;
  }, [auth.authenticated, auth.getAuthToken]);

  const disconnect = React.useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setConnected(false);
    setConnecting(false);
  }, []);

  const joinRoom = React.useCallback(
    (room: string, sessionToken?: string): Promise<{ ok: boolean; room: string; message: string }> => {
      return new Promise((resolve) => {
        if (!socketRef.current?.connected) {
          resolve({ ok: false, room, message: 'Socket not connected.' });
          return;
        }
        socketRef.current.emit(
          ROOM_JOIN_EVENT,
          room,
          sessionToken,
          (response: { ok: boolean; room: string; message: string } | undefined) => {
            if (response?.ok) {
              resolve(response);
          } else {
            setError(response?.message ?? `Failed to join room: ${room}`);
            resolve({ ok: false, room, message: response?.message ?? 'Unknown error.' });
          }
        });
      });
    },
    [],
  );

  const leaveRoom = React.useCallback((room: string) => {
    socketRef.current?.emit(ROOM_LEAVE, { room });
  }, []);

  const on = React.useCallback((event: string, handler: (...args: unknown[]) => void) => {
    socketRef.current?.on(event, handler);
  }, []);

  const off = React.useCallback((event: string, handler: (...args: unknown[]) => void) => {
    socketRef.current?.off(event, handler);
  }, []);

  const clearError = React.useCallback(() => setError(null), []);

  // Cleanup on unmount.
  React.useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  // Reconnect when auth token changes (e.g. after login/logout).
  React.useEffect(() => {
    if (auth.authenticated && auth.getAuthToken()) {
      if (socketRef.current) {
        const oldToken = (socketRef.current.io as { engine?: { auth?: { token?: string } } } | undefined)?.engine?.auth?.token;
        if (oldToken !== auth.getAuthToken()) {
          socketRef.current.disconnect();
          socketRef.current = null;
          setConnected(false);
        }
      }
      if (!socketRef.current?.connected) {
        connect();
      }
    } else {
      disconnect();
    }
  }, [auth.authenticated, auth.getAuthToken(), connect, disconnect]);

  const value: UseSocketReturn = {
    socket: socketRef.current,
    connected,
    connecting,
    error,
    connect,
    disconnect,
    joinRoom,
    leaveRoom,
    on,
    off,
    clearError,
  };

  return React.createElement(SocketContext, { value }, children);
}

export function useSocket(): UseSocketReturn {
  const ctx = React.useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}
