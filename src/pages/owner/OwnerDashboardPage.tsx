import { useEffect, useMemo, useState } from "react";
import { ClipboardList, IndianRupee, Receipt, ShoppingBag, TriangleAlert, UtensilsCrossed } from "lucide-react";
import type { DateRangeKey } from "../../types/analytics";
import {
  getBusinessInsights,
  getCategorySales,
  getKpis,
  getOrderStatusSummary,
  getPeakHours,
  getRecentActivity,
  getRecentOrders,
  getTableUtilization,
  getTopItems,
  getTrend,
  resolveRange,
} from "../../services/mockAnalyticsService";
import { ChartCard } from "../../components/owner/ChartCard";
import { DateRangeSelect } from "../../components/owner/DateRangeSelect";
import { CategoryChart } from "../../components/owner/CategoryChart";
import { KpiCard } from "../../components/owner/KpiCard";
import {
  ActivityFeed,
  InsightsPanel,
  RecentOrdersTable,
  StatusOverviewGrid,
  TableUtilCard,
  TopItemsList,
} from "../../components/owner/DashboardSections";
import { OrdersChart } from "../../components/owner/OrdersChart";
import { PeakHoursChart } from "../../components/owner/PeakHoursChart";
import { RevenueChart } from "../../components/owner/RevenueChart";
import { formatDelta, formatINR, formatINR2, formatInt } from "../../components/owner/format";
import { ErrorState } from "../../components/ui/States";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";

/* Café overview: every widget derives from the same mock transactions and
   the single date-range control above them. */
export function OwnerDashboardPage() {
  const [rangeKey, setRangeKey] = useState<DateRangeKey>("last7");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [cycle, setCycle] = useState(0);

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
    const t = window.setTimeout(() => {
      try {
        resolveRange(rangeKey);
        setLoading(false);
      } catch {
        setLoadError(true);
        setLoading(false);
      }
    }, 550);
    return () => {
      window.clearTimeout(t);
    };
  }, [rangeKey, cycle]);

  const data = useMemo(() => {
    const range = resolveRange(rangeKey);
    const todayKey = range.end;
    return {
      range,
      kpis: getKpis(range),
      trend: getTrend(range),
      categories: getCategorySales(range),
      topItems: getTopItems(range),
      peak: getPeakHours(range),
      util: getTableUtilization(range, todayKey),
      statuses: getOrderStatusSummary(todayKey),
      recent: getRecentOrders(),
      activity: getRecentActivity(),
      insights: getBusinessInsights(range),
    };
    // `cycle` only re-runs the load effect for Retry; listed here so the retry
    // visibly recomputes instead of serving a stale closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeKey, cycle]);

  const revenueTotal = data.trend.reduce((n, p) => n + p.revenue, 0);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Café overview"
        subtitle="Brew & Bean performance — paid sales only, mock data."
        actions={<DateRangeSelect value={rangeKey} onChange={setRangeKey} />}
      />

      {loading ? (
        <LoadingState message="Crunching the numbers…" />
      ) : loadError ? (
        <ErrorState
          icon={TriangleAlert}
          title="Unable to load analytics"
          message="Something went wrong while preparing the overview."
          actionLabel="Retry"
          onRetry={() => {
            setCycle((c) => c + 1);
          }}
        />
      ) : (
        <>
          <section
            aria-label="Key performance indicators"
            className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5"
          >
            <KpiCard
              icon={IndianRupee}
              label="Total revenue"
              display={formatINR(data.kpis.revenue.value)}
              kpi={data.kpis.revenue}
              summary={`Total revenue ${formatINR(data.kpis.revenue.value)}, ${formatDelta(data.kpis.revenue.deltaPct)} versus previous period.`}
            />
            <KpiCard
              icon={Receipt}
              label="Total orders"
              display={formatInt(data.kpis.orders.value)}
              kpi={data.kpis.orders}
              summary={`Total orders ${formatInt(data.kpis.orders.value)}, ${formatDelta(data.kpis.orders.deltaPct)} versus previous period.`}
            />
            <KpiCard
              icon={ShoppingBag}
              label="Average order value"
              display={formatINR2(data.kpis.aov.value)}
              kpi={data.kpis.aov}
              summary={`Average order value ${formatINR2(data.kpis.aov.value)}, ${formatDelta(data.kpis.aov.deltaPct)} versus previous period.`}
            />
            <KpiCard
              icon={UtensilsCrossed}
              label="Completed orders"
              display={formatInt(data.kpis.completed.value)}
              kpi={data.kpis.completed}
              summary={`${formatInt(data.kpis.completed.value)} completed orders.`}
            />
            <KpiCard
              icon={ClipboardList}
              label="Items sold"
              display={formatInt(data.kpis.itemsSold.value)}
              kpi={data.kpis.itemsSold}
              summary={`${formatInt(data.kpis.itemsSold.value)} items sold.`}
            />
          </section>

          <ChartCard
            title="Revenue trend"
            subtitle={`${data.range.label} · realised (paid) sales`}
            empty={revenueTotal === 0}
            emptyTitle="No sales data for this period"
            summary={`Revenue ${formatINR(revenueTotal)} across ${String(data.trend.length)} days.`}
          >
            <RevenueChart data={data.trend} />
          </ChartCard>

          <div className="grid gap-5 xl:grid-cols-2">
            <ChartCard
              title="Orders trend"
              subtitle="Paid orders per day vs previous period"
              empty={data.trend.every((p) => p.orders === 0)}
              emptyTitle="No orders for this period"
            >
              <OrdersChart data={data.trend} />
            </ChartCard>
            <ChartCard title="Order status" subtitle="Today's live operational snapshot">
              <StatusOverviewGrid counts={data.statuses} />
              <p className="type-caption mt-3">Live queue, not period totals — the pass view owns real-time firing.</p>
            </ChartCard>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <ChartCard
              title="Sales by category"
              subtitle="Realised revenue share"
              empty={data.categories.length === 0}
              emptyTitle="No category data available"
            >
              <CategoryChart data={data.categories} />
            </ChartCard>
            <ChartCard title="Top selling items" subtitle="By quantity sold">
              <TopItemsList items={data.topItems} />
            </ChartCard>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <ChartCard
              title="Peak hours"
              subtitle={
                data.peak.peakHour
                  ? `Peak: ${data.peak.peakHour.label} · busiest window ${data.peak.peakPeriod ?? "—"}`
                  : "Order volume by hour"
              }
              empty={!data.peak.peakHour}
              emptyTitle="No orders for this period"
            >
              <PeakHoursChart data={data.peak.hours} peakHour={data.peak.peakHour} />
            </ChartCard>
            <ChartCard
              title="Table utilization"
              subtitle={`${String(data.util.totalTables)} tables · period average occupancy`}
            >
              <TableUtilCard util={data.util} />
            </ChartCard>
          </div>

          <div className="grid gap-5 xl:grid-cols-5">
            <div className="xl:col-span-3">
              <ChartCard
                title="Recent orders"
                subtitle="Latest across all tables"
                action={<span className="type-caption">Phase 9: full management</span>}
              >
                <RecentOrdersTable orders={data.recent} />
              </ChartCard>
            </div>
            <div className="xl:col-span-2">
              <ChartCard title="Recent activity" subtitle="Latest floor events">
                <ActivityFeed events={data.activity} />
              </ChartCard>
            </div>
          </div>

          <ChartCard title="Business insights" subtitle="Computed from this period's data">
            <InsightsPanel insights={data.insights} />
          </ChartCard>
        </>
      )}
    </div>
  );
}
