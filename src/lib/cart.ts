import type { CartItem, MenuItem, Order } from "../types";
import { findLiveItem } from "../services/menuRegistry";
import { restaurant } from "../data/restaurant";

/* Central cart/order math + mock order construction. No component imports —
   presentation never hard-codes totals. */

export const GST_RATE = restaurant.taxRatePct / 100;
export const MAX_QTY_PER_LINE = 20;

export const lineTotal = (line: Pick<CartItem, "price" | "quantity">): number => line.price * line.quantity;

export const cartSubtotal = (lines: Array<Pick<CartItem, "price" | "quantity">>): number =>
  lines.reduce((sum, l) => sum + lineTotal(l), 0);

export const cartTax = (subtotal: number): number => Math.round(subtotal * GST_RATE);

export const cartTotal = (subtotal: number): number => subtotal + cartTax(subtotal);

/** Total item count for the cart badge (quantities, not distinct lines). */
export const cartCount = (lines: Array<Pick<CartItem, "quantity">>): number =>
  lines.reduce((sum, l) => sum + l.quantity, 0);

/* Estimated prep = slowest plate, plus a fixed 5-minute kitchen buffer for
   plating/handoff. Quantities don't change the mock estimate — concurrent
   firing means totals never simply add up. */
export interface PrepEstimate {
  loMins: number;
  hiMins: number;
}

export function estimatePrep(lines: CartItem[]): PrepEstimate {
  const slowest = lines.reduce((max, l) => Math.max(max, l.prepTimeMins), 0);
  return { loMins: slowest, hiMins: slowest + 5 };
}

/** Prep estimate for a placed order — prep times resolve from current menu
    data by menuItemId (unknown items fall back to 10 min). */
export function estimatePrepForOrder(order: Order): PrepEstimate {
  const slowest = order.items.reduce((max, i) => Math.max(max, findMenuItem(i.menuItemId)?.prepTimeMins ?? 10), 0);
  return { loMins: slowest, hiMins: slowest + 5 };
}

export interface CartValidation {
  ok: boolean;
  problems: string[];
}

/** Validate the cart against current mock menu data before ordering. */
export function validateCart(lines: CartItem[]): CartValidation {
  const problems: string[] = [];
  if (lines.length === 0) problems.push("Your cart is empty.");
  for (const line of lines) {
    const current = findLiveItem(line.menuItemId);
    if (!current || current.archived) {
      problems.push(`${line.name} is no longer on the menu. Please remove it before ordering.`);
      continue;
    }
    if (!current.isAvailable) {
      problems.push(`${line.name} is currently unavailable. Please remove it before ordering.`);
    }
    if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > MAX_QTY_PER_LINE) {
      problems.push(`${line.name} has an invalid quantity.`);
    }
    if (typeof line.price !== "number" || line.price <= 0) {
      problems.push(`${line.name} has an invalid price.`);
    } else if (current.price !== line.price) {
      problems.push(`${line.name} changed price (now listed differently). Please re-add it.`);
    }
  }
  return { ok: problems.length === 0, problems };
}

const SEQ_KEY = "brewbean:order-seq/v1";
const SEQ_START = 104;

function nextSeq(): number {
  try {
    const raw = window.sessionStorage.getItem(SEQ_KEY);
    const seq = raw ? Number.parseInt(raw, 10) + 1 : SEQ_START;
    window.sessionStorage.setItem(SEQ_KEY, String(seq));
    return seq;
  } catch {
    return SEQ_START;
  }
}

/** Mock dining-session handle linking an order to a table (frontend only). */
export function mockSessionId(tableDisplay: string | null): string {
  return `SESSION-T${tableDisplay ?? "00"}`;
}

/** Build the mock Order object. Deterministic local counter — no collisions
    within a session, no randomness, no network. */
export function buildMockOrder(args: {
  lines: CartItem[];
  tableNumber: string | null;
  tableDisplay: string | null;
}): Order {
  const seq = nextSeq();
  const padded = String(seq).padStart(4, "0");
  const subtotal = cartSubtotal(args.lines);
  const tax = cartTax(subtotal);
  const now = new Date().toISOString();
  return {
    id: `ord-${padded}`,
    orderNumber: `ORD-${padded}`,
    sessionId: mockSessionId(args.tableDisplay),
    tableId: args.tableNumber ? `t-${args.tableNumber.padStart(2, "0")}` : "t-00",
    items: args.lines.map((l, i) => ({
      id: `oi-${padded}-${String(i + 1)}`,
      menuItemId: l.menuItemId,
      name: l.name,
      unitPrice: l.price,
      quantity: l.quantity,
      notes: l.specialInstructions || undefined,
      status: "placed" as const,
    })),
    status: "placed",
    paymentStatus: "unpaid",
    placedAt: now,
    updatedAt: now,
    subtotal,
    tax,
    total: subtotal + tax,
  };
}

export function findMenuItem(id: string): MenuItem | undefined {
  return findLiveItem(id);
}
