import * as React from 'react';
import { get } from '../lib/api';
import type { OwnerBill } from './useOwnerDashboard';

export function useOwnerBills(query?: { status?: string; sessionId?: string }): {
  loading: boolean;
  error: string | null;
  bills: OwnerBill[];
  refetch: () => void;
} {
  const [bills, setBills] = React.useState<OwnerBill[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [cycle, setCycle] = React.useState(0);
  const queryRef = React.useRef(query);
  queryRef.current = query;

  const fetchBills = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (queryRef.current?.status) params.set('status', queryRef.current.status);
      if (queryRef.current?.sessionId) params.set('sessionId', queryRef.current.sessionId);
      const path = '/api/owner/bills' + (params.toString() ? '?' + params.toString() : '');
      const res = await get<{ bills: OwnerBill[] }>(path);
      setBills(res.bills);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load bills.');
    } finally {
      setLoading(false);
    }
  }, [cycle]);

  React.useEffect(() => {
    fetchBills();
  }, [fetchBills]);

  const refetch = React.useCallback(() => {
    setCycle((c) => c + 1);
  }, []);

  return { loading, error, bills, refetch };
}
