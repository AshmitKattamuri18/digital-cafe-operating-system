import * as React from 'react';
import { get, isApiError } from '../lib/api';

export interface AnalyticsOverview {
  range: { fromDate: string; toDate: string };
  revenue: number;
  successfulPayments: number;
  orders: {
    total: number;
    paidCount: number;
    byStatus: Record<string, number>;
  };
  averageOrderValue: number;
  averagePaidOrderValue: number;
  orderTotalSum: number;
  bills: {
    total: number;
    paid: number;
    byStatus: Record<string, number>;
  };
  expenses: number;
  expenseCount: number;
  netAfterRecordedExpenses: number;
  diningSessions: number;
  tables: {
    total: number;
    touchedInRange: number;
    coverage: number;
  };
}

export interface AnalyticsSales {
  range: { fromDate: string; toDate: string };
  definition: string;
  daily: Array<{
    date: string;
    revenue: number;
    paymentCount: number;
    orderCount: number;
    orderTotal: number;
    averageOrderValue: number;
  }>;
  totals: {
    revenue: number;
    paymentCount: number;
    orderCount: number;
    orderTotal: number;
    averageOrderValue: number;
  };
}

export interface AnalyticsExpenses {
  range: { fromDate: string; toDate: string };
  totals: {
    total: number;
    count: number;
    average: number;
  };
  categories: Array<{
    category: string;
    total: number;
    count: number;
    percentage: number;
  }>;
  daily: Array<{ date: string; total: number }>;
}

export interface AnalyticsOrders {
  range: { fromDate: string; toDate: string };
  total: number;
  orderSum: number;
  averageOrderValue: number;
  byStatus: Record<string, number>;
  daily: Array<{ date: string; orderCount: number; orderTotal: number }>;
}

export interface AnalyticsReport {
  range: { fromDate: string; toDate: string };
  revenue: number;
  successfulPayments: number;
  orders: {
    total: number;
    orderSum: number;
    averageOrderValue: number;
    byStatus: Record<string, number>;
  };
  bills: {
    total: number;
    paid: number;
    byStatus: Record<string, number>;
  };
  expenses: number;
  expenseCount: number;
  netAfterRecordedExpenses: number;
  diningSessions: number;
  tables: {
    total: number;
    touchedInRange: number;
    coverage: number;
  };
  topItems: Array<{
    menuItemId: number;
    name: string;
    isVeg: boolean | null;
    isAvailable: boolean;
    categoryId: number | null;
    categoryName: string;
    quantitySold: number;
    grossSales: number;
    averageUnitPrice: number;
    contributionPct: number;
  }>;
  topCategories: Array<{
    categoryId: number | null;
    categoryName: string;
    quantitySold: number;
    grossSales: number;
    distinctItems: number;
    contributionPct: number;
  }>;
  expenseBreakdown: Array<{
    category: string;
    total: number;
    count: number;
    percentage: number;
  }>;
  salesTotals: {
    revenue: number;
    paymentCount: number;
    orderCount: number;
    orderTotal: number;
    averageOrderValue: number;
  };
}

export function useOwnerAnalytics(fromDate: string, toDate: string): {
  overview: AnalyticsOverview | null;
  sales: AnalyticsSales | null;
  expenses: AnalyticsExpenses | null;
  orders: AnalyticsOrders | null;
  report: AnalyticsReport | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
} {
  const [overview, setOverview] = React.useState<AnalyticsOverview | null>(null);
  const [sales, setSales] = React.useState<AnalyticsSales | null>(null);
  const [expenses, setExpenses] = React.useState<AnalyticsExpenses | null>(null);
  const [orders, setOrders] = React.useState<AnalyticsOrders | null>(null);
  const [report, setReport] = React.useState<AnalyticsReport | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [cycle, setCycle] = React.useState(0);

  const fetchAll = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = { fromDate, toDate };
      const [ov, sl, ex, or, rp] = await Promise.all([
        get<{ data: AnalyticsOverview }>('/api/analytics/overview', params),
        get<{ data: AnalyticsSales }>('/api/analytics/sales', params),
        get<{ data: AnalyticsExpenses }>('/api/analytics/expenses', params),
        get<{ data: AnalyticsOrders }>('/api/analytics/orders', params),
        get<{ data: AnalyticsReport }>('/api/analytics/reports', params),
      ]);
      setOverview(ov.data);
      setSales(sl.data);
      setExpenses(ex.data);
      setOrders(or.data);
      setReport(rp.data);
    } catch (e) {
      setError(isApiError(e) ? e.message : 'Failed to load analytics.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, cycle]);

  React.useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const refetch = React.useCallback(() => {
    setCycle((c) => c + 1);
  }, []);

  return { overview, sales, expenses, orders, report, loading, error, refetch };
}
