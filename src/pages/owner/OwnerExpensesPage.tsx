import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import type { Expense, ExpenseCategory } from "../../types";
import type { DateRangeKey } from "../../types/analytics";
import { useExpenses } from "../../store/expenses";
import { formatINR } from "../../lib/utils";
import { getKpis, resolveRange } from "../../services/mockAnalyticsService";
import { summarizeExpenses } from "../../services/mockReportsService";
import { AXIS_TICK, ChartTooltip, ESPRESSO, GRID_STROKE } from "../../components/owner/ChartTooltip";
import { ChartCard } from "../../components/owner/ChartCard";
import { ComparisonBadge } from "../../components/owner/ComparisonBadge";
import { DateRangeSelect } from "../../components/owner/DateRangeSelect";
import { ExpenseForm } from "../../components/owner/ExpenseForm";
import { formatINRCompact, formatInt } from "../../components/owner/format";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { Card, CardContent } from "../../components/ui/Card";
import { Dialog } from "../../components/ui/Dialog";
import { EmptyState } from "../../components/ui/States";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import { Select } from "../../components/ui/Select";

function catLabel(c: string): string {
  return c.replace(/_/g, " ").replace(/\b\w/g, (x) => x.toUpperCase());
}

function inRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end;
}

/* Owner expense ledger: summary, category breakdown, trend, filters and
   full add/edit/delete over local mock state. */
export function OwnerExpensesPage() {
  const { expenses, saveExpense, deleteExpense, resetExpenses } = useExpenses();
  const [loading, setLoading] = useState(true);
  const [rangeKey, setRangeKey] = useState<DateRangeKey>("last30");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | ExpenseCategory>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setLoading(false);
    }, 500);
    return () => {
      window.clearTimeout(t);
    };
  }, []);

  const range = useMemo(() => resolveRange(rangeKey), [rangeKey]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return expenses
      .filter((e) => inRange(e.incurredOn, range.start, range.end))
      .filter((e) => category === "all" || e.category === category)
      .filter((e) => !q || [e.title, e.notes ?? "", e.recordedBy].some((f) => f.toLowerCase().includes(q)))
      .sort((a, b) => b.incurredOn.localeCompare(a.incurredOn));
  }, [expenses, range, category, query]);

  const summary = useMemo(() => summarizeExpenses(expenses, rangeKey, category), [expenses, rangeKey, category]);
  const { total, byCategory, trend } = summary;
  const prevTotal = expenses
    .filter(
      (e) => inRange(e.incurredOn, range.prevStart, range.prevEnd) && (category === "all" || e.category === category),
    )
    .reduce((n, e) => n + e.amount, 0);
  const delta = prevTotal === 0 ? null : ((total - prevTotal) / prevTotal) * 100;

  const revenue = getKpis(range).revenue.value;
  const profit = revenue - total;

  const cats: Array<"all" | ExpenseCategory> = [
    "all",
    "ingredients",
    "dairy",
    "beverages",
    "staff",
    "salaries",
    "utilities",
    "rent",
    "maintenance",
    "marketing",
    "supplies",
    "equipment",
    "other",
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Expenses"
        subtitle="Ledger, breakdown and trend — local mock data."
        actions={
          <>
            <DateRangeSelect value={rangeKey} onChange={setRangeKey} />
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden />
              Add expense
            </Button>
          </>
        }
      />

      {loading ? (
        <LoadingState message="Loading expenses…" />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Expense summary">
            <Card>
              <CardContent className="pt-3 pb-3">
                <p className="type-price text-xl tabular-nums">{formatINR(total)}</p>
                <p className="type-status text-muted">Total · {range.label}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-3 pb-3">
                <div className="type-price text-xl tabular-nums">
                  <ComparisonBadge deltaPct={delta} label="Expenses vs previous period" invert />
                </div>
                <p className="type-status text-muted">Vs previous</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-3 pb-3">
                <p className="type-price text-xl tabular-nums">{formatINR(revenue)}</p>
                <p className="type-status text-muted">Revenue · same period</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-3 pb-3">
                <p className={`type-price text-xl tabular-nums ${profit >= 0 ? "text-success" : "text-error"}`}>
                  {formatINR(profit)}
                </p>
                <p className="type-status text-muted">Mock operating profit</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <ChartCard
              title="Expenses by category"
              subtitle={`${formatInt(rows.length)} records`}
              empty={byCategory.length === 0}
              emptyTitle="No expenses recorded for this period"
            >
              <ul className="flex flex-col gap-2.5">
                {byCategory.map((c) => (
                  <li key={c.name}>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="type-card-title">{catLabel(c.name)}</p>
                      <p className="type-price shrink-0 tabular-nums">{formatINR(c.amount)}</p>
                    </div>
                    <div
                      className="mt-1 h-1.5 overflow-hidden rounded-full bg-cream-100"
                      role="img"
                      aria-label={`${catLabel(c.name)}: ${formatINR(c.amount)}, ${c.share.toFixed(0)} percent`}
                    >
                      <div
                        className="h-full rounded-full bg-caramel-500"
                        style={{ width: `${String(Math.max(2, c.share))}%` }}
                      />
                    </div>
                    <p className="type-caption mt-0.5">{c.share.toFixed(1)}% of expenses</p>
                  </li>
                ))}
              </ul>
            </ChartCard>
            <ChartCard
              title="Expense trend"
              subtitle="Daily spend"
              empty={trend.every((t) => t.amount === 0)}
              emptyTitle="No expenses recorded for this period"
            >
              <div role="img" aria-label={`Expense trend, total ${formatINR(total)}`}>
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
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
          </div>

          <div className="flex flex-col gap-2">
            <div role="search" className="relative">
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
              />
              <label htmlFor="expense-search" className="sr-only">
                Search expenses
              </label>
              <input
                id="expense-search"
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                }}
                placeholder="Search description, notes…"
                autoComplete="off"
                className="h-11 w-full rounded-2xl border border-border bg-card pr-4 pl-10 text-[0.9375rem] placeholder:text-muted/70 [&::-webkit-search-cancel-button]:hidden"
              />
            </div>
            <div className="w-full sm:max-w-xs">
              <Select
                label="Category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as "all" | ExpenseCategory);
                }}
                options={cats.map((c) => ({ value: c, label: c === "all" ? "All categories" : catLabel(c) }))}
              />
            </div>
          </div>

          {rows.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No expenses found"
              message="Try a different period, category or search — or record a new expense."
              actionLabel="Add expense"
              onAction={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            />
          ) : (
            <div
              className="hidden overflow-x-auto rounded-2xl border border-border lg:block"
              role="region"
              aria-label="Expenses table"
              tabIndex={0}
            >
              <table className="w-full min-w-[720px] border-collapse bg-card text-left">
                <thead>
                  <tr className="type-status text-muted">
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Date
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Category
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Description
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">
                      Amount
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Method
                    </th>
                    <th scope="col" className="px-4 py-3 text-right font-semibold">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((e) => (
                    <tr key={e.id} className="type-body border-t border-border">
                      <td className="px-4 py-2.5 whitespace-nowrap tabular-nums">{e.incurredOn}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant="outline">{catLabel(e.category)}</Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold">{e.title}</p>
                        {e.notes && <p className="type-caption truncate">{e.notes}</p>}
                      </td>
                      <td className="type-price px-4 py-2.5 text-right tabular-nums">{formatINR(e.amount)}</td>
                      <td className="px-4 py-2.5 text-muted">{e.paymentMethod ? catLabel(e.paymentMethod) : "—"}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(e);
                              setFormOpen(true);
                            }}
                            aria-label={`Edit expense ${e.title}`}
                            className="flex size-9 items-center justify-center rounded-xl bg-cream-100 text-espresso-700 hover:bg-cream-200"
                          >
                            <Pencil className="size-4" aria-hidden />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleting(e);
                            }}
                            aria-label={`Delete expense ${e.title}`}
                            className="flex size-9 items-center justify-center rounded-xl bg-error-bg text-error hover:brightness-95"
                          >
                            <Trash2 className="size-4" aria-hidden />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows.length > 0 && (
            <div className="flex flex-col gap-2 lg:hidden" aria-label="Expenses">
              {rows.map((e) => (
                <Card key={e.id}>
                  <CardContent className="flex items-center gap-3 pt-4">
                    <div className="min-w-0 flex-1">
                      <p className="type-card-title truncate">{e.title}</p>
                      <p className="type-caption">
                        {e.incurredOn} · {catLabel(e.category)} · {e.paymentMethod ? catLabel(e.paymentMethod) : "—"}
                      </p>
                    </div>
                    <p className="type-price shrink-0 tabular-nums">{formatINR(e.amount)}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(e);
                        setFormOpen(true);
                      }}
                      aria-label={`Edit expense ${e.title}`}
                      className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-cream-100 text-espresso-700"
                    >
                      <Pencil className="size-4" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDeleting(e);
                      }}
                      aria-label={`Delete expense ${e.title}`}
                      className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-error-bg text-error"
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={resetExpenses}
            className="type-caption self-start text-muted hover:text-foreground hover:underline"
          >
            Reset ledger to seed data (demo)
          </button>
        </>
      )}

      <ExpenseForm
        open={formOpen}
        initial={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSubmit={(draft, id) => {
          saveExpense(draft, id);
          setFormOpen(false);
          setEditing(null);
        }}
      />
      <Dialog
        open={deleting !== null}
        onClose={() => {
          setDeleting(null);
        }}
        title={deleting ? `Delete “${deleting.title}”?` : "Delete expense"}
        description="Removed from the local ledger immediately."
      >
        <div className="mt-4 flex gap-2">
          <Button
            variant="outline"
            size="md"
            onClick={() => {
              setDeleting(null);
            }}
            className="flex-1"
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            size="md"
            onClick={() => {
              if (deleting) deleteExpense(deleting.id);
              setDeleting(null);
            }}
            className="flex-1"
          >
            Delete
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
