/* Owner analytics types. Raw input reuses MenuItem/Order concepts; everything
   below is a derived view model computed by mockAnalyticsService. */

export type DateRangeKey = "today" | "yesterday" | "last7" | "last30" | "month";

/** One paid order line — the atomic mock transaction. */
export interface SaleLine {
  orderId: string;
  tableDisplay: string;
  menuItemId: string;
  itemName: string;
  categoryId: string;
  categoryName: string;
  unitPrice: number;
  quantity: number;
  /** Day bucket, local midnight ISO date (yyyy-mm-dd). */
  day: string;
  hour: number;
  timestamp: string;
  status: "paid" | "preparing" | "ready" | "served";
}

export interface RevenuePoint {
  label: string;
  day: string;
  revenue: number;
  orders: number;
  prevRevenue?: number;
  prevOrders?: number;
}

export interface TrendPoint {
  label: string;
  day: string;
  revenue: number;
  orders: number;
  prevRevenue: number | null;
  prevOrders: number | null;
}

export interface KPIValue {
  value: number;
  prevValue: number | null;
  /** Percent change vs previous period; null when not computable. */
  deltaPct: number | null;
}

export interface CategorySales {
  categoryId: string;
  categoryName: string;
  revenue: number;
  orders: number;
  sharePct: number;
}

export interface TopSellingItem {
  menuItemId: string;
  itemName: string;
  categoryName: string;
  quantity: number;
  revenue: number;
}

export interface PeakHour {
  hour: number;
  label: string;
  orders: number;
}

export interface TableUtilization {
  totalTables: number;
  occupiedNow: number;
  availableNow: number;
  utilizationPct: number;
  busiest: Array<{ tableDisplay: string; sharePct: number; revenue: number }>;
}

export interface StatusCount {
  status: string;
  count: number;
}

export interface RecentOrder {
  orderId: string;
  orderNumber: string;
  tableDisplay: string;
  itemCount: number;
  total: number;
  status: string;
  timestamp: string;
}

export interface ActivityEvent {
  id: string;
  kind: "served" | "paid" | "assistance" | "completed";
  message: string;
  timestamp: string;
}

export interface BusinessInsight {
  id: string;
  message: string;
}
