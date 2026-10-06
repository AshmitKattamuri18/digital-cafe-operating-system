import * as React from 'react';
import { get, patch } from '../lib/api';
import { useSocket } from '../hooks/useSocket';
import { SOCKET_EVENTS } from '../hooks/socketEvents';
import type { KitchenTicket } from '../types/kitchen';
import type { OrderStatus } from '../types';

/* ---------------------------------------------------------------------------
 * Backend → frontend status mapping.
 * Backend Prisma enum: ORDER_PLACED | KITCHEN_RECEIVED | PREPARING | READY | SERVED | PAID
 * Frontend OrderStatus: placed | confirmed | preparing | ready | served | billed | closed | cancelled
 * --------------------------------------------------------------------------- */

const BACKEND_TO_FRONTEND: Record<string, OrderStatus> = {
  ORDER_PLACED: 'placed',
  KITCHEN_RECEIVED: 'confirmed',
  PREPARING: 'preparing',
  READY: 'ready',
  SERVED: 'served',
  PAID: 'billed',
};

const FRONTEND_TO_BACKEND: Record<OrderStatus, string> = {
  placed: 'ORDER_PLACED',
  confirmed: 'KITCHEN_RECEIVED',
  preparing: 'PREPARING',
  ready: 'READY',
  served: 'SERVED',
  billed: 'PAID',
  closed: 'SERVED',
  cancelled: 'SERVED',
};

/* ---------------------------------------------------------------------------
 * Backend ticket shape as returned by kitchen.service.js → toKitchenTicket().
 * --------------------------------------------------------------------------- */

interface BackendOrderItem {
  id: string;
  menuItemId: string | null;
  name: string;
  isVeg: boolean | null;
  quantity: number;
  unitPrice: number | null;
  itemTotal: number | null;
  specialRequest: string | null;
  preparationTime: number | null;
}

interface BackendDiningSession {
  id: string;
  sessionToken: string;
  status: string;
  startedAt: string;
}

interface BackendKitchenTicket {
  id: string;
  orderNumber: string;
  status: string;
  queue: string;
  allowedNext: string[];
  tableId: string;
  tableNumber: number | null;
  diningSessionId: string | null;
  diningSession: BackendDiningSession | null;
  items: BackendOrderItem[];
  subtotal: number | null;
  gst: number | null;
  total: number | null;
  specialRequests: string | null;
  createdAt: string;
  updatedAt: string;
  prepStartedAt: string | null;
  elapsedPrepMins: number | null;
  estPrepMins: number | null;
  delayState: string | null;
}

/* ---------------------------------------------------------------------------
 * Adapt a single backend ticket to the frontend KitchenTicket shape.
 * --------------------------------------------------------------------------- */

function adaptTicket(bt: BackendKitchenTicket): KitchenTicket {
  const status = BACKEND_TO_FRONTEND[bt.status] ?? 'placed';

  const tableDisplay = bt.tableNumber != null
    ? String(bt.tableNumber).padStart(2, '0')
    : '';

  return {
    order: {
      id: bt.id,
      orderNumber: bt.orderNumber,
      status,
      sessionId: bt.diningSessionId ?? '',
      tableId: bt.tableId,
      tableDisplay,
      items: bt.items.map((i) => ({
        id: i.id,
        menuItemId: i.menuItemId ?? '',
        name: i.name,
        unitPrice: i.unitPrice ?? 0,
        quantity: i.quantity,
        notes: i.specialRequest ?? undefined,
        status,
      })),
      placedAt: bt.createdAt,
      updatedAt: bt.updatedAt,
      subtotal: bt.subtotal ?? 0,
      gst: bt.gst ?? 0,
      tax: bt.gst ?? 0,
      total: bt.total ?? 0,
      diningSessionId: bt.diningSessionId == null ? undefined : bt.diningSessionId,
      diningSession: bt.diningSession
        ? { id: bt.diningSession.id, status: bt.diningSession.status, startedAt: bt.diningSession.startedAt }
        : undefined,
      queue: bt.queue,
      tableNumber: bt.tableNumber == null ? undefined : bt.tableNumber,
      specialRequests: bt.specialRequests ?? undefined,
      estPrepMins: bt.estPrepMins ?? 0,
      delayState: bt.delayState,
      paymentStatus: 'unpaid' as const,
    },
    tableDisplay,
    estPrepMins: bt.estPrepMins ?? 0,
    prepStartedAt: bt.prepStartedAt,
    source: 'customer' as const,
  };
}

/* ---------------------------------------------------------------------------
 * API helpers — thin wrappers around the existing api client.
 * --------------------------------------------------------------------------- */

async function fetchOrders(queryParams?: Record<string, string>): Promise<KitchenTicket[]> {
  const data = await get<{ orders: BackendKitchenTicket[]; count: number }>(
    '/api/kitchen/orders',
    queryParams,
  );
  return (data.orders ?? []).map(adaptTicket);
}

async function patchStatus(id: string, frontendStatus: OrderStatus): Promise<KitchenTicket> {
  const backendStatus = FRONTEND_TO_BACKEND[frontendStatus];
  if (!backendStatus) {
    throw new Error(`Cannot map frontend status "${frontendStatus}" to a backend status.`);
  }
  const data = await patch<{ order: BackendKitchenTicket }>(`/api/kitchen/orders/${id}/status`, {
    status: backendStatus,
  });
  return adaptTicket(data.order);
}

/* ---------------------------------------------------------------------------
 * Hook.
 * --------------------------------------------------------------------------- */

export interface UseKitchenOrdersReturn {
  tickets: KitchenTicket[];
  loading: boolean;
  error: string | null;
  refetch: (params?: Record<string, string>) => void;
  updateStatus: (orderId: string, newStatus: OrderStatus) => Promise<void>;
}

export function useKitchenOrders(): UseKitchenOrdersReturn {
  const { socket, on, off, connected } = useSocket();
  const [tickets, setTickets] = React.useState<KitchenTicket[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const mountedRef = React.useRef(true);

  const fetch = React.useCallback(async (params?: Record<string, string>) => {
    if (!mountedRef.current) return;
    setLoading(true);
    setError(null);
    try {
      setTickets(await fetchOrders(params));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load kitchen orders.');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  // Initial load.
  React.useEffect(() => {
    fetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Realtime: order:status-changed — updates local state from the server.
  React.useEffect(() => {
    if (!socket || !connected) return;

    const handleStatusChanged = (payload: unknown) => {
      const data = payload as {
        orderId?: string;
        orderNumber?: string;
        status?: string;
        queue?: string;
        updatedAt?: string;
      } | null;
      if (!data || !data.orderId) return;
      setTickets((prev) =>
        prev.map((t) =>
          t.order.id === data.orderId
            ? {
                ...t,
                order: {
                  ...t.order,
                  status: BACKEND_TO_FRONTEND[data.status ?? ''] ?? 'placed',
                  updatedAt: data.updatedAt ?? t.order.updatedAt,
                  queue: data.queue ?? t.order.queue,
                },
              }
            : t,
        ),
      );
    };

    on(SOCKET_EVENTS.ORDER_STATUS_CHANGED, handleStatusChanged);
    return () => {
      off(SOCKET_EVENTS.ORDER_STATUS_CHANGED, handleStatusChanged);
    };
  }, [socket, connected, on, off]);

  // Realtime: order:new — refetch when a new order arrives.
  React.useEffect(() => {
    if (!socket || !connected) return;

    const handleNewOrder = () => {
      fetch();
    };

    on(SOCKET_EVENTS.NEW_ORDER, handleNewOrder);
    return () => {
      off(SOCKET_EVENTS.NEW_ORDER, handleNewOrder);
    };
  }, [socket, connected, on, off, fetch]);

  const updateStatus = React.useCallback(
    async (orderId: string, newStatus: OrderStatus) => {
      const updated = await patchStatus(orderId, newStatus);
      setTickets((prev) => prev.map((t) => (t.order.id === orderId ? updated : t)));
    },
    [],
  );

  const refetch = React.useCallback(
    (params?: Record<string, string>) => fetch(params),
    [fetch],
  );

  return { tickets, loading, error, refetch, updateStatus };
}
