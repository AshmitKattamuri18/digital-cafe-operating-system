import { useEffect, useMemo, useState } from 'react';
import { Table2, Loader2 } from 'lucide-react';
import { useOwnerTables } from '../../hooks/useOwnerTables';
import { useSocket } from '../../hooks/useSocket';
import { SOCKET_EVENTS } from '../../hooks/socketEvents';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { LoadingState } from '../../components/ui/LoadingState';
import { ErrorState } from '../../components/ui/States';
import { EmptyState } from '../../components/ui/States';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, CardContent } from '../../components/ui/Card';
import { formatINR } from '../../components/owner/format';

function backendTableStatus(status: string): string {
  switch (status) {
    case 'AVAILABLE': return 'Available';
    case 'OCCUPIED': return 'Occupied';
    case 'ORDERING': return 'Ordering';
    case 'PREPARING': return 'Preparing';
    case 'READY': return 'Ready';
    case 'PAYMENT_PENDING': return 'Payment pending';
    case 'PAID': return 'Paid';
    default: return status;
  }
}

export function OwnerTablesPage() {
  const { loading, error, tables, refetch } = useOwnerTables();
  const { on, off, connected } = useSocket();
  const [activeRefresh, setActiveRefresh] = useState(0);

  useEffect(() => {
    const handleTableStatus = () => setActiveRefresh((n) => n + 1);
    on(SOCKET_EVENTS.TABLE_STATUS_CHANGED, handleTableStatus);
    return () => off(SOCKET_EVENTS.TABLE_STATUS_CHANGED, handleTableStatus);
  }, [on, off]);

  useEffect(() => {
    if (activeRefresh > 0) {
      refetch();
    }
  }, [activeRefresh, refetch]);

  const sorted = useMemo(() => {
    return [...tables].sort((a, b) => a.tableNumber - b.tableNumber);
  }, [tables]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Tables"
        subtitle="Floor plan and seating layout — live from the owner backend."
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

      {loading && tables.length === 0 ? (
        <LoadingState message="Loading tables…" />
      ) : error ? (
        <ErrorState
          icon={Table2}
          title="Unable to load tables"
          message={error}
          actionLabel="Retry"
          onRetry={refetch}
        />
      ) : tables.length === 0 ? (
        <EmptyState
          icon={Table2}
          title="No tables configured"
          message="No tables found for this café. Add tables through the database or admin tooling."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
            {sorted.map((t) => {
              const session = t.activeSession;
              return (
                <Card key={t.id}>
                  <CardContent className="flex flex-col items-center gap-1.5 pt-4 text-center">
                    <span className="type-price text-2xl">{String(t.tableNumber).padStart(2, '0')}</span>
                    <span className="type-caption">{t.status}</span>
                    <StatusBadge status={backendTableStatus(t.status)} />
                    {session ? (
                      <div className="mt-1 flex flex-col gap-0.5 text-xs text-muted">
                        <p>Session {session.id.slice(0, 8)}…</p>
                        <p>{session.orderCount} order{session.orderCount !== 1 ? 's' : ''}</p>
                        {session.billTotal != null ? (
                          <p>{formatINR(session.billTotal)} · {session.billStatus}</p>
                        ) : (
                          <p>No bill yet</p>
                        )}
                      </div>
                    ) : (
                      <p className="type-caption text-emerald-600">No active session</p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
          {connected && (
            <p className="type-caption text-muted">
              Realtime updates active — table status changes refresh this view automatically.
            </p>
          )}
        </>
      )}
    </div>
  );
}
