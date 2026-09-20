import type { Table } from "../types";
import type { FloorTableStatus, KitchenTicket, StaffRequest, TablePaymentState, TableRollup } from "../types/kitchen";
import { sessionBill } from "../lib/orders";
import { isTicketDelayed, queueOf } from "./mockKitchenService";

/* Floor rollup service — derives table operations from tickets + requests +
   the customer checkout/payment keys. Pure functions; a backend replaces the
   readers, never the components. */

const CHECKOUT_KEY = "brewbean:checkout/v1";
const PAYMENT_KEY = "brewbean:payment/v1";
const COMPLETED_KEY = "brewbean:completed-sessions/v1";

export const LONG_SESSION_MINS = 90;

function read<T>(key: string, fallback: T): T {
  try {
    if (typeof window === "undefined") return fallback;
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface SessionPayment {
  checkoutSessionId: string | null;
  pending: boolean;
  completedSessions: string[];
}

function readSessionPayment(): SessionPayment {
  const checkout = read<{ sessionId?: string } | null>(CHECKOUT_KEY, null);
  const payment = read<{ status?: string } | null>(PAYMENT_KEY, null);
  return {
    checkoutSessionId: checkout?.sessionId ?? null,
    pending: payment?.status === "initiated" || payment?.status === "pending",
    completedSessions: read<string[]>(COMPLETED_KEY, []),
  };
}

export function displayOf(tableNumber: string): string {
  return tableNumber.replace("T", "").padStart(2, "0");
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const sec = String(s % 60).padStart(2, "0");
  return `${String(h).padStart(2, "0")}:${m}:${sec}`;
}

export function buildTableRollups(args: {
  tables: Table[];
  tickets: KitchenTicket[];
  requests: StaffRequest[];
  now: number;
}): TableRollup[] {
  const pay = readSessionPayment();
  return args.tables.map((table) => {
    const display = displayOf(table.number);
    const mine = args.tickets.filter((t) => t.tableDisplay === display);
    const active = mine.filter((t) => queueOf(t.order.status) !== "served");
    const served = mine.filter((t) => queueOf(t.order.status) === "served");
    const firstActive = active.length > 0 ? active[0].order.sessionId : null;
    const firstServed = served.length > 0 ? served[0].order.sessionId : null;
    const sessionId: string | null = firstActive ?? firstServed;

    const bill = sessionId
      ? sessionBill(
          mine.map((t) => t.order),
          sessionId,
        )
      : { orders: [], subtotal: 0, tax: 0, total: 0 };

    const tableRequests = args.requests.filter(
      (r) => r.tableId.replace(/\D/g, "").padStart(2, "0") === display,
    );
    const billReq = tableRequests.find((r) => r.type === "bill" && r.status !== "resolved");
    const openCount = tableRequests.filter((r) => r.status === "open").length;

    const occupiedSince = active.length > 0 ? active.map((t) => t.order.placedAt).sort()[0] : null;
    const byRecency = [...mine].sort((a, b) => b.order.placedAt.localeCompare(a.order.placedAt));
    const latest = byRecency.length > 0 ? byRecency[0] : null;

    const sessionPending = sessionId !== null && pay.pending && pay.checkoutSessionId === sessionId;
    const sessionCompleted = sessionId !== null && pay.completedSessions.includes(sessionId);
    const payment: TablePaymentState = sessionPending
      ? "pending"
      : bill.orders.length === 0 && sessionCompleted
        ? "paid"
        : bill.orders.length > 0
          ? "unpaid"
          : null;

    let opStatus: FloorTableStatus;
    if (sessionPending) opStatus = "payment_pending";
    else if (billReq) opStatus = "bill_requested";
    else if (active.some((t) => queueOf(t.order.status) === "ready")) opStatus = "ready";
    else if (active.some((t) => queueOf(t.order.status) === "preparing")) opStatus = "preparing";
    else if (active.length > 0) opStatus = "ordering";
    else if (sessionCompleted) opStatus = "completed";
    else if (table.status === "available") opStatus = "available";
    else opStatus = table.status;

    const attention: string[] = [];
    if (billReq) attention.push(billReq.status === "open" ? "Bill requested" : "Bill request acknowledged");
    if (sessionPending) attention.push("Payment pending");
    if (active.some((t) => queueOf(t.order.status) === "ready")) attention.push("Ready order waiting");
    if (active.some((t) => isTicketDelayed(t, args.now))) attention.push("Delayed ticket");
    if (openCount > 0 && !billReq) attention.push(`${String(openCount)} open request${openCount === 1 ? "" : "s"}`);
    if (occupiedSince && args.now - new Date(occupiedSince).getTime() > LONG_SESSION_MINS * 60_000) {
      attention.push("Long session");
    }

    return {
      tableId: table.id,
      display,
      seats: table.seats,
      area: table.area,
      sessionId,
      opStatus,
      activeTickets: active.sort((a, b) => a.order.placedAt.localeCompare(b.order.placedAt)),
      activeCount: active.length,
      servedCount: served.length,
      subtotal: bill.subtotal,
      tax: bill.tax,
      total: bill.total,
      occupiedSince,
      latestOrderNumber: latest ? (latest.order.orderNumber ?? latest.order.id) : null,
      payment,
      billRequested: billReq ? { acknowledged: billReq.status === "acknowledged", requestId: billReq.id } : null,
      attention,
      openRequestCount: openCount,
    };
  });
}

// ── Backend-driven table rollup ──────────────────────────────────────────────
// Uses real BackendTable[] from the kitchen tables API instead of mock Table[].
// Matches requests by table UUID (backend) and derives display from tableNumber.

export interface BackendTableFromApi {
  id: string;
  tableNumber: number;
  status: string;
  activeSession: {
    id: string;
    startedAt: string;
    orderCount: number;
    currentTotal: number;
  } | null;
}

export function buildBackendTableRollups(args: {
  backendTables: BackendTableFromApi[];
  tickets: KitchenTicket[];
  requests: StaffRequest[];
  now: number;
}): TableRollup[] {
  return args.backendTables.map((table) => {
    const display = String(table.tableNumber).padStart(2, "0");
    const tableRequests = args.requests.filter((r) => r.tableId === table.id);
    const billReq = tableRequests.find((r) => r.type === "bill" && r.status !== "resolved");
    const openCount = tableRequests.filter((r) => r.status === "open").length;

    // Tickets for this table: match by diningSessionId from the active session.
    // Also match by tableDisplay from tickets (fallback for mock-compatibility).
    const sessionId = table.activeSession?.id ?? null;
    const mine = sessionId
      ? args.tickets.filter((t) => t.order.diningSessionId === sessionId)
      : args.tickets.filter((t) => t.tableDisplay === display);

    const active = mine.filter((t) => queueOf(t.order.status) !== "served");
    const served = mine.filter((t) => queueOf(t.order.status) === "served");
    const occupiedSince = active.length > 0 ? active.map((t) => t.order.placedAt).sort()[0] : null;

    // Payment state from backend table status.
    let payment: TablePaymentState;
    if (table.status === "PAYMENT_PENDING") {
      payment = "pending";
    } else if (table.status === "PAID") {
      payment = "paid";
    } else if (active.length > 0) {
      payment = "unpaid";
    } else {
      payment = null;
    }

    // Operational status from backend table status, refined by ticket state.
    let opStatus: FloorTableStatus;
    if (table.status === "ORDERING") {
      opStatus = "ordering";
    } else if (table.status === "PREPARING") {
      if (active.some((t) => queueOf(t.order.status) === "ready")) opStatus = "ready";
      else opStatus = "preparing";
    } else if (table.status === "READY") {
      opStatus = "ready";
    } else if (table.status === "PAYMENT_PENDING") {
      if (billReq) opStatus = "bill_requested";
      else opStatus = "payment_pending";
    } else if (table.status === "PAID") {
      opStatus = "completed";
    } else if (table.status === "OCCUPIED") {
      if (active.length > 0) opStatus = "ordering";
      else opStatus = "occupied";
    } else if (table.status === "AVAILABLE") {
      opStatus = "available";
    } else {
      opStatus = "available";
    }

    // Override: bill requested takes priority over payment_pending.
    if (billReq && opStatus === "payment_pending") opStatus = "bill_requested";

    // Attention signals.
    const attention: string[] = [];
    if (billReq) attention.push(billReq.status === "open" ? "Bill requested" : "Bill request acknowledged");
    if (payment === "pending" && !billReq) attention.push("Payment pending");
    if (active.some((t) => queueOf(t.order.status) === "ready")) attention.push("Ready order waiting");
    if (active.some((t) => isTicketDelayed(t, args.now))) attention.push("Delayed ticket");
    if (openCount > 0 && !billReq) attention.push(`${String(openCount)} open request${openCount === 1 ? "" : "s"}`);
    if (occupiedSince && args.now - new Date(occupiedSince).getTime() > LONG_SESSION_MINS * 60_000) {
      attention.push("Long session");
    }

    // Bill from sessionBill if we have a sessionId, otherwise from active ticket totals.
    let billTotal = 0;
    let billSubtotal = 0;
    let billTax = 0;
    if (sessionId) {
      const bill = sessionBill(mine.map((t) => t.order), sessionId);
      billSubtotal = bill.subtotal;
      billTax = bill.tax;
      billTotal = bill.total;
    } else if (active.length > 0) {
      for (const t of active) {
        billSubtotal += t.order.subtotal;
        billTax += t.order.gst ?? 0;
        billTotal += t.order.total;
      }
    }

    const byRecency = [...mine].sort((a, b) => b.order.placedAt.localeCompare(a.order.placedAt));
    const latest = byRecency.length > 0 ? byRecency[0] : null;

    return {
      tableId: table.id,
      display,
      seats: 4, // Backend doesn't return seats; default.
      area: "indoor", // Default area — backend doesn't return this.
      sessionId,
      opStatus,
      activeTickets: active.sort((a, b) => a.order.placedAt.localeCompare(b.order.placedAt)),
      activeCount: active.length,
      servedCount: served.length,
      subtotal: billSubtotal,
      tax: billTax,
      total: billTotal,
      occupiedSince,
      latestOrderNumber: latest ? (latest.order.orderNumber ?? latest.order.id) : null,
      payment,
      billRequested: billReq ? { acknowledged: billReq.status === "acknowledged", requestId: billReq.id } : null,
      attention,
      openRequestCount: openCount,
    };
  });
}

export type TableFilter = FloorTableStatus | "all" | "attention";
export type TableSort = "number" | "occupied" | "bill" | "orders" | "attention";

export function filterTables(rollups: TableRollup[], filter: { status: TableFilter; query: string }): TableRollup[] {
  const q = filter.query.trim().toLowerCase();
  return rollups.filter((r) => {
    if (filter.status === "attention" && r.attention.length === 0) return false;
    if (filter.status !== "all" && filter.status !== "attention" && r.opStatus !== filter.status) return false;
    if (!q) return true;
    const hay = [
      r.display,
      `table ${r.display}`,
      `t${r.display}`,
      r.sessionId ?? "",
      r.latestOrderNumber ?? "",
      ...r.activeTickets.map((t) => t.order.orderNumber ?? t.order.id),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

export function sortTables(rollups: TableRollup[], sort: TableSort): TableRollup[] {
  const rows = [...rollups];
  switch (sort) {
    case "occupied":
      return rows.sort((a, b) => {
        if (!a.occupiedSince) return 1;
        if (!b.occupiedSince) return -1;
        return a.occupiedSince.localeCompare(b.occupiedSince);
      });
    case "bill":
      return rows.sort((a, b) => b.total - a.total);
    case "orders":
      return rows.sort((a, b) => b.activeCount - a.activeCount);
    case "attention":
      return rows.sort((a, b) => b.attention.length - a.attention.length || a.display.localeCompare(b.display));
    default:
      return rows.sort((a, b) => a.display.localeCompare(b.display));
  }
}

export function statusLabel(status: FloorTableStatus): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
