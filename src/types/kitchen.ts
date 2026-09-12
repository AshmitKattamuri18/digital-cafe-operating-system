import type { Order, WaiterRequest } from "./index";

/* Kitchen-scope types. Fulfillment state reuses the shared Order model —
   this file only adds kitchen operational wrappers (one order model overall). */

export interface KitchenStaff {
  name: string;
  email: string;
  loginAt: string;
}

export type KitchenQueue = "all" | "new" | "preparing" | "ready" | "served" | "delayed";

export type DelayState = "ok" | "approaching" | "delayed";

export interface KitchenTicket {
  order: Order;
  /** Zero-padded display table, e.g. "05". Matches customer table context. */
  tableDisplay: string;
  /** Slowest plate + buffer, minutes. */
  estPrepMins: number;
  /** When START PREPARING was pressed; drives the live timer. */
  prepStartedAt: string | null;
  /** Seed demo data vs an order a real customer just placed. */
  source: "seed" | "customer";
  /** Fresh arrivals highlight until acknowledged by action or timeout. */
  fresh?: boolean;
}

/* ---------- Phase 7: floor operations ---------- */

/** Operational table lifecycle (distinct from per-order fulfillment status). */
export type FloorTableStatus =
  | "available"
  | "occupied"
  | "ordering"
  | "preparing"
  | "ready"
  | "bill_requested"
  | "payment_pending"
  | "completed"
  | "reserved"
  | "needs_cleanup";

/** Waiter/staff request with ops metadata. Base stays the shared type. */
export interface StaffRequest extends WaiterRequest {
  priority: "normal" | "high";
  acknowledgedAt?: string;
  resolvedAt?: string;
}

export type TablePaymentState = "unpaid" | "pending" | "paid" | null;

/** One table's full operational rollup for the floor grid + detail sheet. */
export interface TableRollup {
  tableId: string;
  display: string;
  seats: number;
  area: string;
  sessionId: string | null;
  opStatus: FloorTableStatus;
  activeTickets: KitchenTicket[];
  activeCount: number;
  servedCount: number;
  subtotal: number;
  tax: number;
  total: number;
  occupiedSince: string | null;
  latestOrderNumber: string | null;
  payment: TablePaymentState;
  billRequested: { acknowledged: boolean; requestId: string } | null;
  attention: string[];
  openRequestCount: number;
}
