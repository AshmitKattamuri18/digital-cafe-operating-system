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
  clearSession: () => void;
}

const CustomerSessionContext = React.createContext<CustomerSessionState | null>(null);

function readStoredSession(): CustomerSessionData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && typeof parsed.sessionToken === 'string') {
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
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(data));
    } else {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function CustomerSessionProvider({ children }: { children: React.ReactNode }) {
  const { tableNumber: urlTableNumber } = useTableContext();
  const socket = useSocket();
  const [session, setSession] = React.useState<CustomerSessionData | null>(readStoredSession);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const pendingJoinRef = React.useRef<string | null>(null);
  const mountedRef = React.useRef(true);
  const joinedSessionRef = React.useRef<string | null>(null);

  // --- room join/leave helpers ------------------------------------------

  function joinSessionRoom(sessionToken: string, sock: Socket): void {
    if (!sock || !sock.connected) {
      // Will be retried when socket connects (see pendingJoinRef effect)
      return;
    }
    sock.emit(
      'room:join',
      `session:${sessionToken}`,
      sessionToken,
      (response: { ok: boolean; room: string; message: string } | undefined) => {
        if (!response?.ok) {
          console.warn(`[customer-session] Failed to join room session:${sessionToken}:`, response?.message ?? 'no ack');
        }
      },
    );
  }

  function leaveSessionRoom(currentToken: string | null): void {
    if (!currentToken) return;
    const sock = socket.socket;
    if (!sock || !sock.connected) return;
    sock.emit('room:leave', { room: `session:${currentToken}` });
  }

  // Retry room join when socket connects (after session was created before socket was ready)
  React.useEffect(() => {
    if (pendingJoinRef.current && socket.socket?.connected && session?.sessionToken) {
      const token = pendingJoinRef.current;
      pendingJoinRef.current = null;
      leaveSessionRoom(joinedSessionRef.current);
      joinedSessionRef.current = token;
      joinSessionRoom(token, socket.socket!);
    }
  }, [socket.socket?.connected, session?.sessionToken]);

  // Validate existing session on mount
  React.useEffect(() => {
    mountedRef.current = true;
    if (session?.sessionToken) {
      setLoading(true);
      setError(null);
      get<SessionResponse>(`/api/customer/session/${session.sessionToken}`)
        .then((res: SessionResponse) => {
          if (mountedRef.current) {
            if (res.success && res.session) {
              const updated = toSessionData(res.session, session!);
              setSession(updated);
              writeStoredSession(updated);
              leaveSessionRoom(joinedSessionRef.current);
              joinedSessionRef.current = updated.sessionToken;
              joinSessionRoom(updated.sessionToken, socket.socket!);
            } else {
              leaveSessionRoom(joinedSessionRef.current);
              joinedSessionRef.current = null;
              setSession(null);
              writeStoredSession(null);
              setError(res.message ?? 'Session no longer valid.');
            }
          }
        })
        .catch((err: unknown) => {
          if (mountedRef.current) {
            if (isApiError(err) && err.status === 404) {
              leaveSessionRoom(joinedSessionRef.current);
              joinedSessionRef.current = null;
              setSession(null);
              writeStoredSession(null);
            } else {
              setError(err instanceof Error ? err.message : 'Failed to validate session.');
            }
          }
        })
        .finally(() => {
          if (mountedRef.current) setLoading(false);
        });
    }
    return () => {
      mountedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Start a new session when we have a table number from the URL and no session
  React.useEffect(() => {
    if (!session && urlTableNumber) {
      const tableNum = Number(urlTableNumber);
      if (Number.isFinite(tableNum) && tableNum > 0) {
        void retry();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, urlTableNumber]);

  const retry = React.useCallback(async (): Promise<boolean> => {
    if (session?.sessionToken) {
      setLoading(true);
      setError(null);
      try {
        const res = await get<SessionResponse>(`/api/customer/session/${session.sessionToken}`);
        if (res.success && res.session) {
          const updated = toSessionData(res.session, session!);
          setSession(updated);
          writeStoredSession(updated);
          pendingJoinRef.current = updated.sessionToken;
          joinSessionRoom(updated.sessionToken, socket.socket!);
          setError(null);
          return true;
        } else {
          setSession(null);
          writeStoredSession(null);
          setError(res.message ?? 'Session no longer valid.');
          return false;
        }
      } catch (err) {
        if (isApiError(err) && err.status === 404) {
          setSession(null);
          writeStoredSession(null);
        } else {
          setError(err instanceof Error ? err.message : 'Failed to validate session.');
        }
        return false;
      } finally {
        setLoading(false);
      }
    }

    const tableNum = urlTableNumber ? Number(urlTableNumber) : null;
    if (!tableNum || !Number.isFinite(tableNum) || tableNum <= 0) {
      setError('No table number available. Please start from the home page.');
      return false;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await post<SessionResponse>('/api/customer/session', { tableNumber: tableNum });
      if (res.success && res.session) {
        const data = res.session;
        const newSession: CustomerSessionData = {
          sessionToken: data.sessionToken,
          tableNumber: data.table?.tableNumber ?? tableNum,
          tableId: data.table?.id ?? `t-${String(tableNum).padStart(2, '0')}`,
          tableStatus: data.table?.status ?? 'OCCUPIED',
          status: data.status,
          startedAt: data.startedAt,
          completedAt: data.completedAt,
        };
        leaveSessionRoom(joinedSessionRef.current);
        joinedSessionRef.current = newSession.sessionToken;
        setSession(newSession);
        writeStoredSession(newSession);
        pendingJoinRef.current = newSession.sessionToken;
        joinSessionRoom(newSession.sessionToken, socket.socket!);
        setError(null);
        return true;
      } else {
        setError(res.message ?? 'Failed to start session.');
        return false;
      }
    } catch (err) {
      let msg: string;
      if (isApiError(err)) {
        if (err.status === 404) msg = 'Table not found. Please check the table number and try again.';
        else if (err.status === 409) msg = 'This table is already in use by another dining session.';
        else if (err.status >= 400 && err.status < 500) msg = err.message ?? 'Could not start the session. Please try again.';
        else msg = 'Network error. Please check your connection and try again.';
      } else {
        msg = 'Network error. Please check your connection and try again.';
      }
      setError(msg);
      return false;
    } finally {
      setLoading(false);
    }
  }, [session, urlTableNumber, socket]);

  const clearSession = React.useCallback(() => {
    pendingJoinRef.current = null;
    leaveSessionRoom(joinedSessionRef.current);
    joinedSessionRef.current = null;
    writeStoredSession(null);
    setSession(null);
    setError(null);
  }, [socket]);

  const value: CustomerSessionState = React.useMemo(
    () => ({
      session,
      loading,
      error,
      active: session !== null,
      retry,
      clearSession,
    }),
    [session, loading, error, retry, clearSession],
  );

  // Leave the session room on unmount.
  React.useEffect(() => {
    return () => {
      leaveSessionRoom(joinedSessionRef.current);
    };
  }, []);

  return React.createElement(CustomerSessionContext, { value }, children);
}

export function useCustomerSession(): CustomerSessionState {
  const ctx = React.useContext(CustomerSessionContext);
  if (!ctx) throw new Error('useCustomerSession must be used within CustomerSessionProvider');
  return ctx;
}

// --- types ----------------------------------------------------------------

interface SessionResponseData {
  sessionToken: string;
  status: string;
  table: { id: string; tableNumber: number; status: string } | null;
  startedAt: string;
  completedAt: string | null;
}

interface SessionResponse {
  success: boolean;
  message: string;
  session: SessionResponseData;
}

function toSessionData(data: SessionResponseData, fallback: CustomerSessionData): CustomerSessionData {
  return {
    sessionToken: data.sessionToken,
    tableNumber: data.table?.tableNumber ?? fallback.tableNumber,
    tableId: data.table?.id ?? fallback.tableId,
    tableStatus: data.table?.status ?? fallback.tableStatus,
    status: data.status,
    startedAt: data.startedAt,
    completedAt: data.completedAt,
  };
}
