import { useMemo } from 'react';
import {
  ClipboardList,
  IndianRupee,
  Receipt,
  ShoppingBag,
  Table2,
  AlertTriangle,
} from 'lucide-react';
import { useOwnerDashboard } from '../../hooks/useOwnerDashboard';
import { useOwnerOrders } from '../../hooks/useOwnerOrders';
import { formatINR, formatInt } from '../../components/owner/format';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { LoadingState } from '../../components/ui/LoadingState';
import { ErrorState } from '../../components/ui/States';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';

function backendStatusToDisplay(status: string): string {
  switch (status) {
    case 'ORDER_PLACED': return 'Order placed';
    case 'KITCHEN_RECEIVED': return 'Kitchen received';
    case 'PREPARING': return 'Preparing';
    case 'READY': return 'Ready';
    case 'SERVED': return 'Served';
    case 'PAID': return 'Paid';
    case 'UNPAID': return 'Unpaid';
    case 'PAYMENT_PENDING': return 'Payment pending';
    case 'CANCELLED': return 'Cancelled';
    case 'AVAILABLE': return 'Available';
    case 'OCCUPIED': return 'Occupied';
    default: return status;
  }
}

function OrderStatusBadge({ status }: { status: string }) {
  let variant: 'default' | 'secondary' | 'outline' | 'outlineLight' = 'default';
  if (status === 'Order placed' || status === 'Kitchen received') variant = 'outline';
  else if (status === 'Preparing' || status === 'Served') variant = 'secondary';
  else if (status === 'Ready') variant = 'outlineLight';
  return <StatusBadge status={status} variant={variant} />;
}

export function OwnerDashboardPage() {
  const { loading, error, dashboard, refetch } = useOwnerDashboard();
  const { orders } = useOwnerOrders();

  const recentOrders = useMemo(
    () => orders.slice(0, 10).map((o) => ({
      orderId: o.id,
      orderNumber: o.orderNumber,
      tableDisplay: o.tableNumber != null ? `T${o.tableNumber}` : '—',
      itemCount: o.itemCount,
      total: o.total ?? 0,
      status: backendStatusToDisplay(o.status),
      timestamp: o.createdAt,
    })),
    [orders],
  );

  const orderStatusCounts = useMemo(() => {
    const d = dashboard?.ordersByStatus;
    if (!d) return [];
    const map: Record<string, string> = {
      ORDER_PLACED: 'Order placed',
      KITCHEN_RECEIVED: 'Kitchen received',
      PREPARING: 'Preparing',
      READY: 'Ready',
      SERVED: 'Served',
      PAID: 'Paid',
    };
    return Object.entries(d)
      .map(([s, c]) => ({ status: map[s] ?? s, count: c }))
      .sort((a, b) => b.count - a.count);
  }, [dashboard]);

  const billStatusCounts = useMemo(() => {
    const d = dashboard?.billsByStatus;
    if (!d) return [];
    const map: Record<string, string> = {
      UNPAID: 'Unpaid',
      PAYMENT_PENDING: 'Payment pending',
      PAID: 'Paid',
      CANCELLED: 'Cancelled',
    };
    return Object.entries(d)
      .map(([s, c]) => ({ status: map[s] ?? s, count: c }))
      .sort((a, b) => b.count - a.count);
  }, [dashboard]);

  const tableStatusCounts = useMemo(() => {
    const t = dashboard?.tables;
    if (!t) return [];
    return [
      { status: 'Available', count: t.available },
      { status: 'Occupied', count: t.occupied },
      { status: 'Ordering', count: t.ordering },
      { status: 'Preparing', count: t.preparing },
      { status: 'Ready', count: t.ready },
      { status: 'Payment pending', count: t.paymentPending },
      { status: 'Paid', count: t.paid },
    ].filter((r) => r.count > 0);
  }, [dashboard]);

  const outstandingAmount = dashboard?.outstandingAmount ?? 0;
  const paidBillsCount = dashboard?.billsByStatus?.PAID ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Café overview"
        subtitle="Brew & Bean performance — live snapshot from the owner backend."
        actions={
          <button
            type="button"
            onClick={refetch}
            className="inline-flex items-center gap-1.5 rounded-lg bg-espresso-800 px-3 py-1.5 text-sm font-semibold text-amber-50 transition-colors hover:bg-espresso-700"
          >
            <svg className="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M1 4v6h6M23 20v-6h-6" />
              <path d="M20.49 9A9 9 0 0 0 5.64 5.64 9 9 0 0 0 1 13.5 9 9 0 0 0 20.49 17.36" />
            </svg>
            Refresh
          </button>
        }
      />

      {loading ? (
        <LoadingState message="Loading dashboard data…" />
      ) : error ? (
        <ErrorState
          icon={AlertTriangle}
          title="Unable to load dashboard"
          message={error}
          actionLabel="Retry"
          onRetry={refetch}
        />
      ) : !dashboard ? (
        <LoadingState message="Preparing overview…" />
      ) : (
        <>
          <section aria-label="Key performance indicators" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Card className="bg-card">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                    <IndianRupee className="size-5" />
                  </div>
                  <div className="flex-1" />
                </div>
                <p className="type-label mt-3 text-muted">Outstanding amount</p>
                <p className="type-heading mt-1 text-2xl font-semibold tabular-nums">{formatINR(outstandingAmount)}</p>
                <p className="type-caption mt-1 text-muted">Bills awaiting payment</p>
              </CardContent>
            </Card>

            <Card className="bg-card">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-espresso-700/15 text-espresso-600">
                    <ShoppingBag className="size-5" />
                  </div>
                  <div className="flex-1" />
                </div>
                <p className="type-label mt-3 text-muted">Active orders</p>
                <p className="type-heading mt-1 text-2xl font-semibold tabular-nums">{formatInt(dashboard.activeOrders)}</p>
                <p className="type-caption mt-1 text-muted">In progress, not yet served</p>
              </CardContent>
            </Card>

            <Card className="bg-card">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600">
                    <ClipboardList className="size-5" />
                  </div>
                  <div className="flex-1" />
                </div>
                <p className="type-label mt-3 text-muted">Active sessions</p>
                <p className="type-heading mt-1 text-2xl font-semibold tabular-nums">{formatInt(dashboard.activeSessions)}</p>
                <p className="type-caption mt-1 text-muted">Tables with open dining session</p>
              </CardContent>
            </Card>

            <Card className="bg-card">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600">
                    <Receipt className="size-5" />
                  </div>
                  <div className="flex-1" />
                </div>
                <p className="type-label mt-3 text-muted">Paid bills</p>
                <p className="type-heading mt-1 text-2xl font-semibold tabular-nums">{formatInt(paidBillsCount)}</p>
                <p className="type-caption mt-1 text-muted">Bills settled successfully</p>
              </CardContent>
            </Card>

            <Card className="bg-card">
              <CardContent className="pt-5">
                <div className="flex items-center justify-between">
                  <div className="flex size-9 items-center justify-center rounded-xl bg-blue-500/15 text-blue-600">
                    <Table2 className="size-5" />
                  </div>
                  <div className="flex-1" />
                </div>
                <p className="type-label mt-3 text-muted">Total tables</p>
                <p className="type-heading mt-1 text-2xl font-semibold tabular-nums">{formatInt(dashboard.tables.total)}</p>
                <p className="type-caption mt-1 text-muted">Seating capacity</p>
              </CardContent>
            </Card>
          </section>

          <div className="grid gap-5 xl:grid-cols-2">
            <Card className="bg-card">
              <CardHeader>
                <CardTitle className="type-section-heading">Order status</CardTitle>
                <CardDescription>Orders by status across the café</CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {orderStatusCounts.map((c) => (
                    <li key={c.status} className="rounded-2xl border border-border bg-card px-3 py-2.5 text-center">
                      <p className="type-price text-xl tabular-nums font-semibold">{formatInt(c.count)}</p>
                      <p className="type-status mt-0.5 text-muted">{c.status}</p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>

            <Card className="bg-card">
              <CardHeader>
                <CardTitle className="type-section-heading">Bill status</CardTitle>
                <CardDescription>Payment status of all bills</CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {billStatusCounts.map((c) => (
                    <li key={c.status} className="rounded-2xl border border-border bg-card px-3 py-2.5 text-center">
                      <p className="type-price text-xl tabular-nums font-semibold">{formatInt(c.count)}</p>
                      <p className="type-status mt-0.5 text-muted">{c.status}</p>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          </div>

          <Card className="bg-card">
            <CardHeader>
              <CardTitle className="type-section-heading">Table occupancy</CardTitle>
              <CardDescription>Current table status across the floor</CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="flex flex-wrap gap-2 justify-center">
                {tableStatusCounts.map((c) => (
                  <Badge key={c.status} variant="secondary" className="rounded-xl px-3 py-1.5 text-sm font-semibold">
                    <span className="tabular-nums font-bold text-foreground">{formatInt(c.count)}</span>
                    {' '}{c.status}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>

          <div className="grid gap-5 xl:grid-cols-5">
            <div className="xl:col-span-3">
              <Card className="bg-card">
                <CardHeader>
                  <CardTitle className="type-section-heading">Recent orders</CardTitle>
                  <CardDescription>Latest across all tables</CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  {recentOrders.length === 0 ? (
                    <p className="py-6 text-center text-muted">No orders yet.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[560px] border-collapse text-left">
                        <thead>
                          <tr className="type-status text-muted">
                            <th scope="col" className="py-2 pr-3 font-semibold">Order</th>
                            <th scope="col" className="py-2 pr-3 font-semibold">Table</th>
                            <th scope="col" className="py-2 pr-3 font-semibold">Items</th>
                            <th scope="col" className="py-2 pr-3 text-right font-semibold">Amount</th>
                            <th scope="col" className="py-2 pr-3 font-semibold">Status</th>
                            <th scope="col" className="py-2 font-semibold">Time</th>
                          </tr>
                        </thead>
                        <tbody>
                          {recentOrders.map((o) => (
                            <tr key={o.orderId} className="border-t border-border type-body">
                              <td className="py-2.5 pr-3 font-semibold">{o.orderNumber}</td>
                              <td className="py-2.5 pr-3 tabular-nums">{o.tableDisplay}</td>
                              <td className="py-2.5 pr-3 tabular-nums">{o.itemCount}</td>
                              <td className="type-price py-2.5 pr-3 text-right tabular-nums">{formatINR(o.total)}</td>
                              <td className="py-2.5 pr-3"><OrderStatusBadge status={o.status} /></td>
                              <td className="type-caption py-2.5 whitespace-nowrap">{new Date(o.timestamp).toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
            <div className="xl:col-span-2">
              <Card className="bg-card">
                <CardHeader>
                  <CardTitle className="type-section-heading">Financial summary</CardTitle>
                  <CardDescription>Payment overview across all bills</CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between rounded-xl bg-amber-500/10 px-3.5 py-3">
                      <span className="type-body text-muted">Outstanding</span>
                      <span className="type-heading text-2xl font-semibold tabular-nums text-amber-600">{formatINR(outstandingAmount)}</span>
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 px-3.5 py-3">
                      <span className="type-body text-muted">Paid bills</span>
                      <span className="type-heading text-2xl font-semibold tabular-nums text-emerald-600">{formatInt(paidBillsCount)}</span>
                    </div>
                    <div className="flex gap-2 ml-1">
                      {billStatusCounts.slice(0, 3).map((c) => (
                        <div key={c.status} className="flex-1 rounded-xl bg-card border border-border px-2.5 py-2 text-center">
                          <p className="type-price text-lg tabular-nums font-semibold">{formatInt(c.count)}</p>
                          <p className="type-status mt-0.5 text-muted text-[0.6875rem]">{c.status}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
