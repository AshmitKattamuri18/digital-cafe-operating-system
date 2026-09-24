import * as React from 'react';
import { get, isApiError } from '../lib/api';
import { useSocket } from '../hooks/useSocket';
import { SOCKET_EVENTS } from '../hooks/socketEvents';

// ── Backend types (mirror owner.service.js output) ──────────────────────

export interface OwnerDashboard {
  tables: {
    total: number;
    available: number;
    occupied: number;
    ordering: number;
    preparing: number;
    ready: number;
    paymentPending: number;
    paid: number;
  };
  activeSessions: number;
  activeOrders: number;
  ordersByStatus: Record<string, number>;
  billsByStatus: Record<string, number>;
  outstandingAmount: number;
}

export interface OwnerTable {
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

export interface OwnerOrder {
  id: string;
  orderNumber: string;
  tableId: string;
  tableNumber: number | null;
  diningSessionId: string | null;
  status: string;
  subtotal: number | null;
  gst: number | null;
  total: number | null;
  itemCount: number;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    unitPrice: number | null;
    itemTotal: number | null;
  }> | undefined;
  createdAt: string;
  updatedAt: string;
}

export interface OwnerSession {
  id: string;
  tableId: string;
  tableNumber: number | null;
  status: string;
  startedAt: string;
  completedAt: string | null;
  orderCount: number;
  runningTotal: number | null;
  billStatus: string | null;
  billTotal: number | null;
}

export interface OwnerBill {
  id: string;
  billNumber: string;
  tableId: string;
  tableNumber: number | null;
  diningSessionId: string | null;
  subtotal: number | null;
  gst: number | null;
  total: number | null;
  status: string;
  generatedAt: string;
  paidAt: string | null;
  payment: {
    id: string;
    amount: number | null;
    method: string;
    status: string;
    completedAt: string | null;
  } | null;
}

// ── Hook: dashboard snapshot ─────────────────────────────────────────────

export function useOwnerDashboard(): {
  loading: boolean;
  error: string | null;
  dashboard: OwnerDashboard | null;
  refetch: () => void;
} {
  const [dashboard, setDashboard] = React.useState<OwnerDashboard | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [cycle, setCycle] = React.useState(0);

  const fetchDashboard = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await get<{ dashboard: OwnerDashboard }>('/api/owner/dashboard');
      setDashboard(res.dashboard);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [cycle]);

  React.useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const refetch = React.useCallback(() => {
    setCycle((c) => c + 1);
  }, []);

  // Realtime: refresh dashboard when backend emits OWNER_DASHBOARD_UPDATED
  const { socket, on, off } = useSocket();
  React.useEffect(() => {
    if (!socket) return;
    const handleDashboardUpdate = () => setCycle((c) => c + 1);
    on(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, handleDashboardUpdate);
    return () => off(SOCKET_EVENTS.OWNER_DASHBOARD_UPDATED, handleDashboardUpdate);
  }, [socket, on, off]);

  return { loading, error, dashboard, refetch };
}
