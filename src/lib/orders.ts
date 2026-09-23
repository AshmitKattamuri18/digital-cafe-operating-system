import type { Order, OrderStatus } from "../types";
import { cartSubtotal, cartTax } from "./cart";
import { formatTime } from "./utils";

/* Customer-facing order-progress model. Five stages map onto the Phase 1
   OrderStatus type (placed → confirmed → preparing → ready → served).
   Timestamps are derived deterministically from placedAt — no randomness,
   no backend, stable across renders. */

export interface OrderStage {
  status: OrderStatus;
  label: string;
}

export const ORDER_STAGES: OrderStage[] = [
  { status: "placed", label: "Order Placed" },
  { status: "confirmed", label: "Kitchen Received" },
  { status: "preparing", label: "Preparing" },
  { status: "ready", label: "Ready" },
  { status: "served", label: "Served" },
];

export type BackendOrderStatus =
  | "ORDER_PLACED"
  | "KITCHEN_RECEIVED"
  | "PREPARING"
  | "READY"
  | "SERVED"
  | "PAID"
  | "ORDER_CANCELLED"
  | "ORDER_REFUNDED";

const BACKEND_TO_FRONTEND: Record<BackendOrderStatus, OrderStatus> = {
  ORDER_PLACED: "placed",
  KITCHEN_RECEIVED: "confirmed",
  PREPARING: "preparing",
  READY: "ready",
  SERVED: "served",
  PAID: "closed",
  ORDER_CANCELLED: "cancelled",
  ORDER_REFUNDED: "cancelled",
};

/** Convert a raw backend order status string to the customer-facing OrderStatus. */
export function normaliseOrderStatus(raw: string | null | undefined): OrderStatus {
  if (!raw) return "placed";
  return (BACKEND_TO_FRONTEND[raw as BackendOrderStatus] ?? "placed");
}

/** Whole minutes after placement each stage is mock-stamped at. */
const STAGE_OFFSET_MINS = [0, 2, 5, 14, 20];

export function stageIndex(status: OrderStatus): number {
  const i = ORDER_STAGES.findIndex((s) => s.status === status);
  return i === -1 ? 0 : i;
}

export function stageLabel(status: OrderStatus): string {
  return ORDER_STAGES[stageIndex(status)].label;
}

/** Deterministic per-stage timestamps derived from the order creation time. */
export function stageTimestamps(placedAt: string): Date[] {
  const base = new Date(placedAt).getTime();
  return STAGE_OFFSET_MINS.map((m) => new Date(base + m * 60_000));
}

const BACKEND_TO_FRONTEND_STAGE: Record<string, OrderStatus> = {
  ORDER_PLACED: "placed",
  KITCHEN_RECEIVED: "confirmed",
  PREPARING: "preparing",
  READY: "ready",
  SERVED: "served",
};

export function stageTimestampsFromHistory(
  statusHistory: Array<{ status: string; timestamp: string }>
): (Date | null)[] {
  const result: (Date | null)[] = [];
  for (const stage of ORDER_STAGES) {
    const backendStatus = Object.entries(BACKEND_TO_FRONTEND_STAGE).find(
      ([_, v]) => v === stage.status
    )?.[0];
    if (!backendStatus) {
      result.push(null);
      continue;
    }
    const entry = statusHistory.find(
      (h) => h.status === backendStatus
    );
    result.push(entry ? new Date(entry.timestamp) : null);
  }
  return result;
}

export function formatOrderTime(date: Date): string {
  return formatTime(date);
}

/** Whole minutes elapsed since the order entered its current stage. */
export function minsInStage(order: Order, now: number = Date.now()): number {
  // Prefer real backend timestamp for the current stage when available.
  if (order.statusHistory && order.statusHistory.length > 0) {
    const backendStatus = Object.entries(
      BACKEND_TO_FRONTEND_STAGE
    ).find(([, v]) => v === order.status)?.[0];
    if (backendStatus) {
      const entry = order.statusHistory.find(
        (h) => h.status === backendStatus
      );
      if (entry) {
        return Math.max(
          0,
          Math.round((now - new Date(entry.timestamp).getTime()) / 60_000)
        );
      }
    }
  }
  // Fallback to deterministic synthetic timestamps.
  const stamps = stageTimestamps(order.placedAt);
  const at = stamps[Math.min(stageIndex(order.status), stamps.length - 1)].getTime();
  return Math.max(0, Math.round((now - at) / 60_000));
}

export function sessionOrders(orders: Order[], sessionId: string): Order[] {
  return orders
    .filter((o) => o.sessionId === sessionId)
    .sort((a, b) => new Date(b.placedAt).getTime() - new Date(a.placedAt).getTime());
}

export interface SessionBill {
  orders: Order[];
  subtotal: number;
  tax: number;
  total: number;
}

/** Running bill = all UNPAID orders of the session, priced with the shared
    Phase 3 calculation utilities (no duplicated pricing logic). */
export function sessionBill(orders: Order[], sessionId: string): SessionBill {
  const unpaid = sessionOrders(orders, sessionId).filter((o) => o.paymentStatus !== "paid");
  const subtotal = cartSubtotal(
    unpaid.flatMap((o) => o.items.map((i) => ({ price: i.unitPrice, quantity: i.quantity }))),
  );
  const tax = cartTax(subtotal);
  return { orders: unpaid, subtotal, tax, total: subtotal + tax };
}
