import * as React from "react";
import type { CartItem, CheckoutPayment, FinalBill, MenuItem, Order, OrderStatus, PaidReceipt } from "../types";
import { MAX_QTY_PER_LINE, findMenuItem, validateCart } from "../lib/cart";
import { ORDER_STAGES, stageIndex } from "../lib/orders";
import { buildFinalBill, nextBillNumber, transitionPayment, txnIdFor } from "../lib/checkout";
import { sessionBill } from "../lib/orders";
import { buildDemoSessionOrders } from "../data/sessionOrders";
import { useToast } from "../components/ui/Toast";
import { post, isApiError } from "../lib/api";

function canUseSessionStorage(): boolean {
  return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined";
}

/* Cart + dining-session order state (Context + useReducer, sessionStorage).
   Phase 4 adds the session order list with mock status progression on top of
   the Phase 3 cart — one order system, no parallel state. */

const CART_KEY = "brewbean:cart/v1";
const ORDERS_KEY = "brewbean:orders/v1";
const LAST_ORDER_KEY = "brewbean:last-order-id/v1";
const SEEDED_KEY = "brewbean:seeded-sessions/v1";
const CHECKOUT_KEY = "brewbean:checkout/v1";
const PAYMENT_KEY = "brewbean:payment/v1";
const RECEIPT_KEY = "brewbean:last-receipt/v1";
const COMPLETED_KEY = "brewbean:completed-sessions/v1";

interface CartState {
  lines: CartItem[];
  orders: Order[];
  lastOrderId: string | null;
  seededSessions: string[];
  checkout: FinalBill | null;
  payment: CheckoutPayment | null;
  lastPaid: PaidReceipt | null;
  completedSessions: string[];
}

type CartAction =
  | { type: "add"; item: MenuItem; quantity: number; instructions: string }
  | { type: "increment"; lineId: string }
  | { type: "decrement"; lineId: string }
  | { type: "remove"; lineId: string }
  | { type: "setInstructions"; lineId: string; instructions: string }
  | { type: "clear" }
  | { type: "ordered"; order: Order }
  | { type: "dismissOrder" }
  | { type: "seedSession"; sessionId: string; tableId: string }
  | { type: "advanceStatus"; orderId: string }
  | { type: "setCheckout"; snapshot: FinalBill }
  | { type: "clearCheckout" }
  | { type: "setPayment"; payment: CheckoutPayment }
  | { type: "clearPayment" }
  | { type: "markOrdersPaid"; orderIds: string[] }
  | { type: "completeSession"; sessionId: string; receipt: PaidReceipt };

const lineIdFor = (menuItemId: string, instructions: string): string =>
  `${menuItemId}__${instructions.trim().toLowerCase()}`;

function read<T>(key: string, fallback: T): T {
  if (!canUseSessionStorage()) return fallback;
  try {
    const raw = window.sessionStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function reducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case "add": {
      const instructions = action.instructions.trim().slice(0, 200);
      const lineId = lineIdFor(action.item.id, instructions);
      const existing = state.lines.find((l) => l.lineId === lineId);
      if (existing) {
        return {
          ...state,
          lines: state.lines.map((l) =>
            l.lineId === lineId ? { ...l, quantity: Math.min(l.quantity + action.quantity, MAX_QTY_PER_LINE) } : l,
          ),
        };
      }
      const line: CartItem = {
        lineId,
        menuItemId: action.item.id,
        name: action.item.name,
        imageUrl: action.item.imageUrl,
        price: action.item.price,
        dietary: action.item.dietary,
        prepTimeMins: action.item.prepTimeMins,
        quantity: Math.min(Math.max(action.quantity, 1), MAX_QTY_PER_LINE),
        specialInstructions: instructions,
      };
      return { ...state, lines: [...state.lines, line] };
    }
    case "increment":
      return {
        ...state,
        lines: state.lines.map((l) =>
          l.lineId === action.lineId ? { ...l, quantity: Math.min(l.quantity + 1, MAX_QTY_PER_LINE) } : l,
        ),
      };
    case "decrement":
      return {
        ...state,
        lines: state.lines.map((l) =>
          l.lineId === action.lineId ? { ...l, quantity: Math.max(l.quantity - 1, 1) } : l,
        ),
      };
    case "remove":
      return { ...state, lines: state.lines.filter((l) => l.lineId !== action.lineId) };
    case "setInstructions": {
      const instructions = action.instructions.slice(0, 200);
      return {
        ...state,
        lines: state.lines.map((l) => (l.lineId === action.lineId ? { ...l, specialInstructions: instructions } : l)),
      };
    }
    case "clear":
      return { ...state, lines: [] };
    case "ordered":
      return { ...state, lines: [], orders: [...state.orders, action.order], lastOrderId: action.order.id };
    case "dismissOrder":
      return { ...state, lastOrderId: null };
    case "seedSession": {
      if (state.seededSessions.includes(action.sessionId)) return state;
      const existingIds = new Set(state.orders.map((o) => o.id));
      const fresh = buildDemoSessionOrders(action.sessionId, action.tableId).filter((o) => !existingIds.has(o.id));
      return {
        ...state,
        orders: [...state.orders, ...fresh],
        seededSessions: [...state.seededSessions, action.sessionId],
      };
    }
    case "advanceStatus": {
      return {
        ...state,
        orders: state.orders.map((o) => {
          if (o.id !== action.orderId) return o;
          const next = Math.min(stageIndex(o.status) + 1, ORDER_STAGES.length - 1);
          const status = ORDER_STAGES[next].status;
          if (status === o.status) return o;
          return { ...o, status, updatedAt: new Date().toISOString() };
        }),
      };
    }
    case "setCheckout":
      return { ...state, checkout: action.snapshot };
    case "clearCheckout":
      return { ...state, checkout: null };
    case "setPayment":
      return { ...state, payment: action.payment };
    case "clearPayment":
      return { ...state, payment: null };
    case "markOrdersPaid": {
      const ids = new Set(action.orderIds);
      return {
        ...state,
        orders: state.orders.map((o) => (ids.has(o.id) ? { ...o, paymentStatus: "paid" as const } : o)),
      };
    }
    case "completeSession":
      return {
        ...state,
        checkout: null,
        payment: null,
        lastPaid: action.receipt,
        completedSessions: state.completedSessions.includes(action.sessionId)
          ? state.completedSessions
          : [...state.completedSessions, action.sessionId],
      };
  }
}

function loadInitial(): CartState {
  const lines = read<CartItem[]>(CART_KEY, []).filter(
    (l) => typeof l.quantity === "number" && l.quantity >= 1 && typeof l.price === "number",
  );
  const pruned = lines.filter((l) => findMenuItem(l.menuItemId));
  return {
    lines: pruned,
    orders: read<Order[]>(ORDERS_KEY, []),
    lastOrderId: read<string | null>(LAST_ORDER_KEY, null),
    seededSessions: read<string[]>(SEEDED_KEY, []),
    checkout: read<FinalBill | null>(CHECKOUT_KEY, null),
    payment: read<CheckoutPayment | null>(PAYMENT_KEY, null),
    lastPaid: read<PaidReceipt | null>(RECEIPT_KEY, null),
    completedSessions: read<string[]>(COMPLETED_KEY, []),
  };
}

interface PlaceOrderArgs {
  sessionToken: string;
  tableNumber: string | null;
  tableDisplay: string | null;
}

export type PlaceOrderResult = { ok: true; order: Order } | { ok: false; problems: string[] };

interface CartContextValue {
  lines: CartItem[];
  orders: Order[];
  /** Most recently placed order (cart confirmation view). */
  lastOrder: Order | null;
  ordersForSession: (sessionId: string) => Order[];
  addItem: (item: MenuItem, quantity: number, instructions: string) => void;
  increment: (lineId: string) => void;
  decrement: (lineId: string) => void;
  removeLine: (lineId: string) => void;
  setInstructions: (lineId: string, instructions: string) => void;
  clearCart: () => void;
  placeOrder: (args: PlaceOrderArgs & { liveMenuItems?: MenuItem[] }) => Promise<PlaceOrderResult>;
  dismissOrder: () => void;
  ensureDemoSession: (sessionId: string, tableId: string) => void;
  /** Demo-only: step an order one stage forward. Labeled as simulated in UI. */
  advanceOrderStatus: (orderId: string) => void;
  checkout: FinalBill | null;
  payment: CheckoutPayment | null;
  lastPaid: PaidReceipt | null;
  isSessionCompleted: (sessionId: string) => boolean;
  /** Create (or refresh items of) the frozen final-bill snapshot. */
  ensureCheckout: (sessionId: string, tableId: string, tableDisplay: string) => void;
  beginPayment: () => void;
  /** "I have paid" — moves initiated → pending (mock verification starts). */
  confirmPaidIntent: () => void;
  resolvePayment: (outcome: "successful" | "failed") => void;
  cancelPayment: () => void;
  retryPayment: () => void;
}

const CartContext = React.createContext<CartContextValue | null>(null);

export function useCart(): CartContextValue {
  const ctx = React.useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}

function persist(key: string, value: unknown): void {
  if (!canUseSessionStorage()) return;
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable — state still works in memory
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = React.useReducer(reducer, undefined, loadInitial);
  const { notify } = useToast();

  React.useEffect(() => {
    persist(CART_KEY, state.lines);
  }, [state.lines]);
  React.useEffect(() => {
    persist(ORDERS_KEY, state.orders);
  }, [state.orders]);
  React.useEffect(() => {
    if (canUseSessionStorage()) {
      try {
        if (state.lastOrderId) window.sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(state.lastOrderId));
        else window.sessionStorage.removeItem(LAST_ORDER_KEY);
      } catch {
        // ignore
      }
    }
  }, [state.lastOrderId]);
  React.useEffect(() => {
    persist(SEEDED_KEY, state.seededSessions);
  }, [state.seededSessions]);
  React.useEffect(() => {
    persist(CHECKOUT_KEY, state.checkout);
  }, [state.checkout]);
  React.useEffect(() => {
    persist(PAYMENT_KEY, state.payment);
  }, [state.payment]);
  React.useEffect(() => {
    persist(RECEIPT_KEY, state.lastPaid);
  }, [state.lastPaid]);
  React.useEffect(() => {
    persist(COMPLETED_KEY, state.completedSessions);
  }, [state.completedSessions]);

  const value = React.useMemo<CartContextValue>(() => {
    const lastOrder = state.orders.find((o) => o.id === state.lastOrderId) ?? null;
    return {
      lines: state.lines,
      orders: state.orders,
      lastOrder,
      ordersForSession: (sessionId) =>
        state.orders
          .filter((o) => o.sessionId === sessionId)
          .sort((a, b) => new Date(b.placedAt).getTime() - new Date(a.placedAt).getTime()),
      addItem: (item, quantity, instructions) => {
        if (!item.isAvailable) {
          notify("warning", `${item.name} is sold out`, "It can't be added right now.");
          return;
        }
        dispatch({ type: "add", item, quantity, instructions });
        notify("success", "Added to cart", `${String(quantity)} × ${item.name}`);
      },
      increment: (lineId) => {
        dispatch({ type: "increment", lineId });
      },
      decrement: (lineId) => {
        dispatch({ type: "decrement", lineId });
      },
      removeLine: (lineId) => {
        dispatch({ type: "remove", lineId });
      },
      setInstructions: (lineId, instructions) => {
        dispatch({ type: "setInstructions", lineId, instructions });
      },
      clearCart: () => {
        dispatch({ type: "clear" });
      },
      placeOrder: async (args: PlaceOrderArgs & { liveMenuItems?: MenuItem[] }) => {
        const validation = validateCart(state.lines, args.liveMenuItems);
        if (!validation.ok) {
          notify("error", "Can't place this order", validation.problems[0]);
          return { ok: false, problems: validation.problems };
        }
        try {
          interface PlacedOrderPayload {
            success: boolean;
            message: string;
            order: {
              id: string;
              orderNumber: string;
              status: string;
              tableId: string;
              diningSessionId: string;
              items: Array<{
                id: string;
                menuItemId: string;
                name: string;
                unitPrice: number;
                quantity: number;
                notes: string | null;
              }>;
              subtotal: number;
              gst: number;
              total: number;
              createdAt: string;
              updatedAt: string;
              specialRequests?: string;
              estPrepMins?: number;
              delayState?: { delayMinutes: number; delayedUntil: string | null; status: string };
            };
          }
          function normaliseStatus(raw: string): OrderStatus {
            if (raw.startsWith("ORDER_PLACED")) return "placed";
            if (raw.startsWith("ORDER_CONFIRMED")) return "confirmed";
            if (raw.startsWith("ORDER_PREPARING") || raw.startsWith("ORDER_PREP")) return "preparing";
            if (raw.startsWith("ORDER_READY")) return "ready";
            if (raw.startsWith("ORDER_COMPLETED")) return "served";
            if (raw.startsWith("ORDER_CANCELLED")) return "cancelled";
            if (raw.startsWith("ORDER_REFUNDED")) return "cancelled";
            if (raw.startsWith("ORDER_BILLED")) return "billed";
            if (raw.startsWith("ORDER_CLOSED")) return "closed";
            return "placed";
          }
          const payload: PlacedOrderPayload = await post<PlacedOrderPayload>("/api/customer/orders", {
            sessionToken: args.sessionToken,
            items: state.lines.map((l) => ({
              menuItemId: l.menuItemId,
              quantity: l.quantity,
              notes: l.specialInstructions || undefined,
            })),
          });
          if (!payload.success || !payload.order) {
            notify("error", "Order failed", payload.message || "Unknown error");
            return { ok: false, problems: [payload.message || "Order creation failed"] };
          }
          const order: Order = {
            id: payload.order.id,
            orderNumber: payload.order.orderNumber,
            sessionId: args.sessionToken,
            tableId: payload.order.tableId,
            tableDisplay: args.tableDisplay,
            items: payload.order.items.map((item) => ({
              id: item.id,
              menuItemId: item.menuItemId,
              name: item.name || state.lines.find((line) => line.menuItemId === item.menuItemId)?.name || 'Unknown item',
              unitPrice: item.unitPrice,
              quantity: item.quantity,
              notes: item.notes || "",
              status: "placed" as OrderStatus,
            })),
            status: normaliseStatus(payload.order.status) as OrderStatus,
            placedAt: payload.order.createdAt,
            updatedAt: payload.order.updatedAt,
            subtotal: payload.order.subtotal,
            gst: payload.order.gst,
            tax: payload.order.gst,
            total: payload.order.total,
            specialRequests: payload.order.specialRequests || "",
            estPrepMins: payload.order.estPrepMins ?? null,
            delayState: payload.order.delayState
              ? { delayMinutes: payload.order.delayState.delayMinutes, delayedUntil: payload.order.delayState.delayedUntil, status: payload.order.delayState.status }
              : undefined,
            queue: "normal",
            diningSessionId: payload.order.diningSessionId,
          };
          dispatch({ type: "ordered", order });
          return { ok: true, order };
        } catch (err) {
          if (isApiError(err)) {
            notify("error", "Order failed", err.message || "Network error");
            return { ok: false, problems: [err.message || "Network error"] };
          }
          notify("error", "Order failed", "An unexpected error occurred");
          return { ok: false, problems: ["An unexpected error occurred"] };
        }
      },
      dismissOrder: () => {
        dispatch({ type: "dismissOrder" });
      },
      ensureDemoSession: (sessionId, tableId) => {
        dispatch({ type: "seedSession", sessionId, tableId });
      },
      advanceOrderStatus: (orderId) => {
        const order = state.orders.find((o) => o.id === orderId);
        if (!order) return;
        const next = Math.min(stageIndex(order.status) + 1, ORDER_STAGES.length - 1);
        if (ORDER_STAGES[next].status === order.status) {
          notify("info", "Already served", "This order completed its journey.");
          return;
        }
        dispatch({ type: "advanceStatus", orderId });
        notify("info", `Demo: ${ORDER_STAGES[next].label}`, "Simulated kitchen step — no real kitchen involved.");
      },
      checkout: state.checkout,
      payment: state.payment,
      lastPaid: state.lastPaid,
      isSessionCompleted: (sessionId) => state.completedSessions.includes(sessionId),
      ensureCheckout: (sessionId, tableId, tableDisplay) => {
        if (state.payment && (state.payment.status === "initiated" || state.payment.status === "pending")) return;
        const bill = sessionBill(state.orders, sessionId);
        if (bill.orders.length === 0) return;
        const ids = bill.orders.map((o) => o.id);
        const same =
          state.checkout &&
          state.checkout.sessionId === sessionId &&
          state.checkout.orderIds.length === ids.length &&
          state.checkout.orderIds.every((id) => ids.includes(id));
        if (same) return;
        const billNumber =
          state.checkout && state.checkout.sessionId === sessionId ? state.checkout.billNumber : nextBillNumber();
        dispatch({
          type: "setCheckout",
          snapshot: buildFinalBill({ billNumber, sessionId, tableId, tableDisplay, orders: state.orders }),
        });
      },
      beginPayment: () => {
        if (!state.checkout) return;
        const next = transitionPayment(state.payment, { type: "begin", billNumber: state.checkout.billNumber });
        if (!next || next === state.payment) {
          notify("warning", "Payment already in progress", "Duplicate payment blocked — check the current status.");
          return;
        }
        dispatch({ type: "setPayment", payment: next });
      },
      confirmPaidIntent: () => {
        const next = transitionPayment(state.payment, { type: "confirm" });
        if (!next || next === state.payment) return;
        dispatch({ type: "setPayment", payment: next });
      },
      resolvePayment: (outcome) => {
        const next = transitionPayment(
          state.payment,
          outcome === "successful" ? { type: "succeed" } : { type: "fail" },
        );
        if (!next || next === state.payment || !state.checkout) return;
        if (outcome === "failed") {
          dispatch({ type: "setPayment", payment: next });
          notify("error", "Payment failed", "No money moved — your bill is still unpaid.");
          return;
        }
        const paidAt = new Date().toISOString();
        const txnId = txnIdFor(state.checkout.billNumber, paidAt);
        const receipt: PaidReceipt = { bill: state.checkout, txnId, method: "upi", paidAt };
        dispatch({ type: "markOrdersPaid", orderIds: state.checkout.orderIds });
        dispatch({ type: "completeSession", sessionId: state.checkout.sessionId, receipt });
        notify("success", "Payment successful", `${state.checkout.billNumber} is paid.`);
      },
      cancelPayment: () => {
        const next = transitionPayment(state.payment, { type: "cancel" });
        if (!next || next === state.payment) return;
        dispatch({ type: "setPayment", payment: next });
        notify("info", "Payment cancelled", "No payment was completed — your bill remains unpaid.");
      },
      retryPayment: () => {
        const next = transitionPayment(state.payment, { type: "retry" });
        if (!next || next === state.payment) return;
        dispatch({ type: "setPayment", payment: next });
      },
    };
  }, [state, notify]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
