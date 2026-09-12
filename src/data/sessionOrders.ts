import type { Order, OrderStatus } from "../types";
import { cartSubtotal, cartTax } from "../lib/cart";

/* Demo dining-session seed (mock-data layer, not components). Gives every
   table session three orders spanning the full status range so the Phase 4
   timeline, detail and running-bill views have something to show before the
   customer places their own order. Seeded once per session by the store. */

interface SeedItem {
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  notes?: string;
  prepMins: number;
}

interface SeedDef {
  seq: number;
  minsAgo: number;
  status: OrderStatus;
  items: SeedItem[];
}

const SEEDS: SeedDef[] = [
  {
    seq: 101,
    minsAgo: 48,
    status: "served",
    items: [
      { menuItemId: "p-01", name: "Margherita Pizza", unitPrice: 299, quantity: 2, notes: "Less spicy", prepMins: 15 },
      { menuItemId: "m-09", name: "Butter Croissant", unitPrice: 140, quantity: 1, prepMins: 2 },
    ],
  },
  {
    seq: 102,
    minsAgo: 14,
    status: "preparing",
    items: [
      { menuItemId: "m-03", name: "Vietnamese Iced Coffee", unitPrice: 220, quantity: 1, prepMins: 7 },
      {
        menuItemId: "m-08",
        name: "Pesto Paneer Sandwich",
        unitPrice: 230,
        quantity: 1,
        notes: "Extra pesto",
        prepMins: 10,
      },
    ],
  },
  {
    seq: 103,
    minsAgo: 4,
    status: "placed",
    items: [
      { menuItemId: "sh-01", name: "Oreo Crunch Shake", unitPrice: 230, quantity: 1, notes: "Less sugar", prepMins: 6 },
    ],
  },
];

export function buildDemoSessionOrders(sessionId: string, tableId: string, now: number = Date.now()): Order[] {
  return SEEDS.map((s) => {
    const padded = String(s.seq).padStart(4, "0");
    const placedAt = new Date(now - s.minsAgo * 60_000).toISOString();
    const subtotal = cartSubtotal(s.items.map((i) => ({ price: i.unitPrice, quantity: i.quantity })));
    const tax = cartTax(subtotal);
    return {
      id: `ord-${padded}`,
      orderNumber: `ORD-${padded}`,
      sessionId,
      tableId,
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
    };
  });
}
