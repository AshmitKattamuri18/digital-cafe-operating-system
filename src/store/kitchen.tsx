import * as React from 'react';
import { useKitchenOrders } from '../hooks/useKitchenOrders';
import { useKitchenRequests } from '../hooks/useKitchenRequests';
import { useKitchenTables } from '../hooks/useKitchenTables';
import { useToast } from '../components/ui/Toast';

const STAFF_KEY = 'brewbean:kitchen-staff/v1';

function readStaff(): { name: string; email: string; loginAt: string } | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.sessionStorage.getItem(STAFF_KEY);
    return raw ? (JSON.parse(raw) as { name: string; email: string; loginAt: string }) : null;
  } catch {
    return null;
  }
}

function persistStaff(value: { name: string; email: string; loginAt: string } | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (value) {
      window.sessionStorage.setItem(STAFF_KEY, JSON.stringify(value));
    } else {
      window.sessionStorage.removeItem(STAFF_KEY);
    }
  } catch {
    // ignore
  }
}

const KITCHEN_STAFF = [
  { name: 'Chef Rao', email: 'kitchen@digitalcafe.local', password: 'Kitchen@123' },
  { name: 'Sous Chef Meera', email: 'meera@cafe.demo', password: 'kitchen123' },
];

export function useKitchen(): {
  staff: { name: string; email: string; loginAt: string } | null;
  tickets: import('../types/kitchen').KitchenTicket[];
  requests: import('../types/kitchen').StaffRequest[];
  tables: import('../hooks/useKitchenTables').BackendTable[];
  loading: boolean;
  login: (email: string, password: string) => boolean;
  logout: () => void;
  startPreparing: (orderId: string) => Promise<void>;
  markReady: (orderId: string) => Promise<void>;
  markServed: (orderId: string) => Promise<void>;
  acknowledgeRequest: (id: string) => Promise<void>;
  resolveRequest: (id: string) => Promise<void>;
  logBillRequest: (tableDisplay: string) => void;
  markTableAvailable: (tableId: string) => Promise<void>;
  refreshCustomerTickets: (params?: Record<string, string>) => void;
  dismissFresh: (orderId: string) => void;
} {
  const ordersHook = useKitchenOrders();
  const requestsHook = useKitchenRequests();
  const tablesHook = useKitchenTables();
  const { notify } = useToast();

  const [staff, setStaff] = React.useState<{ name: string; email: string; loginAt: string } | null>(
    readStaff(),
  );

  React.useEffect(() => {
    persistStaff(staff);
  }, [staff]);

  const login = React.useCallback(
    (email: string, password: string) => {
      const match = KITCHEN_STAFF.find(
        (s) => s.email.toLowerCase() === email.trim().toLowerCase() && s.password === password,
      );
      if (!match) return false;
      setStaff({ name: match.name, email: match.email, loginAt: new Date().toISOString() });
      notify('success', `Welcome, ${match.name}.`, 'Kitchen operations are live.');
      return true;
    },
    [notify],
  );

  const logout = React.useCallback(() => {
    setStaff(null);
    notify('info', 'Signed out.', 'Kitchen session ended.');
  }, [notify]);

  const startPreparing = React.useCallback(
    async (orderId: string) => {
      try {
        await ordersHook.updateStatus(orderId, 'preparing');
        const ticket = ordersHook.tickets.find((t) => t.order.id === orderId);
        notify('success', `Order ${ticket?.order.orderNumber ?? orderId} is now being prepared.`);
      } catch (e) {
        notify('error', 'Could not start preparing.', e instanceof Error ? e.message : 'Unknown error.');
        throw e;
      }
    },
    [ordersHook, notify],
  );

  const markReady = React.useCallback(
    async (orderId: string) => {
      try {
        await ordersHook.updateStatus(orderId, 'ready');
        const ticket = ordersHook.tickets.find((t) => t.order.id === orderId);
        notify('success', `Order ${ticket?.order.orderNumber ?? orderId} marked as ready.`);
      } catch (e) {
        notify('error', 'Could not mark ready.', e instanceof Error ? e.message : 'Unknown error.');
        throw e;
      }
    },
    [ordersHook, notify],
  );

  const markServed = React.useCallback(
    async (orderId: string) => {
      try {
        await ordersHook.updateStatus(orderId, 'served');
        const ticket = ordersHook.tickets.find((t) => t.order.id === orderId);
        notify('success', `Order ${ticket?.order.orderNumber ?? orderId} marked as served.`);
      } catch (e) {
        notify('error', 'Could not mark served.', e instanceof Error ? e.message : 'Unknown error.');
        throw e;
      }
    },
    [ordersHook, notify],
  );

  const acknowledgeRequest = React.useCallback(
    async (id: string) => {
      try {
        await requestsHook.updateRequest(id, 'acknowledge');
        notify('info', 'Request acknowledged.');
      } catch (e) {
        notify('error', 'Could not acknowledge request.', e instanceof Error ? e.message : 'Unknown error.');
        throw e;
      }
    },
    [requestsHook, notify],
  );

  const resolveRequest = React.useCallback(
    async (id: string) => {
      try {
        await requestsHook.updateRequest(id, 'resolve');
        notify('success', 'Request resolved.');
      } catch (e) {
        notify('error', 'Could not resolve request.', e instanceof Error ? e.message : 'Unknown error.');
        throw e;
      }
    },
    [requestsHook, notify],
  );

  const markTableAvailable = React.useCallback(
    async (tableId: string) => {
      try {
        await tablesHook.updateTableStatus(tableId, 'AVAILABLE');
        notify('success', 'Table marked available.');
      } catch (e) {
        notify('error', 'Could not mark table available.', e instanceof Error ? e.message : 'Unknown error.');
        throw e;
      }
    },
    [tablesHook, notify],
  );

  const logBillRequest = React.useCallback((_tableDisplay: string) => {
    // Bill requests are created by the customer/waiter flow.
    // Kitchen only acknowledges/resolves existing requests via acknowledgeRequest/resolveRequest.
  }, []);

  const refreshCustomerTickets = React.useCallback(
    (params?: Record<string, string>) => {
      ordersHook.refetch(params);
    },
    [ordersHook],
  );

  const dismissFresh = React.useCallback((_orderId: string) => {
    // Fresh state is now backend-driven; no local dismissal needed.
  }, []);

  return {
    staff,
    tickets: ordersHook.tickets,
    requests: requestsHook.requests,
    tables: tablesHook.tables,
    loading: ordersHook.loading || requestsHook.loading || tablesHook.loading,
    login,
    logout,
    startPreparing,
    markReady,
    markServed,
    acknowledgeRequest,
    resolveRequest,
    logBillRequest,
    markTableAvailable,
    refreshCustomerTickets,
    dismissFresh,
  };
}

const KitchenContext = React.createContext<ReturnType<typeof useKitchen> | null>(null);

export function KitchenProvider({ children }: { children: React.ReactNode }) {
  return <KitchenContext.Provider value={useKitchen()}>{children}</KitchenContext.Provider>;
}

export function useKitchenContext(): ReturnType<typeof useKitchen> {
  const ctx = React.useContext(KitchenContext);
  if (!ctx) throw new Error('useKitchen must be used inside KitchenProvider');
  return ctx;
}
