import { useState, useMemo } from 'react';
import { Receipt, Loader2 } from 'lucide-react';
import { useOwnerBills } from '../../hooks/useOwnerBills';
import { formatINR } from '../../components/owner/format';
import { Card, CardContent } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { LoadingState } from '../../components/ui/LoadingState';
import { ErrorState } from '../../components/ui/States';
import { EmptyState } from '../../components/ui/States';
import { PageHeader } from '../../components/ui/PageHeader';
import { Input } from '../../components/ui/Input';

const BILL_STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'UNPAID', label: 'Unpaid' },
  { value: 'PAYMENT_PENDING', label: 'Payment pending' },
  { value: 'PAID', label: 'Paid' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function backendStatus(status: string): string {
  switch (status) {
    case 'UNPAID': return 'Unpaid';
    case 'PAYMENT_PENDING': return 'Payment pending';
    case 'PAID': return 'Paid';
    case 'CANCELLED': return 'Cancelled';
    default: return status;
  }
}

export function OwnerBillsPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const { loading, error, bills, refetch } = useOwnerBills({
    status: status || undefined,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bills;
    return bills.filter((b) => {
      const tableNum = b.tableNumber != null ? String(b.tableNumber) : '';
      const billNum = b.billNumber.toLowerCase();
      return billNum.includes(q) || tableNum.includes(q);
    });
  }, [bills, search]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime());
  }, [filtered]);

  const outstanding = bills
    .filter((b) => b.status === 'UNPAID' || b.status === 'PAYMENT_PENDING')
    .reduce((sum, b) => sum + (b.total ?? 0), 0);
  const paidTotal = bills
    .filter((b) => b.status === 'PAID')
    .reduce((sum, b) => sum + (b.total ?? 0), 0);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Bills"
        subtitle="Payment status of all bills — live from the owner backend."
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

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="pt-3 pb-3">
            <p className="type-price text-xl tabular-nums">{bills.length}</p>
            <p className="type-status text-muted">Total bills</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-3 pb-3">
            <p className="type-price text-xl tabular-nums text-amber-600">{formatINR(outstanding)}</p>
            <p className="type-status text-muted">Outstanding</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-3 pb-3">
            <p className="type-price text-xl tabular-nums text-emerald-600">{formatINR(paidTotal)}</p>
            <p className="type-status text-muted">Paid value</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-3 pb-3">
            <p className="type-price text-xl tabular-nums">
              {bills.filter((b) => b.status === 'PAID').length}
            </p>
            <p className="type-status text-muted">Bills settled</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        <Input
          label="Search"
          type="search"
          placeholder="Bill number or table…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:max-w-xs"
        />
        <select
          className="h-11 rounded-2xl border border-border bg-card pr-8 pl-3 text-[0.875rem] font-semibold text-foreground focus:border-espresso-500 focus:ring-1 focus:ring-espresso-500 sm:max-w-xs"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by bill status"
        >
          {BILL_STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {loading && bills.length === 0 ? (
        <LoadingState message="Loading bills…" />
      ) : error ? (
        <ErrorState
          icon={Receipt}
          title="Unable to load bills"
          message={error}
          actionLabel="Retry"
          onRetry={refetch}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No bills found"
          message={search ? "Try a different search." : "No bills match the selected status."}
        />
      ) : (
        <div className="flex flex-col gap-2">
          {sorted.map((b) => (
            <Card key={b.id}>
              <CardContent className="flex items-center justify-between gap-3 pt-3 pb-3">
                <div className="min-w-0">
                  <p className="type-card-title">
                    Bill {b.billNumber} ·{' '}
                    {b.tableNumber != null ? `Table ${String(b.tableNumber).padStart(2, '0')}` : 'No table'}
                  </p>
                  <p className="type-caption">
                    {formatINR(b.total ?? 0)}
                    {b.gst != null ? ` · GST {formatINR(b.gst)}` : ''}
                    {b.payment ? ` · Paid via ${b.payment.method}` : ''}
                    {b.paidAt ? ` · {new Date(b.paidAt).toLocaleString()}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {b.payment && (
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${b.payment.status === 'SUCCESSFUL' ? 'bg-success/10 text-success' : 'bg-border text-muted'}`}>
                      {b.payment.status}
                    </span>
                  )}
                  <StatusBadge status={backendStatus(b.status)} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {bills.length > 0 && (
        <p className="type-caption text-muted">
          Showing {filtered.length} of {bills.length} bill{bills.length !== 1 ? 's' : ''}.
        </p>
      )}
    </div>
  );
}
