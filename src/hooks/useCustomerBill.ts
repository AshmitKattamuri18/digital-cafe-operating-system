import * as React from 'react';
import { get } from '../lib/api';
import { useCustomerSession } from './useCustomerSession';
import { useSocket } from './useSocket';

// --- types -------------------------------------------------------------------

/** One line item inside a running-bill order, as returned by the backend. */
export interface RunningBillItem {
  id: string;
  orderItemId: string;
  menuItemId: string | null;
  name: string;
  isVeg: boolean | null;
  quantity: number;
  unitPrice: number;
  itemTotal: number;
  notes: string | undefined;
}

/** One order inside the running bill. */
export interface RunningBillOrder {
  id: string;
  orderNumber: string;
  status: string;
  itemCount: number;
  subtotal: number;
  gst: number;
  total: number;
  items: RunningBillItem[];
}

/** Authoritative running-bill response from GET /api/billing/session/:sessionToken. */
export interface RunningBill {
  sessionToken: string;
  sessionStatus: string;
  table: { id: string; tableNumber: number; status: string } | null;
  orders: RunningBillOrder[];
  orderCount: number;
  subtotal: number;
  gst: number;
  total: number;
  bill: {
    id: string;
    billNumber: string;
    status: string;
    generatedAt: string;
    paidAt: string | null;
  } | null;
  finalized: boolean;
  canFinalize: boolean;
}

/** Shape returned by useCustomerBill. */
export interface UseCustomerBillResult {
  bill: RunningBill | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

// --- hook -------------------------------------------------------------------

/**
 * Fetch the authoritative running bill for the active customer session.
 *
 * Backend is the sole authority for all monetary values — the frontend never
 * computes subtotal/GST/total from cart or menu data.
 *
 * Realtime: listens on bill:finalized (emitted to the session room by the
 * backend when a bill is finalized) and refreshes the bill automatically.
 */
export function useCustomerBill(): UseCustomerBillResult {
  const { session } = useCustomerSession();
  const sessionToken = session?.sessionToken;
  const { socket, on, off } = useSocket();

  const [bill, setBill] = React.useState<RunningBill | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const fetchBill = React.useCallback(async () => {
    if (!sessionToken) {
      setBill(null);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await get<{ success: boolean; message: string; bill: RunningBill }>(
        `/api/billing/session/${encodeURIComponent(sessionToken)}`,
      );
      if (res.success && res.bill) {
        setBill(res.bill);
      } else {
        setError(res.message ?? 'Could not load running bill.');
        setBill(null);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Network error while loading running bill.';
      setError(message);
      setBill(null);
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  // Initial fetch + refresh when sessionToken changes.
  React.useEffect(() => {
    if (!sessionToken) {
      setBill(null);
      setError(null);
      return;
    }
    fetchBill();
    return () => {};
  }, [sessionToken, fetchBill]);

  // Realtime: refresh when the bill is finalized (emitted to session room).
  React.useEffect(() => {
    if (!socket || !sessionToken) return;

    const handleBillFinalized = (payload: unknown) => {
      const data = payload as { sessionToken?: string; diningSessionId?: string } | null;
      if (!data) return;
      if (data.sessionToken === sessionToken || data.diningSessionId) {
        fetchBill();
      }
    };

    on('bill:finalized', handleBillFinalized);
    return () => {
      off('bill:finalized', handleBillFinalized);
    };
  }, [socket, sessionToken, on, off, fetchBill]);

  const refetch = React.useCallback(async () => {
    await fetchBill();
  }, [fetchBill]);

  return { bill, loading, error, refetch };
}
