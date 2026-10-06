import { useState, useMemo } from 'react';
import { Users, Loader2 } from 'lucide-react';
import { useOwnerSessions } from '../../hooks/useOwnerSessions';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { LoadingState } from '../../components/ui/LoadingState';
import { ErrorState } from '../../components/ui/States';
import { EmptyState } from '../../components/ui/States';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';

const SESSION_STATUS_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'ACTIVE', label: 'Active' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function backendStatus(status: string): string {
  switch (status) {
    case 'ACTIVE': return 'Active';
    case 'COMPLETED': return 'Completed';
    case 'CANCELLED': return 'Cancelled';
    default: return status;
  }
}

export function OwnerSessionsPage() {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const { loading, error, sessions, refetch } = useOwnerSessions({
    status: status || undefined,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) => {
      const tableNum = s.tableNumber != null ? String(s.tableNumber) : '';
      const sessionId = s.id.slice(0, 8).toLowerCase();
      return tableNum.includes(q) || sessionId.includes(q);
    });
  }, [sessions, search]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime());
  }, [filtered]);

  const activeCount = sessions.filter((s) => s.status === 'ACTIVE').length;
  const completedCount = sessions.filter((s) => s.status === 'COMPLETED').length;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Dining sessions"
        subtitle="Active and historical dining sessions — live from the owner backend."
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
            <p className="type-price text-xl tabular-nums">{sessions.length}</p>
            <p className="type-status text-muted">Total sessions</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-3 pb-3">
            <p className="type-price text-xl tabular-nums text-emerald-600">{activeCount}</p>
            <p className="type-status text-muted">Active now</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-3 pb-3">
            <p className="type-price text-xl tabular-nums text-amber-600">{completedCount}</p>
            <p className="type-status text-muted">Completed</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-3 pb-3">
            <p className="type-price text-xl tabular-nums">
              {sessions.reduce((sum, s) => sum + (s.orderCount || 0), 0)}
            </p>
            <p className="type-status text-muted">Total orders</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        <Input
          label="Search"
          type="search"
          placeholder="Table number or session ID…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full sm:max-w-xs"
        />
        <select
          className="h-11 rounded-2xl border border-border bg-card pr-8 pl-3 text-[0.875rem] font-semibold text-foreground focus:border-espresso-500 focus:ring-1 focus:ring-espresso-500 sm:max-w-xs"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Filter by session status"
        >
          {SESSION_STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {loading && sessions.length === 0 ? (
        <LoadingState message="Loading sessions…" />
      ) : error ? (
        <ErrorState
          icon={Users}
          title="Unable to load sessions"
          message={error}
          actionLabel="Retry"
          onRetry={refetch}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No sessions found"
          message={search ? "Try a different search." : "No sessions match the selected status."}
        />
      ) : (
        <div className="flex flex-col gap-2">
          {sorted.map((s) => (
            <Card key={s.id}>
              <CardContent className="flex items-center justify-between gap-3 pt-3 pb-3">
                <div className="min-w-0">
                  <p className="type-card-title">
                    Session {s.id.slice(0, 8)}… ·{' '}
                    {s.tableNumber != null ? `Table ${String(s.tableNumber).padStart(2, '0')}` : 'No table'}
                  </p>
                  <p className="type-caption">
                    {s.orderCount} order{s.orderCount !== 1 ? 's' : ''}
                    {s.runningTotal != null ? ` · {formatINR(s.runningTotal)}` : ''}
                    {s.completedAt ? ` · Completed ${new Date(s.completedAt).toLocaleString()}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {s.billStatus != null && (
                    <Badge variant={s.billStatus === 'PAID' ? 'success' : s.billStatus === 'PAYMENT_PENDING' ? 'warning' : 'outline'}>
                      {s.billStatus}
                    </Badge>
                  )}
                  <StatusBadge status={backendStatus(s.status)} />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {sessions.length > 0 && (
        <p className="type-caption text-muted">
          Showing {filtered.length} of {sessions.length} session{sessions.length !== 1 ? 's' : ''}.
        </p>
      )}
    </div>
  );
}
