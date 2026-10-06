import * as React from 'react';
import { get, post, isApiError } from '../lib/api';
import { useSocket } from '../hooks/useSocket';
import { SOCKET_EVENTS } from '../hooks/socketEvents';

// ── Backend types ───────────────────────────────────────────────────────

export interface OwnerQrTable {
  /** UUID primary key from the database. */
  id: string;
  /** Human-readable table number, e.g. 1, 2, 3. */
  tableNumber: number;
  /** Current table status string from the backend. */
  status: string;
  /** UUID v4 token printed in the physical QR sticker. */
  qrToken: string;
  /** Full URL a phone scanner opens, e.g. https://cafe.com/customer/menu?table=3 */
  customerUrl: string;
}

// ── Hook ────────────────────────────────────────────────────────────────

/**
 * Loads QR records from GET /api/qr/ and provides regenerate + realtime refresh.
 * Does NOT manage an active/inactive toggle — the backend has no such concept.
 */
export function useOwnerQr(): {
  tables: OwnerQrTable[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  regenerate: (tableId: string) => Promise<void>;
} {
  const { socket, on, off } = useSocket();
  const [tables, setTables] = React.useState<OwnerQrTable[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [cycle, setCycle] = React.useState(0);

  const fetchQrs = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await get<{ tables: OwnerQrTable[] }>('/api/qr/');
      setTables(res.tables);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to load QR codes.');
    } finally {
      setLoading(false);
    }
  }, [cycle]);

  React.useEffect(() => {
    fetchQrs();
  }, [fetchQrs]);

  // Realtime: QR_REGENERATED — refresh when any table's QR is rotated
  React.useEffect(() => {
    if (!socket) return;

    const handleQrRegenerated = (payload: unknown) => {
      const data = payload as { tableId?: string; tableNumber?: number } | null;
      if (!data) return;
      // Refetch all QR records to pick up the new token/URL
      setCycle((c) => c + 1);
    };

    on(SOCKET_EVENTS.QR_REGENERATED, handleQrRegenerated);
    return () => {
      off(SOCKET_EVENTS.QR_REGENERATED, handleQrRegenerated);
    };
  }, [socket, on, off]);

  const refetch = React.useCallback(() => {
    setCycle((c) => c + 1);
  }, []);

  const regenerate = React.useCallback(async (tableId: string) => {
    try {
      await post('/api/qr/' + tableId + '/regenerate', null);
      setCycle((c) => c + 1);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to regenerate QR code.');
      throw e;
    }
  }, []);

  return { tables, loading, error, refetch, regenerate };
}
