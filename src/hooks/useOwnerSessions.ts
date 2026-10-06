import * as React from 'react';
import { get, isApiError } from '../lib/api';
import type { OwnerSession } from './useOwnerDashboard';

export function useOwnerSessions(query?: { status?: string }): {
  loading: boolean;
  error: string | null;
  sessions: OwnerSession[];
  refetch: () => void;
} {
  const [sessions, setSessions] = React.useState<OwnerSession[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [cycle, setCycle] = React.useState(0);
  const queryRef = React.useRef(query);
  queryRef.current = query;

  const fetchSessions = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (queryRef.current?.status) params.set('status', queryRef.current.status);
      const path = '/api/owner/sessions' + (params.toString() ? '?' + params.toString() : '');
      const res = await get<{ sessions: OwnerSession[] }>(path);
      setSessions(res.sessions);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to load sessions.');
    } finally {
      setLoading(false);
    }
  }, [cycle]);

  React.useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  const refetch = React.useCallback(() => {
    setCycle((c) => c + 1);
  }, []);

  return { loading, error, sessions, refetch };
}
