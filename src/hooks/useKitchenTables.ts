import * as React from 'react';
import { get, patch } from '../lib/api';
import { useSocket } from '../hooks/useSocket';
import { SOCKET_EVENTS } from '../hooks/socketEvents';
import { useToast } from '../components/ui/Toast';

// ── Backend table status enum (from backend src/validators/table.validator.js) ──

export const BACKEND_TABLE_STATUSES = [
  'AVAILABLE', 'OCCUPIED', 'ORDERING', 'PREPARING', 'READY', 'PAYMENT_PENDING', 'PAID',
] as const;
export type BackendTableStatus = typeof BACKEND_TABLE_STATUSES[number];

// ── Backend table response shape (from backend table.staff.service.js mapTableWithSession) ──

export interface BackendTable {
  id: string;
  tableNumber: number;
  status: BackendTableStatus;
  qrToken: string;
  activeSession: {
    id: string;
    startedAt: string;
    orderCount: number;
    currentTotal: number;
  } | null;
}

// ── Static floor plan (seats, area by table number) ──
// Derived from src/data/tables.ts — physical layout, not mock status.
// Backend does not return seats/area; this is the reference for the UI.

export const FLOOR_PLAN: Record<number, { seats: number; area: 'indoor' | 'patio' | 'counter' }> = {
  1: { seats: 2, area: 'indoor' },
  2: { seats: 2, area: 'indoor' },
  3: { seats: 4, area: 'indoor' },
  4: { seats: 4, area: 'patio' },
  5: { seats: 4, area: 'patio' },
  6: { seats: 6, area: 'indoor' },
  7: { seats: 2, area: 'counter' },
  8: { seats: 2, area: 'counter' },
  9: { seats: 4, area: 'indoor' },
  10: { seats: 4, area: 'indoor' },
  11: { seats: 2, area: 'patio' },
  12: { seats: 4, area: 'patio' },
  13: { seats: 6, area: 'indoor' },
  14: { seats: 2, area: 'counter' },
  15: { seats: 4, area: 'indoor' },
  16: { seats: 4, area: 'patio' },
  17: { seats: 2, area: 'counter' },
  18: { seats: 6, area: 'indoor' },
  19: { seats: 2, area: 'patio' },
  20: { seats: 4, area: 'indoor' },
};

// ── Status mapping: backend → frontend FloorTableStatus ──

export function backendToFrontendStatus(status: BackendTableStatus): string {
  switch (status) {
    case 'AVAILABLE':
      return 'available';
    case 'OCCUPIED':
      return 'occupied';
    case 'ORDERING':
      return 'ordering';
    case 'PREPARING':
      return 'preparing';
    case 'READY':
      return 'ready';
    case 'PAYMENT_PENDING':
      return 'payment_pending';
    case 'PAID':
      return 'completed';
    default:
      return 'available';
  }
}

// ── Hook ─────────────────────────────────────────────────────────

export function useKitchenTables(): {
  tables: BackendTable[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  updateTableStatus: (tableId: string, status: BackendTableStatus) => Promise<void>;
} {
  const { socket, on, off } = useSocket();
  const { notify } = useToast();
  const [tables, setTables] = React.useState<BackendTable[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [mutatingId, setMutatingId] = React.useState<string | null>(null);

  const fetchTables = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await get<{ tables: BackendTable[] }>('/api/tables');
      if (Array.isArray(data.tables)) {
        setTables(data.tables);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to load tables.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchTables();
  }, [fetchTables]);

  // Realtime: table:status-changed from backend (kitchen room).
  React.useEffect(() => {
    if (!socket) return;

    const handler = (payload: unknown) => {
      const p = payload as {
        tableId?: string;
        tableNumber?: number;
        status?: string;
        diningSessionId?: string | null;
      };
      if (!p.tableId && !p.tableNumber) return;
      if (!p.status) return;

      // Only process known backend statuses.
      if (!BACKEND_TABLE_STATUSES.includes(p.status as BackendTableStatus)) return;

      const tableId = p.tableId ?? '';
      setTables((prev) =>
        prev.map((t) => {
          if (t.id === tableId || t.tableNumber === p.tableNumber) {
            return { ...t, status: p.status as BackendTableStatus };
          }
          return t;
        }),
      );
    };

    on(SOCKET_EVENTS.TABLE_STATUS_CHANGED, handler);
    return () => {
      off(SOCKET_EVENTS.TABLE_STATUS_CHANGED, handler);
    };
  }, [socket, on, off]);

  const updateTableStatus = React.useCallback(
    async (tableId: string, status: BackendTableStatus): Promise<void> => {
      if (mutatingId === tableId) return;
      setMutatingId(tableId);
      try {
        const data = await patch<{ table: BackendTable }>(`/api/tables/${tableId}/status`, { status });
        setTables((prev) => prev.map((t) => (t.id === tableId ? data.table : t)));
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Failed to update table status.';
        notify('error', 'Table update failed.', msg);
        throw e;
      } finally {
        setMutatingId(null);
      }
    },
    [notify],
  );

  const refetch = React.useCallback(() => {
    fetchTables();
  }, [fetchTables]);

  return { tables, loading, error, refetch, updateTableStatus };
}
