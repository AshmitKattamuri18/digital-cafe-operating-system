import * as React from "react";
import type { OrderStatus } from "../types";
import type { KitchenStaff, KitchenTicket, StaffRequest } from "../types/kitchen";
import { KITCHEN_STAFF, buildKitchenSeedRequests, buildKitchenSeedTickets } from "../data/kitchen";
import {
  buildSimulatedRequest,
  buildSimulatedTicket,
  isCustomerOrder,
  readCustomerTickets,
  writeCustomerOrderStatus,
} from "../services/mockKitchenService";
import { useToast } from "../components/ui/Toast";

/* Kitchen operational state, scoped to kitchen routes via KitchenLayout.
   Customer orders merge in read-only-ish: fulfillment writes flow back
   through the service bridge so customer timelines update. */

const STAFF_KEY = "brewbean:kitchen-staff/v1";
const SEEDS_KEY = "brewbean:kitchen-seeds/v1";
const META_KEY = "brewbean:kitchen-meta/v1";
const REQUESTS_KEY = "brewbean:kitchen-requests/v1";
const REQ_SEQ_KEY = "brewbean:kitchen-req-seq/v1";

function read<T>(key: string, fallback: T): T {
  try {
    if (typeof window === "undefined") return fallback;
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function persist(key: string, value: unknown): void {
  try {
    if (typeof window === "undefined") return;
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable — state still works in memory
  }
}

interface KitchenContextValue {
  staff: KitchenStaff | null;
  tickets: KitchenTicket[];
  requests: StaffRequest[];
  login: (email: string, password: string) => boolean;
  logout: () => void;
  startPreparing: (orderId: string) => void;
  markReady: (orderId: string) => void;
  markServed: (orderId: string) => void;
  simulateNewOrder: () => void;
  simulateDelay: (orderId: string) => void;
  simulateRequest: () => void;
  acknowledgeRequest: (id: string) => void;
  resolveRequest: (id: string) => void;
  /** Demo: log a bill request for a table (customer-side trigger in Phase 8+). */
  logBillRequest: (tableDisplay: string) => void;
  /** Release a completed table back to the floor. */
  markTableAvailable: (sessionId: string) => void;
  resetDemo: () => void;
  refreshCustomerTickets: () => void;
  dismissFresh: (orderId: string) => void;
}

const KitchenContext = React.createContext<KitchenContextValue | null>(null);

export function useKitchen(): KitchenContextValue {
  const ctx = React.useContext(KitchenContext);
  if (!ctx) throw new Error("useKitchen must be used inside KitchenProvider");
  return ctx;
}

function stripFresh(tickets: KitchenTicket[]): KitchenTicket[] {
  return tickets.map((t) => (t.fresh ? { ...t, fresh: false } : t));
}

export function KitchenProvider({ children }: { children: React.ReactNode }) {
  const [staff, setStaff] = React.useState<KitchenStaff | null>(() => read<KitchenStaff | null>(STAFF_KEY, null));
  const [seeds, setSeeds] = React.useState<KitchenTicket[]>(() => stripFresh(read<KitchenTicket[]>(SEEDS_KEY, [])));
  const [seeded, setSeeded] = React.useState(() => seeds.length > 0);
  const [meta, setMeta] = React.useState<Record<string, string>>(() => read<Record<string, string>>(META_KEY, {}));
  const [customer, setCustomer] = React.useState<KitchenTicket[]>([]);
  // Stored rows predate priority; missing values render as normal downstream.
  const [requests, setRequests] = React.useState<StaffRequest[]>(() => read<StaffRequest[]>(REQUESTS_KEY, []));
  const [reqSeeded, setReqSeeded] = React.useState(() => requests.length > 0);
  const { notify } = useToast();
  const seedsRef = React.useRef(seeds);
  seedsRef.current = seeds;
  const customerRef = React.useRef(customer);
  customerRef.current = customer;

  // Initial seed (once per browser session storage).
  React.useEffect(() => {
    if (!seeded) {
      const fresh = buildKitchenSeedTickets();
      setSeeds(fresh);
      setSeeded(true);
    }
    if (!reqSeeded) {
      setRequests(buildKitchenSeedRequests());
      setReqSeeded(true);
    }
    // Pull customer-placed orders on entry.
    const known = new Set<string>();
    setCustomer(readCustomerTickets(known));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    persist(STAFF_KEY, staff);
  }, [staff]);
  React.useEffect(() => {
    if (seeded) persist(SEEDS_KEY, seeds);
  }, [seeds, seeded]);
  React.useEffect(() => {
    persist(META_KEY, meta);
  }, [meta]);
  React.useEffect(() => {
    if (reqSeeded) persist(REQUESTS_KEY, requests);
  }, [requests, reqSeeded]);

  const refreshCustomerTickets = React.useCallback(() => {
    setCustomer((prev) => {
      const known = new Set(prev.map((t) => t.order.id));
      const incoming = readCustomerTickets(known);
      if (incoming.length === 0) return prev;
      return [...incoming, ...prev];
    });
  }, []);

  const applyStatus = React.useCallback(
    (orderId: string, status: OrderStatus, label: string) => {
      const targetsCustomer = isCustomerOrder(orderId);
      const stage = (s: OrderStatus): number =>
        s === "placed" || s === "confirmed" ? 0 : s === "preparing" ? 1 : s === "ready" ? 2 : s === "served" ? 3 : 4;
      const current = [...seedsRef.current, ...customerRef.current].find((t) => t.order.id === orderId)?.order.status;
      if (current !== undefined && stage(status) < stage(current)) {
        notify("warning", "Invalid transition", "An order can't move back to an earlier stage.");
        return;
      }
      setSeeds((prev) =>
        prev.map((t) =>
          t.order.id === orderId
            ? {
                ...t,
                order: { ...t.order, status, updatedAt: new Date().toISOString() },
                prepStartedAt: status === "preparing" ? (t.prepStartedAt ?? new Date().toISOString()) : t.prepStartedAt,
                fresh: false,
              }
            : t,
        ),
      );
      setCustomer((prev) =>
        prev.map((t) => {
          if (t.order.id !== orderId) return t;
          return {
            ...t,
            order: { ...t.order, status, updatedAt: new Date().toISOString() },
            prepStartedAt: status === "preparing" ? (t.prepStartedAt ?? new Date().toISOString()) : t.prepStartedAt,
            fresh: false,
          };
        }),
      );
      if (targetsCustomer && !writeCustomerOrderStatus(orderId, status)) {
        notify("error", "Couldn't sync customer view", "Status changed locally — customer timeline may lag.");
      } else {
        notify("success", label, undefined);
      }
    },
    [notify],
  );

  const value = React.useMemo<KitchenContextValue>(() => {
    const tickets = [...customer, ...seeds];
    return {
      staff,
      tickets,
      requests,
      login: (email, password) => {
        const match = KITCHEN_STAFF.find(
          (s) => s.email.toLowerCase() === email.trim().toLowerCase() && s.password === password,
        );
        if (!match) return false;
        setStaff({ name: match.name, email: match.email, loginAt: new Date().toISOString() });
        notify("success", `Welcome, ${match.name}`, "Kitchen operations are live.");
        return true;
      },
      logout: () => {
        setStaff(null);
        try {
          window.sessionStorage.removeItem(STAFF_KEY);
        } catch {
          // ignore
        }
        notify("info", "Signed out", "Kitchen session ended.");
      },
      startPreparing: (orderId) => {
        const t = tickets.find((x) => x.order.id === orderId);
        applyStatus(orderId, "preparing", `Order ${t?.order.orderNumber ?? orderId} is now being prepared.`);
      },
      markReady: (orderId) => {
        const t = tickets.find((x) => x.order.id === orderId);
        applyStatus(orderId, "ready", `Order ${t?.order.orderNumber ?? orderId} marked as ready.`);
      },
      markServed: (orderId) => {
        const t = tickets.find((x) => x.order.id === orderId);
        applyStatus(orderId, "served", `Order ${t?.order.orderNumber ?? orderId} marked as served.`);
      },
      simulateNewOrder: () => {
        const ticket = buildSimulatedTicket();
        setSeeds((prev) => [ticket, ...prev]);
        notify(
          "success",
          `New order ${ticket.order.orderNumber ?? ""} · Table ${ticket.tableDisplay}`.trim(),
          `${String(ticket.order.items.reduce((n, i) => n + i.quantity, 0))} items · est. ${String(ticket.estPrepMins)} min — view the New queue.`,
        );
      },
      simulateDelay: (orderId) => {
        const at = new Date(Date.now() - 21 * 60_000).toISOString();
        setSeeds((prev) => prev.map((t) => (t.order.id === orderId ? { ...t, prepStartedAt: at } : t)));
        setMeta((prev) => ({ ...prev, [orderId]: at }));
        notify("warning", "Delay simulated", "That ticket now reads as delayed.");
      },
      simulateRequest: () => {
        const seq = read<number>(REQ_SEQ_KEY, 100) + 1;
        persist(REQ_SEQ_KEY, seq);
        const req: StaffRequest = { ...buildSimulatedRequest(seq), priority: "normal" };
        setRequests((prev) => [req, ...prev]);
        notify("info", `Waiter request · Table ${req.tableId.replace(/\D/g, "")}`, req.note ?? "");
      },
      acknowledgeRequest: (id) => {
        const at = new Date().toISOString();
        setRequests((prev) =>
          prev.map((r) => (r.id === id ? { ...r, status: "acknowledged" as const, acknowledgedAt: at } : r)),
        );
        const r = requests.find((x) => x.id === id);
        notify("info", `Request from Table ${r?.tableId.replace(/\D/g, "") ?? ""} acknowledged.`, undefined);
      },
      resolveRequest: (id) => {
        const at = new Date().toISOString();
        setRequests((prev) =>
          prev.map((r) => (r.id === id ? { ...r, status: "resolved" as const, resolvedAt: at } : r)),
        );
        const r = requests.find((x) => x.id === id);
        notify("success", `Request from Table ${r?.tableId.replace(/\D/g, "") ?? ""} resolved.`, undefined);
      },
      logBillRequest: (tableDisplay) => {
        const seq = read<number>(REQ_SEQ_KEY, 100) + 1;
        persist(REQ_SEQ_KEY, seq);
        const req: StaffRequest = {
          id: `wr-bill-${tableDisplay}-${String(seq)}`,
          tableId: `t-${tableDisplay}`,
          sessionId: `SESSION-T${tableDisplay}`,
          type: "bill",
          note: "Bill requested",
          status: "open",
          priority: "high",
          createdAt: new Date().toISOString(),
        };
        setRequests((prev) =>
          prev.some((r) => r.type === "bill" && r.tableId === req.tableId && r.status !== "resolved")
            ? prev
            : [req, ...prev],
        );
        notify("info", `Bill request logged · Table ${tableDisplay}`, "Demo entry — the customer trigger lands later.");
      },
      markTableAvailable: (sessionId) => {
        try {
          const raw = window.sessionStorage.getItem("brewbean:completed-sessions/v1");
          const list = raw ? (JSON.parse(raw) as string[]) : [];
          window.sessionStorage.setItem(
            "brewbean:completed-sessions/v1",
            JSON.stringify(list.filter((s) => s !== sessionId)),
          );
        } catch {
          // ignore — display falls back on next refresh
        }
        notify("success", "Table marked available", "Session completion flag cleared for reseating.");
      },
      resetDemo: () => {
        const freshSeeds = buildKitchenSeedTickets();
        setSeeds(freshSeeds);
        setSeeded(true);
        setMeta({});
        setCustomer([]);
        setRequests(buildKitchenSeedRequests());
        setReqSeeded(true);
        notify("info", "Demo data reset", "Kitchen restored to its opening state.");
      },
      refreshCustomerTickets,
      dismissFresh: (orderId) => {
        setSeeds((prev) => prev.map((t) => (t.order.id === orderId ? { ...t, fresh: false } : t)));
        setCustomer((prev) => prev.map((t) => (t.order.id === orderId ? { ...t, fresh: false } : t)));
      },
    };
  }, [staff, customer, seeds, requests, applyStatus, refreshCustomerTickets, notify]);

  return <KitchenContext.Provider value={value}>{children}</KitchenContext.Provider>;
}
