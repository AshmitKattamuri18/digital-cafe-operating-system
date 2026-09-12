import type { CheckoutPayment, FinalBill, Order } from "../types";
import { sessionBill } from "./orders";

/* Final-bill snapshot + mock references. Bill numbers and transaction IDs
   are deterministic per session flow and stored in state — never regenerated
   per render. */

const BILL_SEQ_KEY = "brewbean:bill-seq/v1";
const BILL_SEQ_START = 124;

function nextBillSeq(): number {
  try {
    const raw = window.sessionStorage.getItem(BILL_SEQ_KEY);
    const seq = raw ? Number.parseInt(raw, 10) + 1 : BILL_SEQ_START;
    window.sessionStorage.setItem(BILL_SEQ_KEY, String(seq));
    return seq;
  } catch {
    return BILL_SEQ_START;
  }
}

export function nextBillNumber(): string {
  return `B2026-${String(nextBillSeq()).padStart(5, "0")}`;
}

/** Freeze the current unpaid session orders into a review snapshot. */
export function buildFinalBill(args: {
  billNumber: string;
  sessionId: string;
  tableId: string;
  tableDisplay: string;
  orders: Order[];
}): FinalBill {
  const bill = sessionBill(args.orders, args.sessionId);
  return {
    billNumber: args.billNumber,
    sessionId: args.sessionId,
    tableId: args.tableId,
    tableDisplay: args.tableDisplay,
    orderIds: bill.orders.map((o) => o.id),
    orderNumbers: bill.orders.map((o) => o.orderNumber ?? o.id),
    items: bill.orders.flatMap((o) =>
      o.items.map((i) => ({
        orderId: o.id,
        orderNumber: o.orderNumber ?? o.id,
        menuItemId: i.menuItemId,
        name: i.name,
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        notes: i.notes,
        lineTotal: i.unitPrice * i.quantity,
      })),
    ),
    subtotal: bill.subtotal,
    tax: bill.tax,
    total: bill.total,
    generatedAt: new Date().toISOString(),
  };
}

/** Recompute live totals for the snapshot's order set (staleness check). */
export function liveTotalsFor(orders: Order[], sessionId: string): { subtotal: number; tax: number; total: number } {
  const bill = sessionBill(orders, sessionId);
  return { subtotal: bill.subtotal, tax: bill.tax, total: bill.total };
}

/** Stable mock UPI transaction reference, derived once at success time. */
export function txnIdFor(billNumber: string, paidAt: string): string {
  const suffix = billNumber.split("-").pop() ?? "00000";
  const d = new Date(paidAt);
  const ymd = `${String(d.getFullYear())}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  return `UPI-TXN-${ymd}-${suffix}`;
}

export type PaymentEvent =
  | { type: "begin"; billNumber: string }
  | { type: "confirm" }
  | { type: "succeed" }
  | { type: "fail" }
  | { type: "cancel" }
  | { type: "retry" };

/* Pure payment state machine. Blocked transitions return the input unchanged
   (the store surfaces a toast); a real gateway replaces these calls with
   async verification while keeping the same states. */
export function transitionPayment(payment: CheckoutPayment | null, event: PaymentEvent): CheckoutPayment | null {
  const stamp = () => new Date().toISOString();
  switch (event.type) {
    case "begin":
      if (payment && (payment.status === "pending" || payment.status === "successful")) return payment;
      return {
        billNumber: event.billNumber,
        status: "initiated",
        method: "upi",
        attempts: payment?.attempts ?? 0,
        updatedAt: stamp(),
      };
    case "confirm":
      if (!payment || payment.status !== "initiated") return payment;
      return { ...payment, status: "pending", updatedAt: stamp() };
    case "succeed":
      if (!payment || payment.status !== "pending") return payment;
      return { ...payment, status: "successful", updatedAt: stamp() };
    case "fail":
      if (!payment || payment.status !== "pending") return payment;
      return { ...payment, status: "failed", updatedAt: stamp() };
    case "cancel":
      if (!payment || (payment.status !== "initiated" && payment.status !== "pending")) return payment;
      return { ...payment, status: "cancelled", updatedAt: stamp() };
    case "retry":
      if (!payment || (payment.status !== "failed" && payment.status !== "cancelled")) return payment;
      return { ...payment, status: "idle", attempts: payment.attempts + 1, updatedAt: stamp() };
  }
}
