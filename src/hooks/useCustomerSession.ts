import * as React from 'react';
import { useTableContext } from './useTableContext';
import { useSocket } from './useSocket';
import { get, post, isApiError } from '../lib/api';
import type { Socket } from 'socket.io-client';

const SESSION_STORAGE_KEY = 'cafe-os:customer-session/v1';

export interface CustomerSessionData {
  sessionToken: string;
  tableNumber: number;
  tableId: string;
  tableStatus: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
}

export interface CustomerSessionState {
  session: CustomerSessionData | null;
  loading: boolean;
  error: string | null;
  active: boolean;
  retry: () => Promise<boolean>;
  startTableSession: (tableNumber: number) => Promise<boolean>;
  clearSession: () => void;
}

const CustomerSessionContext =
  React.createContext<CustomerSessionState | null>(null);

interface SessionResponse {
  success: boolean;
  message?: string;
  session?: {
    sessionToken: string;
    table?: {
      id: string;
      tableNumber: number;
      status: string;
    };
    status: string;
    startedAt: string;
    completedAt: string | null;
  };
}

function readStoredSession(): CustomerSessionData | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);

    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.sessionToken === 'string'
    ) {
      return parsed as CustomerSessionData;
    }

    return null;
  } catch {
    return null;
  }
}

function writeStoredSession(data: CustomerSessionData | null): void {
  if (typeof window === 'undefined') return;

  try {
    if (data) {
      window.sessionStorage.setItem(
        SESSION_STORAGE_KEY,
        JSON.stringify(data)
      );
    } else {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

function joinSessionRoom(
  sessionToken: string,
  socket: Socket | null
): void {
  if (!socket) return;

  if (socket.connected) {
    socket.emit(
      'room:join',
      `session:${sessionToken}`,
      () => {}
    );
  }
}

function toSessionData(
  data: NonNullable<SessionResponse['session']>,
  fallback?: CustomerSessionData | null
): CustomerSessionData {
  return {
    sessionToken: data.sessionToken,
    tableNumber:
      data.table?.tableNumber ??
      fallback?.tableNumber ??
      0,
    tableId:
      data.table?.id ??
      fallback?.tableId ??
      '',
    tableStatus:
      data.table?.status ??
      fallback?.tableStatus ??
      'OCCUPIED',
    status: data.status,
    startedAt: data.startedAt,
    completedAt: data.completedAt,
  };
}

export function CustomerSessionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { qrToken } = useTableContext();
  const socket = useSocket();

  const [session, setSession] =
    React.useState<CustomerSessionData | null>(
      readStoredSession
    );

  const [loading, setLoading] = React.useState(false);
  const [error, setError] =
    React.useState<string | null>(null);

  const pendingJoinRef =
    React.useRef<string | null>(null);

  const mountedRef = React.useRef(true);

  // Retry room join when socket connects.
  React.useEffect(() => {
    if (
      pendingJoinRef.current &&
      socket.socket?.connected &&
      session?.sessionToken
    ) {
      const token = pendingJoinRef.current;
      pendingJoinRef.current = null;
      joinSessionRoom(token, socket.socket);
    }
  }, [socket.socket?.connected, session?.sessionToken]);

  // Validate an existing stored session on mount.
  React.useEffect(() => {
    mountedRef.current = true;

    if (session?.sessionToken) {
      setLoading(true);
      setError(null);

      get<SessionResponse>(
        `/api/customer/session/${session.sessionToken}`
      )
        .then((res: SessionResponse) => {
          if (!mountedRef.current) return;

          if (res.success && res.session) {
            const updated = toSessionData(
              res.session,
              session
            );

            setSession(updated);
            writeStoredSession(updated);

            pendingJoinRef.current =
              updated.sessionToken;

            joinSessionRoom(
              updated.sessionToken,
              socket.socket
            );
          } else {
            setSession(null);
            writeStoredSession(null);
            setError(
              res.message ??
                'Session no longer valid.'
            );
          }
        })
        .catch((err: unknown) => {
          if (!mountedRef.current) return;

          if (
            isApiError(err) &&
            err.status === 404
          ) {
            setSession(null);
            writeStoredSession(null);
          } else {
            setError(
              err instanceof Error
                ? err.message
                : 'Failed to validate session.'
            );
          }
        })
        .finally(() => {
          if (mountedRef.current) {
            setLoading(false);
          }
        });
    }

    return () => {
      mountedRef.current = false;
    };

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start a new session when a QR token exists
  // and there is no valid stored session.
  React.useEffect(() => {
    if (!session && qrToken) {
      void retry();
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, qrToken]);

  const retry = React.useCallback(
    async (): Promise<boolean> => {
      // Existing session: validate it first.
      if (session?.sessionToken) {
        setLoading(true);
        setError(null);

        try {
          const res =
            await get<SessionResponse>(
              `/api/customer/session/${session.sessionToken}`
            );

          if (res.success && res.session) {
            const updated = toSessionData(
              res.session,
              session
            );

            setSession(updated);
            writeStoredSession(updated);

            pendingJoinRef.current =
              updated.sessionToken;

            joinSessionRoom(
              updated.sessionToken,
              socket.socket
            );

            setError(null);
            return true;
          }

          setSession(null);
          writeStoredSession(null);
          setError(
            res.message ??
              'Session no longer valid.'
          );

          return false;
        } catch (err) {
          if (
            isApiError(err) &&
            err.status === 404
          ) {
            setSession(null);
            writeStoredSession(null);
          } else {
            setError(
              err instanceof Error
                ? err.message
                : 'Failed to validate session.'
            );
          }

          return false;
        } finally {
          setLoading(false);
        }
      }

      // New session requires the opaque QR token.
      if (!qrToken) {
        setError(
          'No QR code found. Please scan the table QR code again.'
        );
        return false;
      }

      setLoading(true);
      setError(null);

      try {
        const res =
          await post<SessionResponse>(
            '/api/customer/session',
            { qrToken }
          );

        if (res.success && res.session) {
          const data = res.session;

          const newSession: CustomerSessionData =
            toSessionData(data);

          setSession(newSession);
          writeStoredSession(newSession);

          pendingJoinRef.current =
            newSession.sessionToken;

          joinSessionRoom(
            newSession.sessionToken,
            socket.socket
          );

          setError(null);
          return true;
        }

        setError(
          res.message ??
            'Failed to start session.'
        );

        return false;
      } catch (err) {
        let msg: string;

        if (isApiError(err)) {
          if (err.status === 404) {
            msg =
              'Invalid or expired QR code. Please scan the table QR code again.';
          } else if (err.status === 409) {
            msg =
              'This table is already in use by another dining session.';
          } else if (
            err.status >= 400 &&
            err.status < 500
          ) {
            msg =
              err.message ??
              'Could not start the session. Please try again.';
          } else {
            msg =
              'Network error. Please check your connection and try again.';
          }
        } else {
          msg =
            'Network error. Please check your connection and try again.';
        }

        setError(msg);
        return false;
      } finally {
        setLoading(false);
      }
    },
    [session, qrToken, socket]
  );

  const startTableSession = React.useCallback(
    async (tableNumber: number): Promise<boolean> => {
      setLoading(true);
      setError(null);

      try {
        const res = await post<SessionResponse>(
          '/api/customer/session',
          { tableNumber }
        );

        if (res.success && res.session) {
          const newSession = toSessionData(res.session);

          setSession(newSession);
          writeStoredSession(newSession);

          pendingJoinRef.current =
            newSession.sessionToken;

          joinSessionRoom(
            newSession.sessionToken,
            socket.socket
          );

          setError(null);
          return true;
        }

        setError(
          res.message ??
            'Failed to start session.'
        );

        return false;
      } catch (err) {
        let msg: string;

        if (isApiError(err)) {
          if (err.status === 404) {
            msg = 'Table not found.';
          } else if (err.status === 409) {
            msg =
              'This table is already in use by another dining session.';
          } else if (
            err.status >= 400 &&
            err.status < 500
          ) {
            msg =
              err.message ??
              'Could not start the session. Please try again.';
          } else {
            msg =
              'Network error. Please check your connection and try again.';
          }
        } else {
          msg =
            'Network error. Please check your connection and try again.';
        }

        setError(msg);
        return false;
      } finally {
        setLoading(false);
      }
    },
    [socket]
  );

  const clearSession = React.useCallback(() => {
    pendingJoinRef.current = null;
    writeStoredSession(null);
    setSession(null);
    setError(null);
  }, []);

  const value: CustomerSessionState =
    React.useMemo(
      () => ({
        session,
        loading,
        error,
        active: session !== null,
        retry,
        startTableSession,
        clearSession,
      }),
      [
        session,
        loading,
        error,
        retry,
        startTableSession,
        clearSession,
      ]
    );

  return React.createElement(
    CustomerSessionContext,
    { value },
    children
  );
}

export function useCustomerSession(): CustomerSessionState {
  const ctx =
    React.useContext(CustomerSessionContext);

  if (!ctx) {
    throw new Error(
      'useCustomerSession must be used within CustomerSessionProvider'
    );
  }

  return ctx;
}
