import type { OrderStatus, WaiterRequest } from "../types";
import type { KitchenTicket, StaffRequest } from "../types/kitchen";
import { cartSubtotal, cartTax } from "../lib/cart";

/* Kitchen seed data (mock-data layer). Twelve tickets spread across every
   queue incl. a delayed and an approaching ticket, plus six waiter requests.
   Times are relative to load so timers/delays look alive on first paint. */

interface SeedItem {
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  notes?: string;
}

interface TicketSeed {
  seq: number;
  table: string;
  minsAgo: number;
  status: OrderStatus;
  startedAgoMins: number | null;
  estPrepMins: number;
  items: SeedItem[];
}

const TICKETS: TicketSeed[] = [
  {
    seq: 301,
    table: "03",
    minsAgo: 3,
    status: "placed",
    startedAgoMins: null,
    estPrepMins: 15,
    items: [
      { menuItemId: "p-01", name: "Margherita Pizza", unitPrice: 299, quantity: 2, notes: "Pizza without olives" },
      { menuItemId: "m-03", name: "Vietnamese Iced Coffee", unitPrice: 220, quantity: 1 },
    ],
  },
  {
    seq: 302,
    table: "07",
    minsAgo: 6,
    status: "placed",
    startedAgoMins: null,
    estPrepMins: 15,
    items: [
      { menuItemId: "m-11", name: "Alfredo Pasta", unitPrice: 290, quantity: 1 },
      { menuItemId: "sw-01", name: "Veg Club House Sandwich", unitPrice: 250, quantity: 2 },
    ],
  },
  {
    seq: 303,
    table: "12",
    minsAgo: 9,
    status: "confirmed",
    startedAgoMins: null,
    estPrepMins: 6,
    items: [
      { menuItemId: "m-01", name: "Cappuccino", unitPrice: 180, quantity: 2 },
      { menuItemId: "d-01", name: "Fudge Brownie", unitPrice: 200, quantity: 1 },
    ],
  },
  {
    seq: 304,
    table: "02",
    minsAgo: 14,
    status: "placed",
    startedAgoMins: null,
    estPrepMins: 10,
    items: [{ menuItemId: "b-01", name: "Classic Veg Crunch Burger", unitPrice: 199, quantity: 2, notes: "No onion" }],
  },
  {
    seq: 305,
    table: "11",
    minsAgo: 18,
    status: "preparing",
    startedAgoMins: 9,
    estPrepMins: 15,
    items: [
      { menuItemId: "p-03", name: "Chicken Pepperoni Pizza", unitPrice: 429, quantity: 1 },
      { menuItemId: "s-02", name: "Peri-Peri Fries", unitPrice: 170, quantity: 1 },
    ],
  },
  {
    seq: 306,
    table: "06",
    minsAgo: 26,
    status: "preparing",
    startedAgoMins: 22,
    estPrepMins: 15,
    items: [{ menuItemId: "pa-01", name: "Arrabbiata Pasta", unitPrice: 270, quantity: 2, notes: "Extra spicy" }],
  },
  {
    seq: 307,
    table: "14",
    minsAgo: 16,
    status: "preparing",
    startedAgoMins: 11,
    estPrepMins: 12,
    items: [
      { menuItemId: "b-02", name: "Chicken Zinger Burger", unitPrice: 249, quantity: 1 },
      { menuItemId: "sh-03", name: "Cold Coffee Frappe", unitPrice: 210, quantity: 2, notes: "Less sugar" },
    ],
  },
  {
    seq: 308,
    table: "09",
    minsAgo: 30,
    status: "preparing",
    startedAgoMins: 6,
    estPrepMins: 8,
    items: [{ menuItemId: "m-05", name: "Masala Chai", unitPrice: 120, quantity: 3 }],
  },
  {
    seq: 309,
    table: "04",
    minsAgo: 34,
    status: "ready",
    startedAgoMins: 24,
    estPrepMins: 15,
    items: [
      { menuItemId: "p-02", name: "Farmhouse Veggie Pizza", unitPrice: 349, quantity: 1 },
      { menuItemId: "m-06", name: "Iced Hibiscus Cooler", unitPrice: 160, quantity: 2 },
    ],
  },
  {
    seq: 310,
    table: "16",
    minsAgo: 22,
    status: "ready",
    startedAgoMins: 16,
    estPrepMins: 10,
    items: [{ menuItemId: "m-08", name: "Pesto Paneer Sandwich", unitPrice: 230, quantity: 2, notes: "Extra pesto" }],
  },
  {
    seq: 311,
    table: "18",
    minsAgo: 55,
    status: "served",
    startedAgoMins: 48,
    estPrepMins: 12,
    items: [
      { menuItemId: "sh-01", name: "Oreo Crunch Shake", unitPrice: 230, quantity: 2 },
      { menuItemId: "m-10", name: "Basque Cheesecake", unitPrice: 260, quantity: 1 },
    ],
  },
  {
    seq: 312,
    table: "20",
    minsAgo: 70,
    status: "served",
    startedAgoMins: 62,
    estPrepMins: 6,
    items: [
      { menuItemId: "m-02", name: "Café Latte", unitPrice: 190, quantity: 1 },
      { menuItemId: "m-09", name: "Butter Croissant", unitPrice: 140, quantity: 2 },
    ],
  },
];

export function buildKitchenSeedTickets(now: number = Date.now()): KitchenTicket[] {
  return TICKETS.map((s) => {
    const padded = String(s.seq).padStart(4, "0");
    const placedAt = new Date(now - s.minsAgo * 60_000).toISOString();
    const subtotal = cartSubtotal(s.items.map((i) => ({ price: i.unitPrice, quantity: i.quantity })));
    const tax = cartTax(subtotal);
    return {
      order: {
        id: `ord-${padded}`,
        orderNumber: `ORD-${padded}`,
        sessionId: `SESSION-T${s.table}`,
        tableId: `t-${s.table}`,
        items: s.items.map((item, i) => ({
          id: `oi-${padded}-${String(i + 1)}`,
          menuItemId: item.menuItemId,
          name: item.name,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          notes: item.notes,
          status: s.status,
        })),
        status: s.status,
        paymentStatus: "unpaid" as const,
        placedAt,
        updatedAt: placedAt,
        subtotal,
        tax,
        total: subtotal + tax,
      },
      tableDisplay: s.table,
      estPrepMins: s.estPrepMins,
      prepStartedAt: s.startedAgoMins === null ? null : new Date(now - s.startedAgoMins * 60_000).toISOString(),
      source: "seed" as const,
    };
  });
}

const REQUEST_SEED: Array<{
  id: string;
  table: string;
  type: WaiterRequest["type"];
  note: string;
  status: WaiterRequest["status"];
  priority: StaffRequest["priority"];
  minsAgo: number;
  ackMinsAgo?: number;
  resolvedMinsAgo?: number;
}> = [
  {
    id: "wr-21",
    table: "05",
    type: "assistance",
    note: "Need assistance",
    status: "open",
    priority: "high",
    minsAgo: 2,
  },
  {
    id: "wr-22",
    table: "08",
    type: "other",
    note: "Food ready pickup",
    status: "open",
    priority: "normal",
    minsAgo: 5,
  },
  {
    id: "wr-23",
    table: "12",
    type: "bill",
    note: "Payment assistance",
    status: "acknowledged",
    priority: "high",
    minsAgo: 11,
    ackMinsAgo: 8,
  },
  {
    id: "wr-24",
    table: "03",
    type: "assistance",
    note: "Customer requested waiter",
    status: "open",
    priority: "high",
    minsAgo: 7,
  },
  {
    id: "wr-25",
    table: "15",
    type: "cutlery",
    note: "Extra cutlery",
    status: "resolved",
    priority: "normal",
    minsAgo: 26,
    ackMinsAgo: 24,
    resolvedMinsAgo: 20,
  },
  {
    id: "wr-26",
    table: "11",
    type: "water",
    note: "Extra water",
    status: "resolved",
    priority: "normal",
    minsAgo: 40,
    ackMinsAgo: 38,
    resolvedMinsAgo: 35,
  },
];

export function buildKitchenSeedRequests(now: number = Date.now()): StaffRequest[] {
  return REQUEST_SEED.map((r) => ({
    id: r.id,
    tableId: `t-${r.table}`,
    sessionId: `SESSION-T${r.table}`,
    type: r.type,
    note: r.note,
    status: r.status,
    priority: r.priority,
    acknowledgedAt: r.ackMinsAgo === undefined ? undefined : new Date(now - r.ackMinsAgo * 60_000).toISOString(),
    resolvedAt: r.resolvedMinsAgo === undefined ? undefined : new Date(now - r.resolvedMinsAgo * 60_000).toISOString(),
    createdAt: new Date(now - r.minsAgo * 60_000).toISOString(),
  }));
}

/* Deterministic demo staff directory (mock auth only). */
export const KITCHEN_STAFF = [
  { name: "Chef Rao", email: "kitchen@digitalcafe.local", password: "Kitchen@123" },
  { name: "Sous Chef Meera", email: "meera@cafe.demo", password: "kitchen123" },
];
