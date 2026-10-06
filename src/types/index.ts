/* Foundational domain types for the single-cafe operating system.
   Phase 1: shapes only — no backend, no logic. Later phases add cart,
   auth, session and realtime state on top of these. */

export interface Restaurant {
  id: string;
  name: string;
  tagline: string;
  address: string;
  phone: string;
  openingHours: string;
  currency: "INR";
  taxRatePct: number;
  /** GSTIN (Goods & Services Tax Identification Number) for billing. */
  GSTIN?: string;
}

export type TableStatus = "available" | "occupied" | "reserved" | "needs_cleanup";

export interface Table {
  id: string;
  number: string;
  seats: number;
  area: "indoor" | "patio" | "counter";
  status: TableStatus;
  currentSessionId?: string;
}

export interface MenuCategory {
  id: string;
  name: string;
  description?: string;
  sortOrder: number;
  imageUrl?: string;
  /** Inactive categories (and their items) leave the customer menu. */
  isActive?: boolean;
}

export type DietaryTag = "veg" | "non_veg" | "vegan" | "egg";

export interface MenuItem {
  id: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  dietary: DietaryTag;
  tags: string[];
  isAvailable: boolean;
  isBestseller?: boolean;
  prepTimeMins: number;
  /** Customer-facing imagery (Phase 2). */
  imageUrl?: string;
  /** Internal plate cost — part of the model, not shown prominently. */
  foodCost?: number;
  /** Customer-facing highlight badge. */
  badge?: string;
  /** Soft-delete flag: archived items stay in history but leave the menu. */
  archived?: boolean;
}

export type OrderStatus = "placed" | "confirmed" | "preparing" | "ready" | "served" | "billed" | "closed" | "cancelled";

export interface OrderItem {
  id: string;
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  notes?: string;
  status: OrderStatus;
}

export interface DiningSession {
  id: string;
  tableId: string;
  startedAt: string;
  endedAt?: string;
  guestCount: number;
  status: "active" | "closed";
}

export interface Order {
  id: string;
  /** Customer-facing mock order number, e.g. "ORD-0105". */
  orderNumber?: string;
  /** Phase 4: unpaid until Phase 5 final billing marks it paid. */
  paymentStatus?: "unpaid" | "paid";
  sessionId: string;
  tableId: string;
  tableDisplay?: string | null;
  items: OrderItem[];
  status: OrderStatus;
  placedAt: string;
  updatedAt: string;
  subtotal: number;
  gst?: number;
  tax: number;
  total: number;
  diningSessionId?: string;
  diningSession?: { id: string; status: string; startedAt: string } | null;
  queue?: string;
  tableNumber?: number;
  statusHistory?: Array<{ status: string; timestamp: string }>;
  specialRequests?: string;
  estPrepMins?: number | null;
  delayState?: unknown;
}

export type WaiterRequestType = "water" | "bill" | "assistance" | "cutlery" | "other";
export type WaiterRequestStatus = "open" | "acknowledged" | "resolved";

export interface WaiterRequest {
  id: string;
  tableId: string;
  sessionId: string;
  type: WaiterRequestType;
  note?: string;
  status: WaiterRequestStatus;
  createdAt: string;
}

export type PaymentMethod = "upi" | "card" | "cash";
export type PaymentStatus = "pending" | "completed" | "failed" | "refunded";

export interface Payment {
  id: string;
  billId: string;
  method: PaymentMethod;
  amount: number;
  status: PaymentStatus;
  reference?: string;
  paidAt?: string;
}

export interface Bill {
  id: string;
  sessionId: string;
  tableId: string;
  orderIds: string[];
  subtotal: number;
  tax: number;
  discount: number;
  total: number;
  status: "open" | "issued" | "paid";
  payments: Payment[];
}

export type ExpenseCategory =
  | "ingredients"
  | "dairy"
  | "beverages"
  | "staff"
  | "salaries"
  | "utilities"
  | "rent"
  | "maintenance"
  | "marketing"
  | "supplies"
  | "equipment"
  | "other";

export type ExpensePaymentMethod = "cash" | "upi" | "card" | "bank_transfer";

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  incurredOn: string;
  notes?: string;
  recordedBy: string;
  paymentMethod?: ExpensePaymentMethod;
  createdAt?: string;
}

export type UserRole = "owner" | "kitchen" | "waiter";

/* Phase 3 cart line. Price/name/image are snapshots at add-time so the cart
   can validate against later menu changes; lineTotal is always derived. */
export interface CartItem {
  lineId: string;
  menuItemId: string;
  name: string;
  imageUrl?: string;
  price: number;
  dietary: DietaryTag;
  prepTimeMins: number;
  quantity: number;
  specialInstructions: string;
}

export interface User {
  id: string;
  name: string;
  role: UserRole;
  pinLogin: boolean;
}

/* Phase 5 checkout + mock UPI payment. Deliberately separate from the
   Phase 1 Payment type (gateway-oriented) — this is the frontend checkout
   state machine a real provider will replace. */
export type CheckoutPaymentStatus = "idle" | "initiated" | "pending" | "successful" | "failed" | "cancelled";

export interface CheckoutPayment {
  billNumber: string;
  status: CheckoutPaymentStatus;
  method: "upi";
  /** Incremented per retry; the billNumber stays stable (idempotency-ready). */
  attempts: number;
  txnId?: string;
  updatedAt: string;
}

export interface FinalBillItem {
  orderId: string;
  orderNumber: string;
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  notes?: string;
  lineTotal: number;
}

/* Frozen review snapshot: the checkout/payment/receipt flow renders from
   this, never from live order state, so totals can't shift mid-payment. */
export interface FinalBill {
  billNumber: string;
  sessionId: string;
  tableId: string;
  tableDisplay: string;
  orderIds: string[];
  orderNumbers: string[];
  items: FinalBillItem[];
  subtotal: number;
  tax: number;
  total: number;
  generatedAt: string;
}

export interface PaidReceipt {
  bill: FinalBill;
  txnId: string;
  method: "upi";
  paidAt: string;
}
