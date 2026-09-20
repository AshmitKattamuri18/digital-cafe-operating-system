import { useState, useMemo } from 'react';
import { ScrollText, Loader2 } from 'lucide-react';
import { useOwnerOrders } from '../../hooks/useOwnerOrders';
import { formatINR } from '../../components/owner/format';
import { Card, CardContent } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { LoadingState } from '../../components/ui/LoadingState';
import { ErrorState } from '../../components/ui/States';
import { EmptyState } from '../../components/ui/States';
import { PageHeader } from '../../components/ui/PageHeader';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';

const ORDER_STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'ORDER_PLACED', label: 'Order placed' },
  { value: 'KITCHEN_RECEIVED', label: 'Kitchen received' },
  { value: 'PREPARING', label: 'Preparing' },
  { value: 'READY', label: 'Ready' },
  { value: 'SERVED', label: 'Served' },
  { value: 'PAID', label: 'Paid' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function backendStatus(status: string): string {
  switch (status) {
    case 'ORDER_PLACED': return 'Order placed';
    case 'KITCHEN_RECEIVED': return 'Kitchen received';
    case 'PREPARING': return 'Preparing';
    case 'READY': return 'Ready';
    case 'SERVED': return 'Served';
    case 'PAID': return 'Paid';
    case 'CANCELLED': return 'Cancelled';
    default: return status;
  }
}

export function OwnerOrdersPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const { loading, error, orders, refetch } = useOwnerOrders({
    status: status || undefined,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) => {
      const tableNum = o.tableNumber != null ? String(o.tableNumber) : '';
      const orderNum = o.orderNumber.toLowerCase();
      return orderNum.includes(q) || tableNum.includes(q);
    });
  }, [orders, search]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [filtered]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Orders"
        subtitle="Every order across the floor, newest first — live from the owner backend."
        actions={
          <button
            type="button"
            onClick={refetch}
            className="inline-flex items-center gap-1.5 rounded-lg bg-espresso-800 px-3 py-1.5 text-sm font-semibold text-amber-50 transition-colors hover:bg-espresso-700"
          >
            <Loader2 className="size-3.5 animate-spin" />
            Refresh
          </button>
        }
      />

      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        <Input
          label="Search"
          type="search"
          placeholder="Order number or table…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:max-w-xs"
        />
        <Select
          label="Status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          options={ORDER_STATUS_OPTIONS}
          className="sm:max-w-xs"
        />
      </div>

      {loading && orders.length === 0 ? (
        <LoadingState message="Loading orders…" />
      ) : error ? (
        <ErrorState
          icon={ScrollText}
          title="Unable to load orders"
          message={error}
          actionLabel="Retry"
          onRetry={refetch}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ScrollText}
          title="No orders found"
          message={search ? "Try a different search." : "No orders match the selected status."}
        />
      ) : (
        <div className="flex flex-col gap-2">
          {sorted.map((o) => (
            <Card key={o.id}>
              <CardContent className="flex items-center justify-between gap-3 pt-3 pb-3">
                <div className="min-w-0">
                  <p className="type-card-title">
                    Order {o.orderNumber} ·{' '}
                    {o.tableNumber != null ? `Table ${String(o.tableNumber).padStart(2, '0')}` : 'No table'}
                  </p>
                  <p className="type-caption">
                    {o.itemCount} item{o.itemCount !== 1 ? 's' : ''} · {formatINR(o.total ?? 0)}
                    {o.diningSessionId != null ? ` · Session ${o.diningSessionId.slice(0, 8)}…` : ''}
                  </p>
                </div>
                <StatusBadge status={backendStatus(o.status)} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {orders.length > 0 && (
        <p className="type-caption text-muted">
          Showing {filtered.length} of {orders.length} order{orders.length !== 1 ? 's' : ''}.
        </p>
      )}
    </div>
  );
}
