import * as React from 'react';
import { get, isApiError } from '../lib/api';

// ── Backend types ─────────────────────────────────────────────────────────

/** GET /api/owner/tables response item — mirror of owner.service.js listTables(). */
export interface OwnerTableItem {
  id: string;
  tableNumber: number;
  status: string;
  activeSession: {
    id: string;
    startedAt: string;
    orderCount: number;
    billStatus: string | null;
    billTotal: number | null;
  } | null;
}

export function useOwnerTables(): {
  loading: boolean;
  error: string | null;
  tables: OwnerTableItem[];
  refetch: () => void;
} {
  const [tables, setTables] = React.useState<OwnerTableItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [cycle, setCycle] = React.useState(0);

  const fetchTables = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await get<{ tables: OwnerTableItem[] }>('/api/owner/tables');
      setTables(res.tables);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to load tables.');
    } finally {
      setLoading(false);
    }
  }, [cycle]);

  React.useEffect(() => {
    fetchTables();
  }, [fetchTables]);

  const refetch = React.useCallback(() => {
    setCycle((c) => c + 1);
  }, []);

  return { loading, error, tables, refetch };
}
