import type { Expense } from "../types";
import type { DateRangeKey } from "../types/analytics";
import { saleLines } from "../data/analytics";
import {
  getCategorySales,
  getKpis,
  getTableUtilization,
  getTopItems,
  inWindow,
  resolveRange,
  type DateWindow,
} from "./mockAnalyticsService";
import { getLiveItems } from "./menuRegistry";
import { displayOf } from "./mockTableService";
import { tables } from "../data/tables";
import { cartSubtotal, cartTax, GST_RATE } from "../lib/cart";
import { marginAbs } from "../lib/pricing";

export { resolveRange };
export type { DateRangeKey, DateWindow };

/* Centralized reporting over the SAME mock streams the dashboard uses:
   paid analytics sale lines + the owner expense ledger + the live menu
   registry. Realized revenue = PAID lines only, matching the dashboard. */

export interface SalesDay {
  date: string;
  orders: number;
  revenue: number;
  gst: number;
  gross: number;
  paidBills: number;
  aov: number;
}

export interface SalesReport {
  range: DateWindow;
  days: SalesDay[];
  totalRevenue: number;
  totalGst: number;
  totalGross: number;
  totalOrders: number;
  paidBills: number;
  aov: number;
}

function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  let cur = start;
  while (cur <= end && out.length < 62) {
    out.push(cur);
    const [y, m, d] = cur.split("-").map(Number);
    const next = new Date(y, m - 1, d + 1);
    cur = `${String(next.getFullYear())}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
  }
  return out;
}

const paidOn = (day: string): string[] => {
  const ids = new Set<string>();
  for (const l of saleLines) if (l.day === day && l.status === "paid") ids.add(l.orderId);
  return [...ids];
};

/** Net/GST split uses the same GST math as customer checkout. Revenue is
   net (ex-GST) to match the dashboard; gross is what bills collected. */
function orderTotals(orderId: string): { net: number; gst: number; gross: number } {
  const lines = saleLines.filter((l) => l.orderId === orderId && l.status === "paid");
  const net = cartSubtotal(lines.map((l) => ({ price: l.unitPrice, quantity: l.quantity })));
  const gst = cartTax(net);
  return { net, gst, gross: net + gst };
}

export function getSalesReport(rangeKey: DateRangeKey): SalesReport {
  const range = resolveRange(rangeKey);
  const days: SalesDay[] = eachDay(range.start, range.end).map((date) => {
    const ids = paidOn(date);
    let net = 0;
    let gst = 0;
    for (const id of ids) {
      const t = orderTotals(id);
      net += t.net;
      gst += t.gst;
    }
    const gross = net + gst;
    return {
      date,
      orders: ids.length,
      revenue: net,
      gst,
      gross,
      paidBills: ids.length,
      aov: ids.length === 0 ? 0 : net / ids.length,
    };
  });
  const totalRevenue = days.reduce((n, d) => n + d.revenue, 0);
  const totalGst = days.reduce((n, d) => n + d.gst, 0);
  const totalGross = totalRevenue + totalGst;
  const totalOrders = days.reduce((n, d) => n + d.orders, 0);
  return {
    range,
    days,
    totalRevenue,
    totalGst,
    totalGross,
    totalOrders,
    paidBills: totalOrders,
    aov: totalOrders === 0 ? 0 : totalRevenue / totalOrders,
  };
}

export type ReportPaymentMethod = "upi" | "cash" | "card";

/** Deterministic settlement method per mock order (65/22/13 split). */
export function methodForOrder(orderId: string): ReportPaymentMethod {
  let h = 0;
  for (const c of orderId) h = (h * 31 + c.charCodeAt(0)) % 997;
  const r = h % 100;
  if (r < 65) return "upi";
  if (r < 87) return "cash";
  return "card";
}

export interface ReportOrder {
  orderNumber: string;
  date: string;
  time: string;
  table: string;
  amount: number;
  status: "Completed";
  method: ReportPaymentMethod;
}

function hashStr(s: string): number {
  let h = 7;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 100003;
  return h;
}

export function getOrdersReport(rangeKey: DateRangeKey): ReportOrder[] {
  const range = resolveRange(rangeKey);
  const ids = new Set<string>();
  for (const l of inWindow(saleLines, range.start, range.end)) {
    if (l.status === "paid") ids.add(l.orderId);
  }
  return [...ids]
    .map((id) => {
      const first = saleLines.find((l) => l.orderId === id);
      const day = first?.day ?? range.start;
      const time = first ? first.timestamp.slice(11, 16) : "--:--";
      return {
        orderNumber: `#${id.replace("ord-", "")}`,
        date: day,
        time,
        table: first ? `T-${first.tableDisplay}` : "—",
        amount: orderTotals(id).gross,
        status: "Completed" as const,
        method: methodForOrder(id),
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.orderNumber.localeCompare(b.orderNumber)));
}

export interface ProductRow {
  item: string;
  category: string;
  qty: number;
  revenue: number;
  foodCost: number | null;
  margin: number | null;
  top: boolean;
}

export function getProductReport(rangeKey: DateRangeKey): ProductRow[] {
  const range = resolveRange(rangeKey);
  const live = new Map(getLiveItems(true).map((m) => [m.id, m]));
  const rows: ProductRow[] = getTopItems(range, 500).map((t) => {
    const liveItem = live.get(t.menuItemId);
    const unitCost = liveItem?.foodCost;
    const foodCost = unitCost === undefined ? null : unitCost * t.quantity;
    return {
      item: t.itemName,
      category: t.categoryName,
      qty: t.quantity,
      revenue: t.revenue,
      foodCost,
      margin: foodCost === null ? null : marginAbs(t.revenue, foodCost),
      top: false,
    };
  });
  rows.sort((a, b) => b.revenue - a.revenue);
  rows.slice(0, 3).forEach((r) => {
    r.top = true;
  });
  return rows;
}

export interface CategoryRow {
  category: string;
  qty: number;
  revenue: number;
  share: number;
  avgItemValue: number;
}

export function getCategoryReport(rangeKey: DateRangeKey): CategoryRow[] {
  const range = resolveRange(rangeKey);
  const sales = getCategorySales(range);
  const qtyByCat = new Map<string, number>();
  for (const l of inWindow(saleLines, range.start, range.end)) {
    if (l.status !== "paid") continue;
    qtyByCat.set(l.categoryName, (qtyByCat.get(l.categoryName) ?? 0) + l.quantity);
  }
  return sales.map((c) => {
    const qty = qtyByCat.get(c.categoryName) ?? 0;
    return {
      category: c.categoryName,
      qty,
      revenue: c.revenue,
      share: c.sharePct,
      avgItemValue: qty === 0 ? 0 : c.revenue / qty,
    };
  });
}

export interface ExpenseSummary {
  total: number;
  rows: number;
  byCategory: Array<{ name: string; count: number; amount: number; share: number }>;
  trend: Array<{ label: string; amount: number }>;
}

export function summarizeExpenses(all: Expense[], rangeKey: DateRangeKey, category = "all"): ExpenseSummary {
  const range = resolveRange(rangeKey);
  const rows = all.filter(
    (e) => e.incurredOn >= range.start && e.incurredOn <= range.end && (category === "all" || e.category === category),
  );
  const total = rows.reduce((n, e) => n + e.amount, 0);
  const byCat = new Map<string, { count: number; amount: number }>();
  for (const e of rows) {
    const cur = byCat.get(e.category) ?? { count: 0, amount: 0 };
    cur.count += 1;
    cur.amount += e.amount;
    byCat.set(e.category, cur);
  }
  const byCategory = [...byCat.entries()]
    .map(([name, v]) => ({ name, ...v, share: total === 0 ? 0 : (v.amount / total) * 100 }))
    .sort((a, b) => b.amount - a.amount);
  const trend = eachDay(range.start, range.end)
    .slice(0, 31)
    .map((day) => ({
      label: day.slice(5),
      amount: rows.filter((e) => e.incurredOn === day).reduce((n, e) => n + e.amount, 0),
    }));
  return { total, rows: rows.length, byCategory, trend };
}

export interface PaymentBreakdown {
  method: ReportPaymentMethod;
  revenue: number;
  count: number;
  share: number;
}

export function getPaymentReport(rangeKey: DateRangeKey): {
  rows: PaymentBreakdown[];
  successful: number;
  total: number;
} {
  const range = resolveRange(rangeKey);
  const ids = new Set<string>();
  for (const l of inWindow(saleLines, range.start, range.end)) {
    if (l.status === "paid") ids.add(l.orderId);
  }
  const agg = new Map<ReportPaymentMethod, { revenue: number; count: number }>();
  for (const id of ids) {
    const m = methodForOrder(id);
    const cur = agg.get(m) ?? { revenue: 0, count: 0 };
    cur.revenue += orderTotals(id).gross;
    cur.count += 1;
    agg.set(m, cur);
  }
  const total = [...agg.values()].reduce((n, v) => n + v.revenue, 0);
  const order: ReportPaymentMethod[] = ["upi", "cash", "card"];
  const rows: PaymentBreakdown[] = [];
  for (const m of order) {
    const v = agg.get(m);
    if (!v) continue;
    rows.push({ method: m, revenue: v.revenue, count: v.count, share: total === 0 ? 0 : (v.revenue / total) * 100 });
  }
  return {
    rows,
    successful: ids.size,
    total,
  };
}

export interface TableRow {
  table: string;
  seats: number;
  orders: number;
  revenue: number;
  avgBill: number;
  utilization: number;
  activeDays: number;
  avgDurationMins: number;
}

export function getTableReport(rangeKey: DateRangeKey): { rows: TableRow[]; overallUtilization: number } {
  const range = resolveRange(rangeKey);
  const days = eachDay(range.start, range.end);
  const overallUtilization = getTableUtilization(range, range.end).utilizationPct;
  const agg = new Map<string, { orders: Set<string>; revenue: number; days: Set<string> }>();
  for (const l of inWindow(saleLines, range.start, range.end)) {
    if (l.status !== "paid") continue;
    const cur = agg.get(l.tableDisplay) ?? { orders: new Set<string>(), revenue: 0, days: new Set<string>() };
    cur.orders.add(l.orderId);
    cur.revenue += l.unitPrice * l.quantity;
    cur.days.add(l.day);
    agg.set(l.tableDisplay, cur);
  }
  const rows = tables
    .map((t) => {
      const display = displayOf(t.number);
      const v = agg.get(display);
      const orders = v?.orders.size ?? 0;
      const withGst = (v?.revenue ?? 0) * (1 + GST_RATE);
      const activeDays = v?.days.size ?? 0;
      return {
        table: t.number,
        seats: t.seats,
        orders,
        revenue: withGst,
        avgBill: orders === 0 ? 0 : withGst / orders,
        utilization: days.length === 0 ? 0 : Math.round((activeDays / days.length) * 100),
        activeDays,
        avgDurationMins: 25 + ((t.seats * 3 + hashStr(t.id)) % 30),
      };
    })
    .sort((a, b) => b.revenue - a.revenue);
  return { rows, overallUtilization };
}

export interface Pnl {
  revenue: number;
  expenses: number;
  profit: number;
}

/** Mock operating profit: settled revenue minus recorded expenses. */
export function getPnl(all: Expense[], rangeKey: DateRangeKey): Pnl {
  const range = resolveRange(rangeKey);
  const revenue = getKpis(range).revenue.value;
  const expenses = all
    .filter((e) => e.incurredOn >= range.start && e.incurredOn <= range.end)
    .reduce((n, e) => n + e.amount, 0);
  return { revenue, expenses, profit: revenue - expenses };
}

/** Frontend CSV export: clean headers, quoted fields, UTF-8 BOM for Excel. */
export function exportCsv(filename: string, columns: string[], rows: Array<Array<string | number>>): void {
  const esc = (v: string | number): string => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = [columns.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n");
  const csv = String.fromCharCode(0xfeff) + body;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}
