import * as React from 'react';
import { get, patch } from '../lib/api';
import { useSocket } from '../hooks/useSocket';
import { SOCKET_EVENTS } from '../hooks/socketEvents';
import type { StaffRequest } from '../types/kitchen';

/* ---------------------------------------------------------------------------
 * Backend → frontend request status mapping.
 * Backend: PENDING | ACKNOWLEDGED | RESOLVED | CANCELLED
 * Frontend WaiterRequestStatus: open | acknowledged | resolved
 * --------------------------------------------------------------------------- */

const BACKEND_TO_FRONTEND: Record<string, StaffRequest['status']> = {
  PENDING: 'open',
  ACKNOWLEDGED: 'acknowledged',
  RESOLVED: 'resolved',
  CANCELLED: 'open',
};

interface BackendWaiterRequest {
  id: string;
  type: string;
  status: string;
  message: string | null;
  tableId: string;
  tableNumber: number | null;
  diningSessionId: string | null;
  diningSession: { id: string; sessionToken: string; status: string } | null;
  createdAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
}

function adaptRequest(bt: BackendWaiterRequest): StaffRequest {
  return {
    id: bt.id,
    type: bt.type as StaffRequest['type'],
    status: BACKEND_TO_FRONTEND[bt.status] ?? 'open',
    note: bt.message ?? undefined,
    tableId: bt.tableId,
    sessionId: bt.diningSessionId ?? '',
    createdAt: bt.createdAt,
    acknowledgedAt: bt.acknowledgedAt ?? undefined,
    resolvedAt: bt.resolvedAt ?? undefined,
    priority: bt.type === 'urgent' ? ('high' as const) : ('normal' as const),
  };
}

/* ---------------------------------------------------------------------------
 * Hook.
 * --------------------------------------------------------------------------- */

export interface UseKitchenRequestsReturn {
  requests: StaffRequest[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  updateRequest: (requestId: string, action: 'acknowledge' | 'resolve') => Promise<void>;
}

export function useKitchenRequests(): UseKitchenRequestsReturn {
  const { socket, on, off, connected } = useSocket();
  const [requests, setRequests] = React.useState<StaffRequest[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const fetch = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await get<{ requests: BackendWaiterRequest[]; count: number }>('/api/kitchen/requests');
      setRequests((data.requests ?? []).map(adaptRequest));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load waiter requests.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Realtime: waiter:request-updated.
  React.useEffect(() => {
    if (!socket || !connected) return;

    const handleUpdated = (payload: unknown) => {
      const data = payload as {
        requestId?: string;
        status?: string;
        acknowledgedAt?: string;
        resolvedAt?: string;
      } | null;
      if (!data || !data.requestId) return;

      setRequests((prev) =>
        prev.map((r) =>
          r.id === data.requestId
            ? {
                ...r,
                status: BACKEND_TO_FRONTEND[data.status ?? ''] ?? r.status,
                acknowledgedAt: data.acknowledgedAt ?? r.acknowledgedAt,
                resolvedAt: data.resolvedAt ?? r.resolvedAt,
              }
            : r,
        ),
      );
    };

    on(SOCKET_EVENTS.WAITER_REQUEST_UPDATED, handleUpdated);
    return () => {
      off(SOCKET_EVENTS.WAITER_REQUEST_UPDATED, handleUpdated);
    };
  }, [socket, connected, on, off]);

  // Realtime: waiter:request-created — refetch when a new request arrives.
  React.useEffect(() => {
    if (!socket || !connected) return;

    const handleCreated = () => {
      fetch();
    };

    on(SOCKET_EVENTS.WAITER_REQUEST_CREATED, handleCreated);
    return () => {
      off(SOCKET_EVENTS.WAITER_REQUEST_CREATED, handleCreated);
    };
  }, [socket, connected, on, off, fetch]);

  const updateRequest = React.useCallback(
    async (requestId: string, action: 'acknowledge' | 'resolve') => {
      const payload = await patch<{ request: BackendWaiterRequest }>(
        `/api/kitchen/requests/${requestId}`,
        { action },
      );
      setRequests((prev) =>
        prev.map((r) => (r.id === requestId ? adaptRequest(payload.request) : r)),
      );
    },
    [],
  );

  const refetch = React.useCallback(() => fetch(), [fetch]);

  return { requests, loading, error, refetch, updateRequest };
}
