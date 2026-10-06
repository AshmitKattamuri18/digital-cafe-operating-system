import * as React from 'react';
import { get } from '../lib/api';
import { useCustomerSession } from './useCustomerSession';
import { useSocket } from './useSocket';
import { SOCKET_EVENTS } from './socketEvents';
import { normaliseOrderStatus } from '../lib/orders';
import type { Order } from '../types';

interface CustomerBilling {
  status: string;
  paymentStatus: string | null;
  billId: string;
  billNumber: string;
  paidAt: string | null;
}

interface UseCustomerOrdersResult {
  orders: Order[];
  billing: CustomerBilling | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

/**
 * Fetch the customer's orders from the backend and listen for realtime
 * status changes via Socket.IO. Orders are scoped to the active customer
 * session by the backend; the socket listener only updates status and
 * updatedAt from the event payload — never trusts client-provided prices
 * or financial values.
 */
export function useCustomerOrders(): UseCustomerOrdersResult {
  const { session } = useCustomerSession();
  const sessionToken = session?.sessionToken;
  const { socket, on, off } = useSocket();
  const [orders, setOrders] = React.useState<Order[]>([]);
  const [billing, setBilling] = React.useState<CustomerBilling | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Fetch orders when the session token changes (new session, refresh, etc.)
  React.useEffect(() => {
    if (!sessionToken) {
      setOrders([]);
      setBilling(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    get<{
      success: boolean;
      message: string;
      orders: Order[];
      billing: CustomerBilling | null;
      count: number;
    }>(`/api/customer/orders?sessionToken=${encodeURIComponent(sessionToken)}`)
      .then((res) => {
        if (cancelled) return;
        if (res.success && Array.isArray(res.orders)) {
          setOrders(res.orders);
          setBilling(res.billing ?? null);
        } if (res.success && Array.isArray(res.orders)) {
          setOrders(res.orders);
        } else if (res.message === 'Dining session not found.') {
          setOrders([]);
          setError(null);
        } else {
          setError(res.message ?? 'Could not load orders.');
          setOrders([]);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        // The `get` wrapper already surfaces API error messages on the
        // response shape; network-level failures get a generic message.
        const message =
          typeof err === 'object' && err !== null && 'message' in err
            ? (err as { message: string }).message
            : 'Network error while loading orders.';
        setError(message);
        setOrders([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  // Realtime status updates from the kitchen via Socket.IO.
  // The session-room join (done by useCustomerSession) ensures this
  // listener only receives events for this customer's session.
  React.useEffect(() => {
    if (!socket) return;

    const handleStatusChanged = (payload: unknown) => {
      const data = payload as {
        orderId: string;
        status: string;
        updatedAt: string;
      } | null;

      if (!data || !data.orderId) return;

      setOrders((prev) =>
        prev.map((order) => {
          if (order.id !== data.orderId) return order;

          // Append the new transition to statusHistory if not a duplicate.
          // The backend event provides the server-generated status and
          // updatedAt (the transition timestamp). We keep the backend
          // status enum value in history so the timeline can map it to
          // frontend stages — matching the shape the backend already returns.
          const history = order.statusHistory || [];
          const duplicate = history.some(
            (h) => h.status === data.status && h.timestamp === data.updatedAt
          );

          if (duplicate) {
            return {
              ...order,
              status: normaliseOrderStatus(data.status) as Order["status"],
              updatedAt: data.updatedAt,
            };
          }

          return {
            ...order,
            status: normaliseOrderStatus(data.status) as Order["status"],
            updatedAt: data.updatedAt,
            statusHistory: [
              ...history,
              { status: data.status, timestamp: data.updatedAt },
            ],
          };
        })
      );
    };

    on(SOCKET_EVENTS.ORDER_STATUS_CHANGED, handleStatusChanged);

    return () => {
      off(SOCKET_EVENTS.ORDER_STATUS_CHANGED, handleStatusChanged);
    };
  }, [socket, on, off]);

  const refetch = React.useCallback(async () => {
    if (!sessionToken) {
      setOrders([]);
      setBilling(null);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await get<{
        success: boolean;
        message: string;
        orders: Order[];
        count: number;
      }>(`/api/customer/orders?sessionToken=${encodeURIComponent(sessionToken)}`);

      if (res.success && Array.isArray(res.orders)) {
        setOrders(res.orders);
      } else if (res.message === 'Dining session not found.') {
        setOrders([]);
        setError(null);
      } else {
        setError(res.message ?? 'Could not load orders.');
        setOrders([]);
      }
    } catch (err) {
      const message =
        typeof err === 'object' && err !== null && 'message' in err
          ? (err as { message: string }).message
          : 'Network error while loading orders.';
      setError(message);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [sessionToken]);

  return { orders, billing, loading, error, refetch };
}
