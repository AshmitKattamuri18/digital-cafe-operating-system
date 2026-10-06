import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, FileBarChart, Printer } from "lucide-react";
import { useOwnerAnalytics } from "../../hooks/useOwnerAnalytics";
import { formatINR } from "../../lib/utils";
import { AXIS_TICK, CARAMEL, ChartTooltip, ESPRESSO, GRID_STROKE } from "../../components/owner/ChartTooltip";
import { ChartCard } from "../../components/owner/ChartCard";
import { DateRangeSelect } from "../../components/owner/DateRangeSelect";
import { formatINRCompact, formatInt } from "../../components/owner/format";
import { Button } from "../../components/ui/Button";
import { Card, CardContent } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/States";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Select } from "../../components/ui/Select";
import { restaurant } from "../../data/restaurant";

type ReportTab = "sales" | "orders" | "products" | "categories" | "expenses" | "payments" | "tables";

const TABS: Array<{ id: ReportTab; label: string }> = [
  { id: "sales", label: "Sales" },
  { id: "orders", label: "Orders" },
  { id: "products", label: "Products" },
  { id: "categories", label: "Categories" },
  { id: "expenses", label: "Expenses" },
  { id: "payments", label: "Payments" },
  { id: "tables", label: "Tables" },
];

export function OwnerReportsPage() {
  const now = new Date();
  const defaultTo = now.toISOString().slice(0, 10);
  const defaultFrom = new Date(now.getTime() - 29 * 86400000).toISOString().slice(0, 10);
  const [fromDate, setFromDate] = useState(defaultFrom);
  const [toDate, setToDate] = useState(defaultTo);
  const [tab, setTab] = useState<ReportTab>("sales");
  const [rangeKey, setRangeKey] = useState<string>("last30");

  const { overview, sales, expenses: analyticsExpenses, orders: analyticsOrders, report, loading, error, refetch } =
    useOwnerAnalytics(fromDate, toDate);

  const rangeLabel = `${fromDate} → ${toDate}`;
  const tabLabel = TABS.find((t) => t.id === tab)?.label ?? "Report";

  useEffect(() => {
    const now = new Date();
    let from = defaultFrom;
    let to = defaultTo;
    switch (rangeKey) {
      case "today":
        from = to = now.toISOString().slice(0, 10);
        break;
      case "yesterday":
        const y = new Date(now.getTime() - 86400000);
        from = to = y.toISOString().slice(0, 10);
        break;
      case "last7":
        to = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
        from = new Date(new Date(to).getTime() - 6 * 86400000).toISOString().slice(0, 10);
        break;
      case "last30":
        to = new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
        from = new Date(new Date(to).getTime() - 29 * 86400000).toISOString().slice(0, 10);
        break;
      case "month":
        const m = now.getMonth();
        from = `${now.getFullYear()}-${String(m + 1).padStart(2, "0")}-01`;
        to = now.toISOString().slice(0, 10);
        break;
    }
    setFromDate(from);
    setToDate(to);
  }, [rangeKey]);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Reports"
        subtitle={`${tabLabel} · ${rangeLabel}`}
        actions={
          <>
            <DateRangeSelect value={rangeKey} onChange={setRangeKey} />
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                window.print();
              }}
            >
              <Printer className="size-4" aria-hidden />
              Print report
            </Button>
          </>
        }
      />

      <div className="no-print flex gap-1.5 overflow-x-auto pb-1" role="tablist" aria-label="Report types">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => {
              setTab(t.id);
            }}
            className={`h-10 shrink-0 rounded-xl px-3.5 text-[0.875rem] font-semibold whitespace-nowrap transition-colors ${
              tab === t.id ? "bg-espresso-700 text-cream-50" : "bg-card text-muted hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading && !overview ? (
        <LoadingState message="Loading report…"/>
      ) : error && !overview ? (
        <EmptyState
          icon={FileBarChart}
          title="Unable to load reports"
          message={error}
          actionLabel="Retry"
          onAction={refetch}
        />
      ) : (
        <>
          {tab === "sales" && <SalesTab key={rangeKey} rangeLabel={rangeLabel} sales={sales} fromDate={fromDate} toDate={toDate}/>}
          {tab === "orders" && <OrdersTab key={rangeKey} rangeLabel={rangeLabel} orders={analyticsOrders} fromDate={fromDate} toDate={toDate}/>}
          {tab === "products" && <ProductsTab key={rangeKey} report={report} fromDate={fromDate} toDate={toDate}/>}
          {tab === "categories" && <CategoriesTab key={rangeKey} report={report} fromDate={fromDate} toDate={toDate}/>}
          {tab === "expenses" && <ExpensesTab key={rangeKey} rangeLabel={rangeLabel} expenses={analyticsExpenses} overview={overview} fromDate={fromDate} toDate={toDate}/>}
          {tab === "payments" && <PaymentsTab key={rangeKey} overview={overview} fromDate={fromDate} toDate={toDate}/>}
          {tab === "tables" && <TablesTab key={rangeKey} overview={overview} fromDate={fromDate} toDate={toDate}/>}
        </>
      )}

      <div id="report-print" aria-hidden className="hidden">
        <p className="font-display text-xl font-semibold">
          {restaurant.name} — {tabLabel}
        </p>
        <p className="type-body">
          {rangeLabel} · Generated {new Date().toISOString().slice(0, 10)}
        </p>
        <table style={{ width: "100%", borderCollapse: "collapse", marginTop: 12 }}>
          <PrintRowsInner
            rows={printRows(tab, sales, overview, analyticsOrders, report)}
          />
        </table>
      </div>
      <p className="type-caption no-print">
        All reports derive from the backend analytics endpoints — revenue, orders, expenses and tables are server-computed.
      </p>
    </div>
  );
}

function printRows(tab: ReportTab, sales: any, overview: any, orders: any, report: any): Array<[string, string]> {
  switch (tab) {
    case "sales":
      return [
        ["Revenue (net)", formatINR(sales?.totals?.revenue ?? 0)],
        ["Gross collected", formatINR(sales?.totals?.revenue ?? 0)],
        ["Paid bills", String(overview?.bills?.paid ?? 0)],
        ["Average order value", formatINR(sales?.totals?.averageOrderValue ?? 0)],
      ];
    case "orders":
      return [
        ["Total orders", String(orders?.total ?? 0)],
        ["Order total", formatINR(orders?.orderSum ?? 0)],
      ];
    case "products":
      return report?.topItems.slice(0, 10).map((p: any) => [`${p.name} (${String(p.quantitySold)} sold)`, formatINR(p.grossSales)]) ?? [];
    case "categories":
      return report?.topCategories.map((c: any) => [`${c.categoryName} (${c.contributionPct.toFixed(1)}%)`, formatINR(c.grossSales)]) ?? [];
    case "expenses":
      return [
        ["Total expenses", formatINR(overview?.expenses ?? 0)],
        ["Revenue", formatINR(overview?.revenue ?? 0)],
        ["Net after expenses", formatINR(overview?.netAfterRecordedExpenses ?? 0)],
      ];
    case "payments":
      return Object.entries(overview?.bills?.byStatus ?? {}).map(([s, c]) => [`${s} (${c})`, formatINR(0)]);
    case "tables":
      return report?.topItems.slice(0, 5).map((p: any) => [`${p.name} (${String(p.quantitySold)} sold)`, formatINR(p.grossSales)]) ?? [];
    default:
      return [];
  }
}

function PrintRowsInner({ rows }: { rows: Array<[string, string]> }) {
  return (
    <tbody>
      {rows.map(([k, v]) => (
        <tr key={k}>
          <td style={{ padding: "4px 8px", borderBottom: "1px solid #ddd" }}>{k}</td>
          <td style={{ padding: "4px 8px", borderBottom: "1px solid #ddd", textAlign: "right" }}>{v}</td>
        </tr>
      ))}
    </tbody>
  );
}

function SalesTab({ rangeLabel, sales, fromDate, toDate }: { rangeLabel: string; sales: any; fromDate: string; toDate: string }) {
  if (!sales) return null;
  const chart = sales.daily.map((d: { date: string; revenue: number; orderCount: number }) => ({ label: d.date.slice(5), revenue: d.revenue, orders: d.orderCount }));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Sales summary">
        <ReportKpi label="Revenue (net)" value={formatINR(sales.totals.revenue)} />
        <ReportKpi label="Settlements" value={formatInt(sales.totals.paymentCount)} />
        <ReportKpi label="Orders" value={formatInt(sales.totals.orderCount)} />
        <ReportKpi label="Order total" value={formatINR(sales.totals.orderTotal)} />
        <ReportKpi label="Avg order value" value={formatINR(sales.totals.averageOrderValue)} />
      </div>
      <ChartCard
        title="Revenue trend"
        subtitle={rangeLabel}
        empty={sales.totals.revenue === 0}
        emptyTitle="No data available for the selected period"
      >
        <div role="img" aria-label={`Revenue trend, total ${formatINR(sales.totals.revenue)}`}>
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={chart} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: GRID_STROKE }}
                interval="preserveStartEnd"
                minTickGap={28}
              />
              <YAxis
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                width={52}
                tickFormatter={(v: number) => formatINRCompact(v)}
              />
              <Tooltip content={<ChartTooltip format={(v) => formatINR(v)} />} cursor={{ stroke: CARAMEL }} />
              <Area
                type="monotone"
                dataKey="revenue"
                name="Revenue"
                stroke={ESPRESSO}
                strokeWidth={2}
                fill={CARAMEL}
                fillOpacity={0.25}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>
      <ReportTableWrap
        title="Daily sales"
        csv={() => {
          const rows = sales.daily.map((d: { date: string; revenue: number; orderCount: number; paymentCount: number; averageOrderValue: number }) => [d.date, d.orderCount, d.revenue, d.revenue, d.revenue, d.paymentCount, Math.round(d.averageOrderValue)]);
          exportCsv(`sales-${fromDate}-${toDate}`, ["Date", "Orders", "Revenue (net)", "GST", "Gross", "Paid bills", "AOV"], rows);
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Date
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Orders
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Revenue
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Avg order
            </th>
          </>
        }
        rows={chart.map((d: { label: string; revenue: number; orders: number }) => (
          <tr key={d.label} className="type-body border-t border-border">
            <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{d.label}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{d.orders}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(d.revenue)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(0)}</td>
          </tr>
        ))}
        empty={sales.daily.every((d: { orderCount: number }) => d.orderCount === 0)}
      />
    </div>
  );
}

function OrdersTab({ rangeLabel, orders, fromDate, toDate }: { rangeLabel: string; orders: any; fromDate: string; toDate: string }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Orders summary">
        <ReportKpi label="Total orders" value={formatInt(orders?.total ?? 0)} />
        <ReportKpi label="Order total" value={formatINR(orders?.orderSum ?? 0)} />
        <ReportKpi label="Avg order" value={formatINR(orders?.averageOrderValue ?? 0)} />
      </div>
      <ReportTableWrap
        title="Orders"
        csv={() => {
          if (!orders) return;
          exportCsv(`orders-${fromDate}-${toDate}`, ["Period", "Total orders", "Order total", "Avg order"], [
            [rangeLabel, orders.total, formatINR(orders.orderSum), formatINR(orders.averageOrderValue)],
          ]);
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Metric
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Value
            </th>
          </>
        }
        rows={[
          <tr key="total" className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">Total orders</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatInt(orders?.total ?? 0)}</td>
          </tr>,
          <tr key="sum" className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">Order total</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(orders?.orderSum ?? 0)}</td>
          </tr>,
          <tr key="aov" className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">Average order value</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(orders?.averageOrderValue ?? 0)}</td>
          </tr>,
        ]}
        empty={false}
      />
    </div>
  );
}

type ProductSort = "revenue" | "qty" | "margin";

function ProductsTab({ report, fromDate, toDate }: { report: any; fromDate: string; toDate: string }) {
  const [sort, setSort] = useState<ProductSort>("revenue");
  const all = report?.topItems ?? [];
  const sortedRows = useMemo(() => {
    const list = [...all];
    if (sort === "qty") list.sort((a: any, b: any) => b.quantitySold - a.quantitySold);
    else if (sort === "margin") list.sort((a: any, b: any) => (b.grossSales ?? -Infinity) - (a.grossSales ?? -Infinity));
    else list.sort((a: any, b: any) => b.grossSales - a.grossSales);
    return list;
  }, [all, sort]);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Product summary">
        <ReportKpi label="Items tracked" value={formatInt(all.length)} />
        <ReportKpi label="Units sold" value={formatInt(all.reduce((n: number, r: any) => n + (r.quantitySold ?? 0), 0))} />
        <ReportKpi label="Total revenue" value={formatINR(all.reduce((n: number, r: any) => n + (r.grossSales ?? 0), 0))} />
      </div>
      <div className="w-full sm:max-w-xs">
        <Select
          label="Sort by"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value as ProductSort);
          }}
          options={[
            { value: "revenue", label: "Revenue" },
            { value: "qty", label: "Quantity sold" },
          ]}
        />
      </div>
      <ReportTableWrap
        title="Product performance"
        csv={() => {
          if (!report) return;
          exportCsv(`products-${fromDate}-${toDate}`, ["Item", "Qty", "Revenue", "Share %"], sortedRows.map((r: any) => [r.name, r.quantitySold, formatINR(r.grossSales), r.contributionPct?.toFixed(1) ?? "N/A"]));
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Item
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Qty
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Revenue
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Share
            </th>
          </>
        }
        rows={sortedRows.map((r: any) => (
          <tr key={r.name} className="type-body border-t border-border">
            <td className="px-4 py-2.5">
              <p className="font-semibold">{r.name}</p>
              <p className="type-caption">{r.categoryName}</p>
            </td>
            <td className="px-4 py-2.5 text-right tabular-nums">{r.quantitySold}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(r.grossSales)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{r.contributionPct?.toFixed(1) ?? "N/A"}%</td>
          </tr>
        ))}
        empty={sortedRows.length === 0}
      />
    </div>
  );
}

function CategoriesTab({ report, fromDate, toDate }: { report: any; fromDate: string; toDate: string }) {
  const all = report?.topCategories ?? [];
  const chart = all.map((c: { categoryName: string; grossSales: number }) => ({
    label: c.categoryName.length > 10 ? `${c.categoryName.slice(0, 9)}…` : c.categoryName,
    revenue: c.grossSales,
  }));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Category summary">
        <ReportKpi label="Categories" value={formatInt(all.length)} />
        <ReportKpi label="Top category" value={all[0]?.categoryName ?? "—"} />
        <ReportKpi label="Top share" value={all[0] ? `${all[0].contributionPct.toFixed(1)}%` : "—"} />
      </div>
      <ChartCard
        title="Revenue by category"
        subtitle={`${fromDate} → ${toDate}`}
        empty={all.length === 0}
        emptyTitle="No data available for the selected period"
      >
        <div role="img" aria-label="Revenue by category chart">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={chart} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 8 }}>
              <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" horizontal={false} />
              <XAxis
                type="number"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v: number) => formatINRCompact(v)}
              />
              <YAxis type="category" dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} width={84} />
              <Tooltip
                content={<ChartTooltip format={(v) => formatINR(v)} />}
                cursor={{ fill: "#e9ddc4", opacity: 0.4 }}
              />
              <Bar dataKey="revenue" name="Revenue" fill={ESPRESSO} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>
      <ReportTableWrap
        title="Category performance"
        csv={() => {
          if (!report) return;
          exportCsv(`categories-${fromDate}-${toDate}`, ["Category", "Revenue", "Share %"], all.map((c: { categoryName: string; grossSales: number; contributionPct: number }) => [c.categoryName, formatINR(c.grossSales), c.contributionPct.toFixed(1)]));
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Category
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Revenue
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Share
            </th>
          </>
        }
        rows={all.map((c: { categoryName: string; grossSales: number; contributionPct: number }) => (
          <tr key={c.categoryName} className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">{c.categoryName}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(c.grossSales)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{c.contributionPct.toFixed(1)}%</td>
          </tr>
        ))}
        empty={all.length === 0}
      />
    </div>
  );
}

function ExpensesTab({ rangeLabel, expenses, overview, fromDate, toDate }: { rangeLabel: string; expenses: any; overview: any; fromDate: string; toDate: string }) {
  const summary = expenses;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Expense report summary">
        <ReportKpi label="Total expenses" value={formatINR(summary?.totals?.total ?? overview?.expenses ?? 0)} />
        <ReportKpi label="Records" value={formatInt(summary?.totals?.count ?? overview?.expenseCount ?? 0)} />
        <ReportKpi label="Revenue" value={formatINR(overview?.revenue ?? 0)} />
        <ReportKpi
          label="Net after expenses"
          value={formatINR(overview?.netAfterRecordedExpenses ?? 0)}
          tone={(overview?.netAfterRecordedExpenses ?? 0) >= 0 ? "good" : "bad"}
        />
      </div>
      <ChartCard
        title="Expense trend"
        subtitle={rangeLabel}
        empty={!(summary?.daily?.length > 0)}
        emptyTitle="No data available for the selected period"
      >
        <div role="img" aria-label={`Expense trend, total ${formatINR(summary?.totals?.total ?? 0)}`}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={summary?.daily} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="date"
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={{ stroke: GRID_STROKE }}
                interval="preserveStartEnd"
                minTickGap={28}
              />
              <YAxis
                tick={AXIS_TICK}
                tickLine={false}
                axisLine={false}
                width={52}
                tickFormatter={(v: number) => formatINRCompact(v)}
              />
              <Tooltip
                content={<ChartTooltip format={(v) => formatINR(v)} />}
                cursor={{ fill: "#e9ddc4", opacity: 0.4 }}
              />
              <Bar dataKey="total" name="Expenses" fill={ESPRESSO} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>
      <ReportTableWrap
        title="Expenses by category"
        csv={() => {
          if (!summary) return;
          exportCsv(`expense-report-${fromDate}-${toDate}`, ["Category", "Total", "Share %"], summary.categories.map((c: { category: string; total: number; percentage: number }) => [c.category, formatINR(c.total), c.percentage.toFixed(1)]));
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Category
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Total
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Share
            </th>
          </>
        }
        rows={(summary?.categories ?? []).map((c: { category: string; total: number; percentage: number }) => (
          <tr key={c.category} className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold capitalize">{c.category.replace(/_/g, " ")}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(c.total)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{c.percentage.toFixed(1)}%</td>
          </tr>
        ))}
        empty={(summary?.categories?.length ?? 0) === 0}
      />
      <p className="type-caption">
        Net after expenses = settled revenue − recorded expenses. Backend-computed from Payment.amount (SUCCESSFUL) minus Expense.amount.
      </p>
    </div>
  );
}

function PaymentsTab({ overview, fromDate, toDate }: { overview: any; fromDate: string; toDate: string }) {
  const bills = overview?.bills;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Payment summary">
        <ReportKpi label="Settled payments" value={formatInt(overview?.successfulPayments ?? 0)} />
        <ReportKpi label="Settled value (incl. GST)" value={formatINR(overview?.revenue ?? 0)} />
        <ReportKpi label="Bills issued" value={formatInt(bills?.total ?? 0)} />
        <ReportKpi label="Bills paid" value={formatInt(bills?.paid ?? 0)} />
      </div>
      <ChartCard
        title="Bills by status"
        subtitle={`${fromDate} → ${toDate}`}
        empty={bills ? Object.values(bills.byStatus).every((c: unknown) => c === 0) : true}
        emptyTitle="No data available for the selected period"
      >
        <ul
          className="flex flex-col gap-2.5"
          role="img"
          aria-label={`Bill mix: ${Object.entries(bills?.byStatus ?? {}).map(([s, c]) => `${s} ${c}`).join(", ")}`}
        >
          {bills && Object.entries(bills.byStatus).map(([status, count]) => (
            <li key={status}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="type-card-title">{String(status).replace(/_/g, " ")}</p>
                <p className="type-price shrink-0 tabular-nums">{formatInt(Number(count))}</p>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-cream-100">
                <div
                  className="h-full rounded-full bg-caramel-500"
                  style={{ width: `${Math.max(2, bills.total > 0 ? (Number(count) / bills.total) * 100 : 0)}%` }}
                />
              </div>
              <p className="type-caption mt-0.5">{String(count)} bill{Number(count) !== 1 ? "s" : ""}</p>
            </li>
          ))}
        </ul>
      </ChartCard>
      <ReportTableWrap
        title="Payment overview"
        csv={() => {
          if (!overview) return;
          exportCsv(`payments-${fromDate}-${toDate}`, ["Metric", "Value"], [
            ["Settled payments", String(overview.successfulPayments)],
            ["Revenue collected", formatINR(overview.revenue)],
            ["Bills issued", String(overview.bills.total)],
            ["Bills paid", String(overview.bills.paid)],
          ]);
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Metric
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Value
            </th>
          </>
        }
        rows={[
          <tr key="settled" className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">Settled payments</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatInt(overview?.successfulPayments ?? 0)}</td>
          </tr>,
          <tr key="revenue" className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">Revenue collected</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(overview?.revenue ?? 0)}</td>
          </tr>,
          <tr key="issued" className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">Bills issued</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatInt(overview?.bills?.total ?? 0)}</td>
          </tr>,
          <tr key="paid" className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">Bills paid</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatInt(overview?.bills?.paid ?? 0)}</td>
          </tr>,
        ]}
        empty={false}
      />
      <p className="type-caption">
        Revenue = SUM of Payment.amount WHERE status=SUCCESSFUL. Pending, failed and cancelled attempts are not retained.
      </p>
    </div>
  );
}

function TablesTab({ overview, fromDate, toDate }: { overview: any; fromDate: string; toDate: string }) {
  const tables = overview?.tables;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Table summary">
        <ReportKpi label="Total tables" value={formatInt(tables?.total ?? 0)} />
        <ReportKpi label="Tables active" value={formatInt(tables?.touchedInRange ?? 0)} />
        <ReportKpi label="Coverage" value={`${String(tables?.coverage ? (tables.coverage * 100).toFixed(0) : 0)}%`} />
        <ReportKpi label="Active sessions" value={formatInt(overview?.diningSessions ?? 0)} />
      </div>
      <ReportTableWrap
        title="Table coverage"
        csv={() => {
          if (!tables) return;
          exportCsv(`table-coverage-${fromDate}-${toDate}`, ["Metric", "Value"], [
            ["Total tables", String(tables.total)],
            ["Tables with orders", String(tables.touchedInRange)],
            ["Coverage %", `${tables.coverage > 0 ? (tables.coverage * 100).toFixed(1) : 0}%`],
          ]);
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Metric
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Value
            </th>
          </>
        }
        rows={[
          <tr key="total" className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">Total tables</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatInt(tables?.total ?? 0)}</td>
          </tr>,
          <tr key="active" className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">Tables with orders</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatInt(tables?.touchedInRange ?? 0)}</td>
          </tr>,
          <tr key="coverage" className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">Coverage</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{tables && tables.total > 0 ? `${((tables.coverage * 100).toFixed(1))}%` : "—"}</td>
          </tr>,
        ]}
        empty={!tables || tables.total === 0}
      />
      <p className="type-caption">
        Coverage = tables that received at least one order in the selected period. True utilization (occupied duration) requires per-table session history not yet persisted.
      </p>
    </div>
  );
}

/* Shared KPI tile + CSV export helper. */
export function ReportKpi({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <Card>
      <CardContent className="pt-3 pb-3">
        <p
          className={`type-price text-xl tabular-nums ${tone === "good" ? "text-success" : tone === "bad" ? "text-error" : ""}`}
        >
          {value}
        </p>
        <p className="type-status text-muted">{label}</p>
      </CardContent>
    </Card>
  );
}

function exportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const csv = [headers.join(","), ...rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${filename}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* One responsive table shell. */
function ReportTableWrap({
  title,
  csv,
  head,
  rows,
  empty,
}: {
  title: string;
  csv: () => void;
  head: ReactNode;
  rows: ReactNode[];
  empty: boolean;
}) {
  if (empty) {
    return (
      <EmptyState
        icon={FileBarChart}
        title="No data available for the selected period"
        message="Try a wider date range."
      />
    );
  }
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="no-print flex items-center justify-between gap-2">
        <h3 className="type-section-title">{title}</h3>
        <Button variant="outline" size="sm" onClick={csv}>
          <Download className="size-4" aria-hidden />
          Export CSV
        </Button>
      </div>
      <div
        className="hidden overflow-x-auto rounded-2xl border border-border lg:block"
        role="region"
        aria-label={`${title} table`}
        tabIndex={0}
      >
        <table className="w-full min-w-[640px] border-collapse bg-card text-left">
          <thead>
            <tr className="type-status text-muted">{head}</tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
      </div>
      <div
        className="overflow-x-auto rounded-2xl border border-border lg:hidden"
        role="region"
        aria-label={`${title} table`}
        tabIndex={0}
      >
        <table className="w-full min-w-[560px] border-collapse bg-card text-left">
          <thead>
            <tr className="type-status text-muted">{head}</tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>
      </div>
    </section>
  );
}
