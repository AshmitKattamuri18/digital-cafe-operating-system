import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Download, FileBarChart, Printer, Search } from "lucide-react";
import type { DateRangeKey } from "../../types/analytics";
import { useExpenses } from "../../store/expenses";
import { formatINR } from "../../lib/utils";
import {
  exportCsv,
  getCategoryReport,
  getOrdersReport,
  getPaymentReport,
  getPnl,
  getProductReport,
  getSalesReport,
  getTableReport,
  resolveRange,
  summarizeExpenses,
} from "../../services/mockReportsService";
import { AXIS_TICK, CARAMEL, ChartTooltip, ESPRESSO, GRID_STROKE } from "../../components/owner/ChartTooltip";
import { ChartCard } from "../../components/owner/ChartCard";
import { DateRangeSelect } from "../../components/owner/DateRangeSelect";
import { formatINRCompact, formatInt } from "../../components/owner/format";
import { Badge } from "../../components/ui/Badge";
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

function methodLabel(m: string): string {
  return m.toUpperCase();
}

/* Shared KPI tile + print-row helpers keep every report visually consistent. */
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

function PrintRows({ rows }: { rows: Array<[string, string]> }) {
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

/* Business reporting: seven tabs over the shared mock streams, with one
   date-range state (except Tables, which is rolling-30-day), CSV export
   and a print-ready layout. */
export function OwnerReportsPage() {
  const { expenses } = useExpenses();
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<ReportTab>("sales");
  const [rangeKey, setRangeKey] = useState<DateRangeKey>("last30");
  const range = useMemo(() => resolveRange(rangeKey), [rangeKey]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setLoading(false);
    }, 500);
    return () => {
      window.clearTimeout(t);
    };
  }, []);

  const sales = useMemo(() => getSalesReport(rangeKey), [rangeKey]);
  const orders = useMemo(() => getOrdersReport(rangeKey), [rangeKey]);
  const products = useMemo(() => getProductReport(rangeKey), [rangeKey]);
  const categories = useMemo(() => getCategoryReport(rangeKey), [rangeKey]);
  const expenseSummary = useMemo(() => summarizeExpenses(expenses, rangeKey), [expenses, rangeKey]);
  const payments = useMemo(() => getPaymentReport(rangeKey), [rangeKey]);
  const tables = useMemo(() => getTableReport(rangeKey), [rangeKey]);
  const pnl = useMemo(() => getPnl(expenses, rangeKey), [expenses, rangeKey]);
  const rangeLabel = `${range.start} → ${range.end}`;

  const tabLabel = TABS.find((t) => t.id === tab)?.label ?? "Report";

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

      {loading ? (
        <LoadingState message="Loading report…" />
      ) : (
        <>
          {tab === "sales" && <SalesTab key={rangeKey} rangeKey={rangeKey} rangeLabel={rangeLabel} />}
          {tab === "orders" && <OrdersTab key={rangeKey} rangeKey={rangeKey} rangeLabel={rangeLabel} />}
          {tab === "products" && <ProductsTab key={rangeKey} rangeKey={rangeKey} rangeLabel={rangeLabel} />}
          {tab === "categories" && <CategoriesTab key={rangeKey} rangeKey={rangeKey} rangeLabel={rangeLabel} />}
          {tab === "expenses" && <ExpensesTab key={rangeKey} rangeKey={rangeKey} rangeLabel={rangeLabel} />}
          {tab === "payments" && <PaymentsTab key={rangeKey} rangeKey={rangeKey} rangeLabel={rangeLabel} />}
          {tab === "tables" && <TablesTab key={rangeKey} rangeKey={rangeKey} />}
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
          <PrintRows
            rows={
              tab === "sales"
                ? [
                    ["Revenue (net)", formatINR(sales.totalRevenue)],
                    ["GST", formatINR(sales.totalGst)],
                    ["Gross collected", formatINR(sales.totalGross)],
                    ["Paid bills", String(sales.paidBills)],
                    ["Average order value", formatINR(sales.aov)],
                  ]
                : tab === "orders"
                  ? [
                      ["Total orders", String(orders.length)],
                      ["Completed", String(orders.length)],
                    ]
                  : tab === "products"
                    ? products.slice(0, 10).map((p) => [`${p.item} (${String(p.qty)} sold)`, formatINR(p.revenue)])
                    : tab === "categories"
                      ? categories.map((c) => [`${c.category} (${c.share.toFixed(1)}%)`, formatINR(c.revenue)])
                      : tab === "expenses"
                        ? [
                            ["Total expenses", formatINR(expenseSummary.total)],
                            ["Revenue", formatINR(pnl.revenue)],
                            ["Mock operating profit", formatINR(pnl.profit)],
                          ]
                        : tab === "payments"
                          ? payments.rows.map((p) => [
                              `${methodLabel(p.method)} (${p.share.toFixed(1)}%)`,
                              formatINR(p.revenue),
                            ])
                          : tables.rows
                              .slice(0, 20)
                              .map((t) => [`Table ${t.table} (${String(t.orders)} orders)`, formatINR(t.revenue)])
            }
          />
        </table>
      </div>
      <p className="type-caption no-print">
        All reports derive from the same mock streams — settled bills, the expense ledger and the live menu. Browser
        print carries title, period, summary and café name.
      </p>
    </div>
  );
}

function SalesTab({ rangeLabel, rangeKey: rangeKeyProp }: { rangeLabel: string; rangeKey: DateRangeKey }) {
  const rangeKey = rangeKeyProp;
  const sales = getSalesReport(rangeKey);
  const chart = sales.days.map((d) => ({ label: d.date.slice(5), revenue: d.revenue, orders: d.orders }));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Sales summary">
        <ReportKpi label="Revenue (net)" value={formatINR(sales.totalRevenue)} />
        <ReportKpi label="GST collected" value={formatINR(sales.totalGst)} />
        <ReportKpi label="Gross collected" value={formatINR(sales.totalGross)} />
        <ReportKpi label="Paid bills" value={String(sales.paidBills)} />
        <ReportKpi label="Avg order value" value={formatINR(sales.aov)} />
      </div>
      <ChartCard
        title="Revenue trend"
        subtitle={rangeLabel}
        empty={sales.totalRevenue === 0}
        emptyTitle="No data available for the selected period"
      >
        <div role="img" aria-label={`Revenue trend, total ${formatINR(sales.totalRevenue)}`}>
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
          exportCsv(
            `sales-${rangeKey}`,
            ["Date", "Orders", "Revenue (net)", "GST", "Gross", "Paid bills", "AOV"],
            sales.days.map((d) => [d.date, d.orders, d.revenue, d.gst, d.gross, d.paidBills, Math.round(d.aov)]),
          );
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
              GST
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Gross
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              AOV
            </th>
          </>
        }
        rows={sales.days.map((d) => (
          <tr key={d.date} className="type-body border-t border-border">
            <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{d.date}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{d.orders}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(d.revenue)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(d.gst)}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(d.gross)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(d.aov)}</td>
          </tr>
        ))}
        empty={sales.days.every((d) => d.orders === 0)}
      />
    </div>
  );
}

function OrdersTab({ rangeLabel, rangeKey: rangeKeyProp }: { rangeLabel: string; rangeKey: DateRangeKey }) {
  const rangeKey = rangeKeyProp;
  const [query, setQuery] = useState("");
  const all = useMemo(() => getOrdersReport(rangeKey), [rangeKey]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((o) => [o.orderNumber, o.table, o.method].some((f) => f.toLowerCase().includes(q)));
  }, [all, query]);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Orders summary">
        <ReportKpi label="Total orders" value={formatInt(all.length)} />
        <ReportKpi label="Completed" value={formatInt(all.length)} />
        <ReportKpi label="Period" value={rangeLabel.split("→")[0]?.trim() ?? ""} />
      </div>
      <div role="search" className="relative max-w-sm">
        <Search
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
        />
        <label htmlFor="orders-report-search" className="sr-only">
          Search orders
        </label>
        <input
          id="orders-report-search"
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
          }}
          placeholder="Search order, table, method…"
          autoComplete="off"
          className="h-11 w-full rounded-2xl border border-border bg-card pr-4 pl-10 text-[0.9375rem] placeholder:text-muted/70 [&::-webkit-search-cancel-button]:hidden"
        />
      </div>
      <ReportTableWrap
        title="Orders"
        csv={() => {
          exportCsv(
            `orders-${rangeKey}`,
            ["Order", "Date", "Time", "Table", "Amount", "Status", "Method"],
            rows.map((o) => [o.orderNumber, o.date, o.time, o.table, o.amount, o.status, o.method]),
          );
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Order
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Date
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Table
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Amount
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Method
            </th>
            <th scope="col" className="px-4 py-3 font-semibold">
              Status
            </th>
          </>
        }
        rows={rows.map((o) => (
          <tr key={o.orderNumber} className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">{o.orderNumber}</td>
            <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">
              {o.date} · {o.time}
            </td>
            <td className="px-4 py-2.5">{o.table}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(o.amount)}</td>
            <td className="px-4 py-2.5">{methodLabel(o.method)}</td>
            <td className="px-4 py-2.5">
              <Badge variant="success">{o.status}</Badge>
            </td>
          </tr>
        ))}
        empty={rows.length === 0}
      />
    </div>
  );
}

type ProductSort = "revenue" | "qty" | "margin";

function ProductsTab({ rangeLabel, rangeKey: rangeKeyProp }: { rangeLabel: string; rangeKey: DateRangeKey }) {
  const rangeKey = rangeKeyProp;
  const [sort, setSort] = useState<ProductSort>("revenue");
  const all = useMemo(() => getProductReport(rangeKey), [rangeKey]);
  const rows = useMemo(() => {
    const list = [...all];
    if (sort === "qty") list.sort((a, b) => b.qty - a.qty);
    else if (sort === "margin") list.sort((a, b) => (b.margin ?? -Infinity) - (a.margin ?? -Infinity));
    else list.sort((a, b) => b.revenue - a.revenue);
    return list;
  }, [all, sort]);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Product summary">
        <ReportKpi label="Items tracked" value={formatInt(all.length)} />
        <ReportKpi label="Units sold" value={formatInt(all.reduce((n, r) => n + r.qty, 0))} />
        <ReportKpi label="Period" value={rangeLabel.split("→")[0]?.trim() ?? ""} />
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
            { value: "margin", label: "Gross margin" },
          ]}
        />
      </div>
      <ReportTableWrap
        title="Product performance"
        csv={() => {
          exportCsv(
            `products-${rangeKey}`,
            ["Item", "Category", "Qty", "Revenue", "Food cost", "Margin"],
            rows.map((r) => [r.item, r.category, r.qty, r.revenue, r.foodCost ?? "N/A", r.margin ?? "N/A"]),
          );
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
              Food cost
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Margin
            </th>
          </>
        }
        rows={rows.map((r) => (
          <tr key={r.item} className="type-body border-t border-border">
            <td className="px-4 py-2.5">
              <p className="font-semibold">{r.item}</p>
              <p className="type-caption">
                {r.category}
                {r.top ? " · Top performer" : ""}
              </p>
            </td>
            <td className="px-4 py-2.5 text-right tabular-nums">{r.qty}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(r.revenue)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">
              {r.foodCost === null ? "N/A" : formatINR(r.foodCost)}
            </td>
            <td className="px-4 py-2.5 text-right tabular-nums">{r.margin === null ? "N/A" : formatINR(r.margin)}</td>
          </tr>
        ))}
        empty={rows.length === 0}
      />
    </div>
  );
}

function CategoriesTab({ rangeLabel, rangeKey: rangeKeyProp }: { rangeLabel: string; rangeKey: DateRangeKey }) {
  const all = useMemo(() => getCategoryReport(rangeKeyProp), [rangeKeyProp]);
  const chart = all.map((c) => ({
    label: c.category.length > 10 ? `${c.category.slice(0, 9)}…` : c.category,
    revenue: c.revenue,
  }));
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" aria-label="Category summary">
        <ReportKpi label="Categories" value={formatInt(all.length)} />
        <ReportKpi label="Top category" value={all[0]?.category ?? "—"} />
        <ReportKpi label="Top share" value={all[0] ? `${all[0].share.toFixed(1)}%` : "—"} />
      </div>
      <ChartCard
        title="Revenue by category"
        subtitle={rangeLabel}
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
          exportCsv(
            `categories-${rangeKeyProp}`,
            ["Category", "Items sold", "Revenue", "Share %", "Avg item value"],
            all.map((c) => [c.category, c.qty, c.revenue, c.share.toFixed(1), Math.round(c.avgItemValue)]),
          );
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Category
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Items sold
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Revenue
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Share
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Avg value
            </th>
          </>
        }
        rows={all.map((c) => (
          <tr key={c.category} className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">{c.category}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{c.qty}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(c.revenue)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{c.share.toFixed(1)}%</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(c.avgItemValue)}</td>
          </tr>
        ))}
        empty={all.length === 0}
      />
    </div>
  );
}

function ExpensesTab({ rangeLabel, rangeKey: rangeKeyProp }: { rangeLabel: string; rangeKey: DateRangeKey }) {
  const { expenses } = useExpenses();
  const summary = useMemo(() => summarizeExpenses(expenses, rangeKeyProp), [expenses, rangeKeyProp]);
  const pnl = useMemo(() => getPnl(expenses, rangeKeyProp), [expenses, rangeKeyProp]);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Expense report summary">
        <ReportKpi label="Total expenses" value={formatINR(summary.total)} />
        <ReportKpi label="Records" value={formatInt(summary.rows)} />
        <ReportKpi label="Revenue" value={formatINR(pnl.revenue)} />
        <ReportKpi
          label="Mock operating profit"
          value={formatINR(pnl.profit)}
          tone={pnl.profit >= 0 ? "good" : "bad"}
        />
      </div>
      <ChartCard
        title="Expense trend"
        subtitle={rangeLabel}
        empty={summary.trend.every((t) => t.amount === 0)}
        emptyTitle="No data available for the selected period"
      >
        <div role="img" aria-label={`Expense trend, total ${formatINR(summary.total)}`}>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={summary.trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
              <Tooltip
                content={<ChartTooltip format={(v) => formatINR(v)} />}
                cursor={{ fill: "#e9ddc4", opacity: 0.4 }}
              />
              <Bar dataKey="amount" name="Expenses" fill={ESPRESSO} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </ChartCard>
      <ReportTableWrap
        title="Expenses by category"
        csv={() => {
          exportCsv(
            `expense-report-${rangeKeyProp}`,
            ["Category", "Records", "Total", "Share %"],
            summary.byCategory.map((c) => [c.name, c.count, c.amount, c.share.toFixed(1)]),
          );
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Category
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Records
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Total
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Share
            </th>
          </>
        }
        rows={summary.byCategory.map((c) => (
          <tr key={c.name} className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold capitalize">{c.name.replace(/_/g, " ")}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{c.count}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(c.amount)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{c.share.toFixed(1)}%</td>
          </tr>
        ))}
        empty={summary.byCategory.length === 0}
      />
      <p className="type-caption">
        Mock operating profit = settled revenue − recorded expenses. Unpaid bills never count as revenue.
      </p>
    </div>
  );
}

const PIE_COLORS = [ESPRESSO, CARAMEL, "#a8a29e"];

function PaymentsTab({ rangeLabel, rangeKey: rangeKeyProp }: { rangeLabel: string; rangeKey: DateRangeKey }) {
  const report = useMemo(() => getPaymentReport(rangeKeyProp), [rangeKeyProp]);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Payment summary">
        <ReportKpi label="Settled payments" value={formatInt(report.successful)} />
        <ReportKpi label="Settled value (incl. GST)" value={formatINR(report.total)} />
        <ReportKpi label="Pending" value="—" />
        <ReportKpi label="Failed" value="—" />
      </div>
      <ChartCard
        title="Settlements by method"
        subtitle={rangeLabel}
        empty={report.rows.length === 0}
        emptyTitle="No data available for the selected period"
      >
        <ul
          className="flex flex-col gap-2.5"
          role="img"
          aria-label={`Payment mix: ${report.rows.map((r) => `${methodLabel(r.method)} ${r.share.toFixed(0)} percent`).join(", ")}`}
        >
          {report.rows.map((r, i) => (
            <li key={r.method}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="type-card-title flex items-center gap-2">
                  <span
                    aria-hidden
                    className="size-3 shrink-0 rounded-full"
                    style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                  />
                  {methodLabel(r.method)}
                </p>
                <p className="type-price shrink-0 tabular-nums">{formatINR(r.revenue)}</p>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-cream-100">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${String(Math.max(2, r.share))}%`, background: PIE_COLORS[i % PIE_COLORS.length] }}
                />
              </div>
              <p className="type-caption mt-0.5">
                {r.share.toFixed(1)}% of settled value · {r.count} settlements
              </p>
            </li>
          ))}
        </ul>
      </ChartCard>
      <ReportTableWrap
        title="Payment methods"
        csv={() => {
          exportCsv(
            `payments-${rangeKeyProp}`,
            ["Method", "Settlements", "Revenue", "Share %"],
            report.rows.map((r) => [r.method, r.count, r.revenue, r.share.toFixed(1)]),
          );
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Method
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Settlements
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Revenue
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Share
            </th>
          </>
        }
        rows={report.rows.map((r) => (
          <tr key={r.method} className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">{methodLabel(r.method)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{r.count}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(r.revenue)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{r.share.toFixed(1)}%</td>
          </tr>
        ))}
        empty={report.rows.length === 0}
      />
      <p className="type-caption">
        Only settled payments count toward revenue. Pending, failed and cancelled attempts are not retained in this
        frontend mock. Method totals are GST-inclusive.
      </p>
    </div>
  );
}

function TablesTab({ rangeKey: rangeKeyProp }: { rangeKey: DateRangeKey }) {
  const report = useMemo(() => getTableReport(rangeKeyProp), [rangeKeyProp]);
  const rows = report.rows;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Table summary">
        <ReportKpi label="Tables" value={formatInt(rows.length)} />
        <ReportKpi label="Orders" value={formatInt(rows.reduce((n, r) => n + r.orders, 0))} />
        <ReportKpi label="Revenue" value={formatINR(rows.reduce((n, r) => n + r.revenue, 0))} />
        <ReportKpi label="Utilization" value={`${String(report.overallUtilization)}%`} />
      </div>
      <ReportTableWrap
        title="Table performance"
        csv={() => {
          exportCsv(
            "table-performance",
            ["Table", "Seats", "Orders", "Revenue", "Avg bill", "Utilization %", "Avg duration (min)"],
            rows.map((r) => [
              r.table,
              r.seats,
              r.orders,
              Math.round(r.revenue),
              Math.round(r.avgBill),
              r.utilization,
              r.avgDurationMins,
            ]),
          );
        }}
        head={
          <>
            <th scope="col" className="px-4 py-3 font-semibold">
              Table
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Orders
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Revenue
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Avg bill
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Utilization
            </th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              Avg duration
            </th>
          </>
        }
        rows={rows.map((r) => (
          <tr key={r.table} className="type-body border-t border-border">
            <td className="px-4 py-2.5 font-semibold">
              Table {r.table.replace("T-", "").padStart(2, "0")} · {r.seats} seats
            </td>
            <td className="px-4 py-2.5 text-right tabular-nums">{r.orders}</td>
            <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(r.revenue)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{formatINR(r.avgBill)}</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{r.utilization}%</td>
            <td className="px-4 py-2.5 text-right tabular-nums">{r.avgDurationMins} min</td>
          </tr>
        ))}
        empty={rows.length === 0}
      />
      <p className="type-caption">
        Utilization = active days in the selected period; durations are deterministic mock estimates until dining
        sessions are persisted.
      </p>
    </div>
  );
}

/* One responsive table shell: desktop grid, card list on small screens,
   CSV export, and a shared empty state. */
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
