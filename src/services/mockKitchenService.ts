import type { Order, OrderStatus, WaiterRequest } from "../types";
import type { DelayState, KitchenQueue, KitchenTicket } from "../types/kitchen";
import { cartSubtotal, cartTax } from "../lib/cart";
import { findLiveItem } from "./menuRegistry";

/* Mock kitchen service — the single seam where live data will arrive.
   Today every function is pure and local; tomorrow the `read*` / `write*`
   functions below become Socket.IO/WebSocket event handlers and REST calls
   without touching components. No polling lives here by design. */

const CUSTOMER_ORDERS_KEY = "brewbean:orders/v1";
const TICKET_SEQ_KEY = "brewbean:kitchen-ticket-seq/v1";
const TICKET_SEQ_START = 313;

/** Forward-only fulfillment transitions. Null = terminal (no UI action). */
export function nextKitchenStatus(status: OrderStatus): OrderStatus | null {
  switch (status) {
    case "placed":
    case "confirmed":
      return "preparing";
    case "preparing":
      return "ready";
    case "ready":
      return "served";
    default:
      return null;
  }
}

export function kitchenActionFor(status: OrderStatus): string | null {
  switch (nextKitchenStatus(status)) {
    case "preparing":
      return "Start preparing";
    case "ready":
      return "Mark ready";
    case "served":
      return "Mark served";
    default:
      return null;
  }
}

export function queueOf(status: OrderStatus): Exclude<KitchenQueue, "all" | "delayed"> {
  if (status === "preparing") return "preparing";
  if (status === "ready") return "ready";
  if (status === "served") return "served";
  return "new";
}

/** Elapsed seconds since prep started (timer source of truth). */
export function prepElapsedSecs(prepStartedAt: string | null, now: number): number {
  if (!prepStartedAt) return 0;
  return Math.max(0, Math.round((now - new Date(prepStartedAt).getTime()) / 1000));
}

export function formatElapsed(totalSecs: number): string {
  const m = Math.floor(totalSecs / 60);
  const s = totalSecs % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  if (m < 60) return `${mm}:${ss}`;
  return `${String(Math.floor(m / 60))}:${String(m % 60).padStart(2, "0")}:${ss}`;
}

export function minsAgo(iso: string, now: number): number {
  return Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
}

/* Delay model: preparing tickets warn at 80% of estimate, breach past it.
   New tickets never auto-flag — oldest-first sorting surfaces urgency. */
export function ticketDelay(ticket: KitchenTicket, now: number): DelayState {
  if (ticket.order.status !== "preparing" || !ticket.prepStartedAt) return "ok";
  const elapsedMins = (now - new Date(ticket.prepStartedAt).getTime()) / 60_000;
  if (elapsedMins > ticket.estPrepMins) return "delayed";
  if (elapsedMins >= ticket.estPrepMins * 0.8) return "approaching";
  return "ok";
}

export function isTicketDelayed(ticket: KitchenTicket, now: number): boolean {
  return ticketDelay(ticket, now) === "delayed";
}

export function sortTickets(tickets: KitchenTicket[], queue: KitchenQueue, now: number): KitchenTicket[] {
  const rows = [...tickets];
  switch (queue) {
    case "new":
      return rows.sort((a, b) => a.order.placedAt.localeCompare(b.order.placedAt));
    case "preparing":
      return rows.sort((a, b) =>
        (b.prepStartedAt ?? b.order.placedAt).localeCompare(a.prepStartedAt ?? a.order.placedAt),
      );
    case "ready":
      return rows.sort((a, b) => a.order.updatedAt.localeCompare(b.order.updatedAt));
    case "served":
      return rows.sort((a, b) => b.order.updatedAt.localeCompare(a.order.updatedAt));
    case "delayed":
      return rows.sort(
        (a, b) =>
          now -
          new Date(a.prepStartedAt ?? a.order.placedAt).getTime() -
          (now - new Date(b.prepStartedAt ?? b.order.placedAt).getTime()),
      );
    default:
      return rows;
  }
}

export function filterTickets(
  tickets: KitchenTicket[],
  filter: { queue: KitchenQueue; query: string },
  now: number,
): KitchenTicket[] {
  const q = filter.query.trim().toLowerCase();
  return tickets.filter((t) => {
    if (filter.queue === "delayed" && !isTicketDelayed(t, now)) return false;
    if (filter.queue !== "all" && filter.queue !== "delayed" && queueOf(t.order.status) !== filter.queue) return false;
    if (!q) return true;
    const hay = [
      t.order.orderNumber ?? t.order.id,
      t.order.id,
      `table ${t.tableDisplay}`,
      `t${t.tableDisplay}`,
      ...t.order.items.map((i) => i.name),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}

/** "t-05" → "05" (matches the customer table context). */
export function tableDisplayFromTableId(tableId: string): string {
  const digits = tableId.replace(/\D/g, "").slice(-2);
  return digits.padStart(2, "0");
}

/* ---- Customer-order bridge (read-through to the Phase 3 order key) ----
   Customer-placed orders surface as kitchen tickets; kitchen status writes
   flow back so the customer timeline updates. Both sides stay decoupled —
   a backend replaces this module, not the components. */

function readCustomerOrders(): Order[] {
  try {
    if (typeof window === "undefined") return [];
    const raw = window.sessionStorage.getItem(CUSTOMER_ORDERS_KEY);
    return raw ? (JSON.parse(raw) as Order[]) : [];
  } catch {
    return [];
  }
}

export function readCustomerTickets(knownIds: Set<string>): KitchenTicket[] {
  return readCustomerOrders()
    .filter((o) => !knownIds.has(o.id) && o.status !== "billed" && o.status !== "closed" && o.status !== "cancelled")
    .map((order) => ({
      order,
      tableDisplay: tableDisplayFromTableId(order.tableId),
      estPrepMins: Math.max(5, ...order.items.map((i) => findLiveItem(i.menuItemId)?.prepTimeMins ?? 10)),
      prepStartedAt:
        order.status === "preparing" || order.status === "ready" || order.status === "served" ? order.updatedAt : null,
      source: "customer" as const,
      fresh: true,
    }));
}

/** True when the id belongs to a customer-placed order (bridge target). */
export function isCustomerOrder(orderId: string): boolean {
  return readCustomerOrders().some((o) => o.id === orderId);
}

/** Write a fulfillment status back so customer UIs observe it. False = retry. */
export function writeCustomerOrderStatus(orderId: string, status: OrderStatus): boolean {
  try {
    if (typeof window === "undefined") return false;
    const raw = window.sessionStorage.getItem(CUSTOMER_ORDERS_KEY);
    if (!raw) return false;
    const orders = JSON.parse(raw) as Order[];
    if (!orders.some((o) => o.id === orderId)) return false;
    const now = new Date().toISOString();
    window.sessionStorage.setItem(
      CUSTOMER_ORDERS_KEY,
      JSON.stringify(orders.map((o) => (o.id === orderId ? { ...o, status, updatedAt: now } : o))),
    );
    return true;
  } catch {
    return false;
  }
}

/* ---- Demo generators (clearly-labeled dev controls call these) ---- */

const SIM_TEMPLATES = [
  [
    { menuItemId: "p-01", name: "Margherita Pizza", unitPrice: 299, quantity: 1 },
    { menuItemId: "m-01", name: "Cappuccino", unitPrice: 180, quantity: 2 },
  ],
  [
    { menuItemId: "b-01", name: "Classic Veg Crunch Burger", unitPrice: 199, quantity: 2, notes: "No onion" },
    { menuItemId: "sh-01", name: "Oreo Crunch Shake", unitPrice: 230, quantity: 1 },
  ],
  [
    { menuItemId: "m-11", name: "Alfredo Pasta", unitPrice: 290, quantity: 1 },
    { menuItemId: "d-01", name: "Fudge Brownie", unitPrice: 200, quantity: 2 },
  ],
  [
    { menuItemId: "sw-01", name: "Veg Club House Sandwich", unitPrice: 250, quantity: 1 },
    { menuItemId: "m-05", name: "Masala Chai", unitPrice: 120, quantity: 2 },
  ],
];

const SIM_TABLES = ["05", "08", "13", "19"];

function nextTicketSeq(): number {
  try {
    const raw = window.sessionStorage.getItem(TICKET_SEQ_KEY);
    const seq = raw ? Number.parseInt(raw, 10) + 1 : TICKET_SEQ_START;
    window.sessionStorage.setItem(TICKET_SEQ_KEY, String(seq));
    return seq;
  } catch {
    return TICKET_SEQ_START;
  }
}

export function buildSimulatedTicket(now: number = Date.now()): KitchenTicket {
  const seq = nextTicketSeq();
  const padded = String(seq).padStart(4, "0");
  const table = SIM_TABLES[seq % SIM_TABLES.length];
  const items = SIM_TEMPLATES[seq % SIM_TEMPLATES.length].map((item, i) => ({
    id: `oi-${padded}-${String(i + 1)}`,
    menuItemId: item.menuItemId,
    name: item.name,
    unitPrice: item.unitPrice,
    quantity: item.quantity,
    notes: "notes" in item ? (item.notes as string) : undefined,
    status: "placed" as const,
  }));
  const subtotal = cartSubtotal(items.map((i) => ({ price: i.unitPrice, quantity: i.quantity })));
  const tax = cartTax(subtotal);
  const placedAt = new Date(now).toISOString();
  return {
    order: {
      id: `ord-${padded}`,
      orderNumber: `ORD-${padded}`,
      sessionId: `SESSION-T${table}`,
      tableId: `t-${table}`,
      items,
      status: "placed",
      paymentStatus: "unpaid",
      placedAt,
      updatedAt: placedAt,
      subtotal,
      tax,
      total: subtotal + tax,
    },
    tableDisplay: table,
    estPrepMins: 14,
    prepStartedAt: null,
    source: "seed",
    fresh: true,
  };
}

const SIM_REQUESTS: Array<{ type: WaiterRequest["type"]; note: string }> = [
  { type: "assistance", note: "Need assistance" },
  { type: "water", note: "Extra water" },
  { type: "cutlery", note: "Extra cutlery" },
  { type: "bill", note: "Payment assistance" },
];

export function buildSimulatedRequest(seq: number, now: number = Date.now()): WaiterRequest {
  const table = SIM_TABLES[seq % SIM_TABLES.length];
  const tpl = SIM_REQUESTS[seq % SIM_REQUESTS.length];
  return {
    id: `wr-sim-${String(seq)}`,
    tableId: `t-${table}`,
    sessionId: `SESSION-T${table}`,
    type: tpl.type,
    note: tpl.note,
    status: "open",
    createdAt: new Date(now).toISOString(),
  };
}
