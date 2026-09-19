import * as React from 'react';

/** Shape of the user object returned by POST /api/auth/login and GET /api/auth/me.
 *  Matches the backend's toSafeUser() output: { id, name, email, role, restaurantId }.
 *  Role values are uppercase strings as emitted by the backend JWT (OWNER, KITCHEN, WAITER). */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  restaurantId: string;
}

const RAW_KEY = 'cafe-os:raw-auth/v1';

function canUseSessionStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.sessionStorage !== 'undefined';
}

function readRaw(): { token: string; user: AuthUser } | null {
  if (!canUseSessionStorage()) return null;
  try {
    const raw = window.sessionStorage.getItem(RAW_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeRaw(value: { token: string; user: AuthUser } | null): void {
  if (!canUseSessionStorage()) return;
  try {
    if (value) {
      window.sessionStorage.setItem(RAW_KEY, JSON.stringify(value));
    } else {
      window.sessionStorage.removeItem(RAW_KEY);
    }
  } catch {
    // ignore
  }
}

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  error: string | null;
  authenticated: boolean;
  role: string | null;
  login: (email: string, password: string, expectedRole?: string) => Promise<boolean>;
  logout: () => void;
  getAuthToken: () => string | null;
  getAuthHeader: () => Record<string, string>;
  clearError: () => void;
}

const AuthContext = React.createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [raw, setRaw] = React.useState<{ token: string; user: AuthUser } | null>(readRaw);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Keep storage in sync with state (multi-tab safety).
  React.useEffect(() => {
    try {
      window.sessionStorage.setItem(RAW_KEY, raw ? JSON.stringify(raw) : '');
    } catch {
      // ignore
    }
  }, [raw]);

  const login = React.useCallback(
    async (email: string, password: string, expectedRole?: string): Promise<boolean> => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password, role: expectedRole }),
        });
        const body = await res.json();
        if (!res.ok) {
          const message =
            body?.message ??
            (res.status === 401 ? 'Invalid email or password.' : 'Login failed.');
          setError(message);
          setLoading(false);
          return false;
        }
        const token = body?.token;
        const user: AuthUser = body?.user;
        if (!token || !user) {
          setError('Unexpected login response.');
          setLoading(false);
          return false;
        }
        const value = { token, user };
        writeRaw(value);
        setRaw(value);
        setLoading(false);
        return true;
      } catch (e) {
        setError(
          e && typeof e === 'object' && 'message' in e ? String(e.message) : 'Network error.',
        );
        setLoading(false);
        return false;
      }
    },
    [],
  );

  const logout = React.useCallback(() => {
    writeRaw(null);
    setRaw(null);
    setError(null);
  }, []);

  const value: AuthState = {
    user: raw?.user ?? null,
    token: raw?.token ?? null,
    loading: loading,
    error,
    authenticated: raw !== null,
    role: raw?.user?.role ?? null,
    login,
    logout,
    getAuthToken: () => raw?.token ?? null,
    getAuthHeader: (): Record<string, string> => {
        return raw?.token ? { Authorization: `Bearer ${raw.token}` } : {};
      },
    clearError: () => setError(null),
  };

  return React.createElement(AuthContext, { value }, children);
}

export function useAuth(): AuthState {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
