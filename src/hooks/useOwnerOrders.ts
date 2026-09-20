import * as React from 'react';
import { get, isApiError } from '../lib/api';
import type { OwnerOrder } from './useOwnerDashboard';

export function useOwnerOrders(query?: {
  status?: string;
  tableNumber?: number;
  sessionId?: string;
}): {
  loading: boolean;
  error: string | null;
  orders: OwnerOrder[];
  refetch: () => void;
} {
  const [orders, setOrders] = React.useState<OwnerOrder[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [cycle, setCycle] = React.useState(0);
  const queryRef = React.useRef(query);
  queryRef.current = query;

  const fetchOrders = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (queryRef.current?.status) params.set('status', queryRef.current.status);
      if (queryRef.current?.tableNumber) params.set('tableNumber', String(queryRef.current.tableNumber));
      if (queryRef.current?.sessionId) params.set('sessionId', queryRef.current.sessionId);
      const path = '/api/owner/orders' + (params.toString() ? '?' + params.toString() : '');
      const res = await get<{ orders: OwnerOrder[] }>(path);
      setOrders(res.orders);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to load orders.');
    } finally {
      setLoading(false);
    }
  }, [cycle]);

  React.useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const refetch = React.useCallback(() => {
    setCycle((c) => c + 1);
  }, []);

  return { loading, error, orders, refetch };
}
