import type {
  ActivityEvent,
  BusinessInsight,
  CategorySales,
  DateRangeKey,
  KPIValue,
  PeakHour,
  RecentOrder,
  SaleLine,
  StatusCount,
  TableUtilization,
  TopSellingItem,
  TrendPoint,
} from "../types/analytics";
import { TOTAL_TABLES, saleLines } from "../data/analytics";

/* Central analytics layer. Every widget consumes these pure calculators over
   mock transactions — later the same function signatures back
   GET /analytics/* endpoints. Realized revenue = PAID lines only; pending,
   failed, cancelled and unpaid never count. */

export interface DateWindow {
  key: DateRangeKey;
  label: string;
  start: string;
  end: string;
  prevStart: string;
  prevEnd: string;
}

const DAY = 86_400_000;

function keyOf(d: Date): string {
  return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shift(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return keyOf(new Date(new Date(y, m - 1, d).getTime() + days * DAY));
}

export const RANGE_OPTIONS: Array<{ key: DateRangeKey; label: string }> = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "last7", label: "Last 7 days" },
  { key: "last30", label: "Last 30 days" },
  { key: "month", label: "This month" },
];

export function resolveRange(key: DateRangeKey, today: Date = new Date()): DateWindow {
  const t = keyOf(today);
  switch (key) {
    case "today":
      return { key, label: "Today", start: t, end: t, prevStart: shift(t, -1), prevEnd: shift(t, -1) };
    case "yesterday": {
      const y = shift(t, -1);
      return { key, label: "Yesterday", start: y, end: y, prevStart: shift(t, -2), prevEnd: shift(t, -2) };
    }
    case "last7":
      return {
        key,
        label: "Last 7 days",
        start: shift(t, -6),
        end: t,
        prevStart: shift(t, -13),
        prevEnd: shift(t, -7),
      };
    case "last30":
      return {
        key,
        label: "Last 30 days",
        start: shift(t, -29),
        end: t,
        prevStart: shift(t, -59),
        prevEnd: shift(t, -30),
      };
    case "month": {
      const first = keyOf(new Date(today.getFullYear(), today.getMonth(), 1));
      const prevFirst = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const prevLast = new Date(today.getFullYear(), today.getMonth(), 0);
      return { key, label: "This month", start: first, end: t, prevStart: keyOf(prevFirst), prevEnd: keyOf(prevLast) };
    }
  }
}

export function inWindow(lines: SaleLine[], start: string, end: string): SaleLine[] {
  return lines.filter((l) => l.day >= start && l.day <= end);
}

const paid = (lines: SaleLine[]): SaleLine[] => lines.filter((l) => l.status === "paid");
const lineRevenue = (l: SaleLine): number => l.unitPrice * l.quantity;
const revenueOf = (lines: SaleLine[]): number => paid(lines).reduce((n, l) => n + lineRevenue(l), 0);
const paidOrdersOf = (lines: SaleLine[]): Set<string> => new Set(paid(lines).map((l) => l.orderId));

/** Percent change; null when the baseline is missing/zero (renders "N/A"). */
export function deltaPct(current: number, previous: number | null): number | null {
  if (previous === null || previous === 0) return null;
  return ((current - previous) / previous) * 100;
}

function kpi(current: number, previous: number | null): KPIValue {
  return { value: current, prevValue: previous, deltaPct: deltaPct(current, previous) };
}

export interface KpiSet {
  revenue: KPIValue;
  orders: KPIValue;
  aov: KPIValue;
  completed: KPIValue;
  itemsSold: KPIValue;
}

export function getKpis(range: DateWindow): KpiSet {
  const cur = inWindow(saleLines, range.start, range.end);
  const prev = inWindow(saleLines, range.prevStart, range.prevEnd);
  const rev = revenueOf(cur);
  const prevRev = revenueOf(prev);
  const ord = paidOrdersOf(cur).size;
  const prevOrd = paidOrdersOf(prev).size;
  const aov = ord === 0 ? 0 : rev / ord;
  const prevAov = prevOrd === 0 ? 0 : prevRev / prevOrd;
  const items = paid(cur).reduce((n, l) => n + l.quantity, 0);
  const prevItems = paid(prev).reduce((n, l) => n + l.quantity, 0);
  return {
    revenue: kpi(rev, prevRev),
    orders: kpi(ord, prevOrd),
    aov: kpi(aov, prevOrd === 0 ? null : prevAov),
    completed: kpi(ord, prevOrd),
    itemsSold: kpi(items, prevItems),
  };
}

const SHORT_DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function eachDay(start: string, end: string): string[] {
  const out: string[] = [];
  let cur = start;
  while (cur <= end) {
    out.push(cur);
    cur = shift(cur, 1);
  }
  return out;
}

function dayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return `${SHORT_DAY[dt.getDay()]} ${String(d)}`;
}

export function getTrend(range: DateWindow): TrendPoint[] {
  const days = eachDay(range.start, range.end);
  const span = days.length;
  return days.map((day, i) => {
    const cur = saleLines.filter((l) => l.day === day);
    const prevDay = shift(range.prevStart, i % Math.max(1, span));
    const prev = saleLines.filter((l) => l.day === prevDay);
    return {
      label: dayLabel(day),
      day,
      revenue: revenueOf(cur),
      orders: paidOrdersOf(cur).size,
      prevRevenue: revenueOf(prev),
      prevOrders: paidOrdersOf(prev).size,
    };
  });
}

export function getCategorySales(range: DateWindow): CategorySales[] {
  const cur = paid(inWindow(saleLines, range.start, range.end));
  const total = cur.reduce((n, l) => n + lineRevenue(l), 0);
  const byCat = new Map<string, { name: string; revenue: number; orders: Set<string> }>();
  for (const l of cur) {
    const e = byCat.get(l.categoryId) ?? { name: l.categoryName, revenue: 0, orders: new Set<string>() };
    e.revenue += lineRevenue(l);
    e.orders.add(l.orderId);
    byCat.set(l.categoryId, e);
  }
  return [...byCat.entries()]
    .map(([categoryId, e]) => ({
      categoryId,
      categoryName: e.name,
      revenue: e.revenue,
      orders: e.orders.size,
      sharePct: total === 0 ? 0 : (e.revenue / total) * 100,
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

export function getTopItems(range: DateWindow, limit = 12): TopSellingItem[] {
  const cur = paid(inWindow(saleLines, range.start, range.end));
  const byItem = new Map<string, { name: string; cat: string; quantity: number; revenue: number }>();
  for (const l of cur) {
    const e = byItem.get(l.menuItemId) ?? { name: l.itemName, cat: l.categoryName, quantity: 0, revenue: 0 };
    e.quantity += l.quantity;
    e.revenue += lineRevenue(l);
    byItem.set(l.menuItemId, e);
  }
  return [...byItem.entries()]
    .map(([menuItemId, e]) => ({
      menuItemId,
      itemName: e.name,
      categoryName: e.cat,
      quantity: e.quantity,
      revenue: e.revenue,
    }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, limit);
}

function hourLabel(h: number): string {
  const ampm = h < 12 ? "AM" : "PM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${String(hr)} ${ampm}`;
}

export function getPeakHours(range: DateWindow): {
  hours: PeakHour[];
  peakHour: PeakHour | null;
  peakPeriod: string | null;
} {
  const cur = inWindow(saleLines, range.start, range.end);
  const byHour = new Map<number, Set<string>>();
  for (const l of cur) {
    const set = byHour.get(l.hour) ?? new Set<string>();
    set.add(l.orderId);
    byHour.set(l.hour, set);
  }
  const hours: PeakHour[] = [];
  for (let h = 8; h <= 22; h++) {
    hours.push({ hour: h, label: hourLabel(h), orders: byHour.get(h)?.size ?? 0 });
  }
  const peakHour = hours.reduce<PeakHour | null>(
    (best, h) => (best === null || h.orders > best.orders ? h : best),
    null,
  );
  let peakPeriod: string | null = null;
  if ((peakHour?.orders ?? 0) > 0) {
    let bestSum = -1;
    let bestStart = 8;
    for (let h = 8; h <= 20; h++) {
      const sum = hours.filter((x) => x.hour >= h && x.hour < h + 3).reduce((n, x) => n + x.orders, 0);
      if (sum > bestSum) {
        bestSum = sum;
        bestStart = h;
      }
    }
    peakPeriod = `${hourLabel(bestStart)} – ${hourLabel(bestStart + 3)}`;
  }
  return { hours, peakHour: peakHour?.orders ? peakHour : null, peakPeriod };
}

export function getTableUtilization(range: DateWindow, todayKey: string): TableUtilization {
  const todayLines = saleLines.filter((l) => l.day === todayKey);
  const occupiedNow = new Set(todayLines.map((l) => l.tableDisplay)).size;
  const days = eachDay(range.start, range.end);
  const avgDistinct =
    days.length === 0
      ? 0
      : days.reduce((n, d) => n + new Set(saleLines.filter((l) => l.day === d).map((l) => l.tableDisplay)).size, 0) /
        days.length;
  const cur = paid(inWindow(saleLines, range.start, range.end));
  const totalRev = cur.reduce((n, l) => n + lineRevenue(l), 0);
  const byTable = new Map<string, number>();
  for (const l of cur) byTable.set(l.tableDisplay, (byTable.get(l.tableDisplay) ?? 0) + lineRevenue(l));
  const busiest = [...byTable.entries()]
    .map(([tableDisplay, revenue]) => ({
      tableDisplay,
      revenue,
      sharePct: totalRev === 0 ? 0 : (revenue / totalRev) * 100,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 3);
  return {
    totalTables: TOTAL_TABLES,
    occupiedNow: Math.min(occupiedNow, TOTAL_TABLES),
    availableNow: Math.max(0, TOTAL_TABLES - Math.min(occupiedNow, TOTAL_TABLES)),
    utilizationPct: Math.round((avgDistinct / TOTAL_TABLES) * 100),
    busiest,
  };
}

const STATUS_LABELS = ["Order Placed", "Preparing", "Ready", "Served", "Completed"] as const;

/** Operational snapshot — always today's live queue, independent of range. */
export function getOrderStatusSummary(todayKey: string): StatusCount[] {
  const today = saleLines.filter((l) => l.day === todayKey);
  const orders = new Map<string, string>();
  for (const l of today) {
    const rank = l.status === "paid" ? 4 : l.status === "served" ? 3 : l.status === "ready" ? 2 : 1;
    const prev = orders.get(l.orderId);
    const prevRank =
      prev === "Completed" ? 4 : prev === "Served" ? 3 : prev === "Ready" ? 2 : prev === "Preparing" ? 1 : -1;
    if (rank > prevRank) orders.set(l.orderId, STATUS_LABELS[rank]);
  }
  return STATUS_LABELS.map((status) => ({
    status,
    count: [...orders.values()].filter((s) => s === status).length,
  }));
}

export function getRecentOrders(limit = 9): RecentOrder[] {
  const byOrder = new Map<string, { table: string; ts: string; status: string; items: number; total: number }>();
  for (const l of saleLines) {
    const e = byOrder.get(l.orderId) ?? {
      table: l.tableDisplay,
      ts: l.timestamp,
      status: l.status,
      items: 0,
      total: 0,
    };
    e.items += l.quantity;
    e.total += lineRevenue(l);
    if (l.timestamp > e.ts) {
      e.ts = l.timestamp;
      e.status = l.status;
    }
    byOrder.set(l.orderId, e);
  }
  return [...byOrder.entries()]
    .map(([orderId, e]) => ({
      orderId,
      orderNumber: `#${orderId.replace("ord-", "")}`,
      tableDisplay: e.table,
      itemCount: e.items,
      total: e.total,
      status: e.status === "paid" ? "Completed" : e.status[0].toUpperCase() + e.status.slice(1),
      timestamp: e.ts,
    }))
    .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
    .slice(0, limit);
}

export function getRecentActivity(limit = 8): ActivityEvent[] {
  const recent = getRecentOrders(6);
  const events: ActivityEvent[] = [];
  recent.forEach((o, i) => {
    if (o.status === "Completed") {
      events.push({
        id: `ev-paid-${o.orderId}`,
        kind: "paid",
        message: `Bill paid — Table ${o.tableDisplay} · ${o.orderNumber}`,
        timestamp: o.timestamp,
      });
      events.push({
        id: `ev-served-${o.orderId}`,
        kind: "served",
        message: `Order ${o.orderNumber} served — Table ${o.tableDisplay}`,
        timestamp: o.timestamp,
      });
    } else {
      events.push({
        id: `ev-live-${o.orderId}`,
        kind: "completed",
        message: `Order ${o.orderNumber} ${o.status.toLowerCase()} — Table ${o.tableDisplay}`,
        timestamp: o.timestamp,
      });
    }
    if (i === 1) {
      events.push({
        id: `ev-assist-${o.orderId}`,
        kind: "assistance",
        message: `Table ${o.tableDisplay} requested assistance`,
        timestamp: o.timestamp,
      });
    }
  });
  return events.sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, limit);
}

export function getBusinessInsights(range: DateWindow): BusinessInsight[] {
  const insights: BusinessInsight[] = [];
  const trend = getTrend(range);
  const total = trend.reduce((n, p) => n + p.revenue, 0);
  if (total === 0 || trend.length < 3) {
    return [{ id: "ins-empty", message: "Not enough data to generate insights for this period." }];
  }
  const avg = total / trend.length;
  const weekend = trend.filter((p) => p.label.startsWith("Sat") || p.label.startsWith("Sun"));
  if (weekend.length > 0) {
    const wAvg = weekend.reduce((n, p) => n + p.revenue, 0) / weekend.length;
    const lift = ((wAvg - avg) / avg) * 100;
    if (lift > 5)
      insights.push({
        id: "ins-weekend",
        message: `Weekends generate ${lift.toFixed(0)}% more revenue than the ${range.label.toLowerCase()} average.`,
      });
  }
  const cats = getCategorySales(range);
  if (cats.length > 0) {
    insights.push({
      id: "ins-cat",
      message: `${cats[0].categoryName} leads sales at ${cats[0].sharePct.toFixed(0)}% of period revenue.`,
    });
  }
  const peak = getPeakHours(range);
  if (peak.peakHour) {
    insights.push({
      id: "ins-peak",
      message: `${peak.peakHour.label} is the busiest order hour${peak.peakPeriod ? `; the ${peak.peakPeriod} window carries the day` : ""}.`,
    });
  }
  const util = getTableUtilization(range, range.end);
  if (util.busiest.length > 0) {
    insights.push({
      id: "ins-table",
      message: `Table ${util.busiest[0].tableDisplay} has the highest revenue share this period at ${util.busiest[0].sharePct.toFixed(1)}%.`,
    });
  }
  if (insights.length === 0) {
    insights.push({ id: "ins-empty", message: "Not enough data to generate insights for this period." });
  }
  return insights;
}
