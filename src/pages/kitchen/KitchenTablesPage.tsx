import { useMemo, useState } from "react";
import { AlarmClock, Search, Table2 } from "lucide-react";
import type { FloorTableStatus, TableRollup } from "../../types/kitchen";
import { useKitchen } from "../../store/kitchen";
import { useNow } from "../../hooks/useNow";
import { cn, formatINR } from "../../lib/utils";
import {
  buildBackendTableRollups,
  filterTables,
  formatDuration,
  sortTables,
  statusLabel,
  type TableFilter,
  type TableSort,
} from "../../services/mockTableService";
import { TableDetailSheet } from "../../components/kitchen/TableDetailSheet";
import { Card, CardContent } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/States";
import { PageHeader } from "../../components/ui/PageHeader";
import { Select } from "../../components/ui/Select";
import { Skeleton } from "../../components/ui/Skeleton";
import { StatusBadge } from "../../components/ui/StatusBadge";

const STATUS_FILTERS: Array<{ value: TableFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "attention", label: "Attention" },
  { value: "available", label: "Available" },
  { value: "ordering", label: "Ordering" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready" },
  { value: "bill_requested", label: "Bill requested" },
  { value: "payment_pending", label: "Payment pending" },
  { value: "occupied", label: "Occupied" },
  { value: "completed", label: "Completed" },
];

function badgeFor(status: FloorTableStatus): Parameters<typeof StatusBadge>[0]["status"] {
  switch (status) {
    case "ordering":
      return "confirmed";
    case "preparing":
      return "preparing";
    case "ready":
      return "ready";
    case "bill_requested":
      return "open";
    case "payment_pending":
      return "acknowledged";
    case "completed":
      return "closed";
    case "available":
      return "available";
    case "occupied":
      return "occupied";
    case "reserved":
      return "reserved";
    default:
      return "needs_cleanup";
  }
}

/* Floor operations: searchable/filterable 20-table grid with attention
   triage and a detail sheet per table (session, orders, shared bill math).
   Tables are fetched from the real backend API; operational rollups combine
   backend table status with kitchen ticket/request state. */
export function KitchenTablesPage() {
  const { tickets, requests, acknowledgeRequest, markTableAvailable } = useKitchen();
  const now = useNow(1000);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<TableFilter>("all");
  const [sort, setSort] = useState<TableSort>("number");
  const [selected, setSelected] = useState<string | null>(null);

  const { tables: backendTables, loading: tablesLoading } = useKitchen();

  const loading = tablesLoading;

  const all = useMemo(
    () => buildBackendTableRollups({ backendTables, tickets, requests, now }),
    [backendTables, tickets, requests, now],
  );
  const rollups = useMemo(
    () => sortTables(filterTables(all, { status: filter, query }), sort),
    [all, filter, query, sort],
  );
  const attentionCount = all.filter((r) => r.attention.length > 0).length;
  const selectedRollup: TableRollup | null = all.find((r) => r.tableId === selected) ?? null;

  if (loading) {
    return (
      <div className="flex flex-col gap-4" aria-label="Loading tables">
        <Skeleton className="h-10 w-56" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
          {Array.from({ length: 10 }).map((_, i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Tables"
        subtitle={`${String(backendTables.length)} tables · ${String(attentionCount)} needing attention`}
      />

      {attentionCount > 0 && (
        <div role="status" className="flex items-start gap-2 rounded-2xl bg-warning-bg/60 px-4 py-3">
          <AlarmClock className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden />
          <p className="type-body">
            <strong>
              {attentionCount} table{attentionCount === 1 ? "" : "s"} need{attentionCount === 1 ? "s" : ""} attention
            </strong>
            {" — "}
            {rollups
              .filter((r) => r.attention.length > 0)
              .slice(0, 4)
              .map((r) => `T${r.display} (${r.attention[0]})`)
              .join(" · ")}
            {attentionCount > 4 && ` · +${String(attentionCount - 4)} more`}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div role="search" className="relative flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
          />
          <label htmlFor="table-search" className="sr-only">
            Search by table, order or session
          </label>
          <input
            id="table-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            placeholder="Search table, order # or session…"
            autoComplete="off"
            className="h-11 w-full rounded-2xl border border-border bg-card pr-4 pl-10 text-[0.9375rem] placeholder:text-muted/70 hover:border-espresso-500/60 [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
        <div className="w-full lg:w-52">
          <Select
            label="Sort tables"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as TableSort);
            }}
            options={[
              { value: "number", label: "Table number" },
              { value: "attention", label: "Attention first" },
              { value: "occupied", label: "Longest occupied" },
              { value: "bill", label: "Highest bill" },
              { value: "orders", label: "Most active orders" },
            ]}
          />
        </div>
      </div>

      <div role="tablist" aria-label="Table status filter" className="flex gap-2 overflow-x-auto pb-1">
        {STATUS_FILTERS.map((f) => {
          const active = f.value === filter;
          return (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setFilter(f.value);
              }}
              className={cn(
                "shrink-0 rounded-full px-4 py-2 text-[0.8125rem] font-semibold whitespace-nowrap transition-all",
                active
                  ? "bg-espresso-700 text-amber-50 shadow-sm"
                  : "bg-card text-muted ring-1 ring-border ring-inset hover:text-foreground",
              )}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      {rollups.length === 0 ? (
        <EmptyState
          icon={Table2}
          title="No tables match your search"
          message="Try a different table number, order or session — or clear the status filter."
        />
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
          {rollups.map((r) => (
            <Card
              key={r.tableId}
              className={cn(
                r.attention.length > 0 ? "border-warning/60" : r.activeCount > 0 ? "border-espresso-500/50" : undefined,
              )}
            >
              <CardContent className="flex flex-col gap-1.5 pt-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="type-price text-2xl tabular-nums">{r.display}</span>
                  {r.attention.length > 0 ? (
                    <span
                      role="img"
                      aria-label={`Attention required: ${r.attention.join(", ")}`}
                      title={r.attention.join(" · ")}
                      className="flex size-6 items-center justify-center rounded-full bg-warning text-white"
                    >
                      <AlarmClock className="size-3.5" aria-hidden />
                    </span>
                  ) : (
                    <Table2 className="size-4 text-muted" aria-hidden />
                  )}
                </div>
                <StatusBadge status={badgeFor(r.opStatus)} />
                <p className="type-caption">
                  {statusLabel(r.opStatus)} · {r.seats} seats
                </p>
                {r.activeCount > 0 && (
                  <p className="type-caption font-semibold text-foreground tabular-nums">
                    {r.activeCount} active · {formatINR(r.total)}
                  </p>
                )}
                {r.occupiedSince && (
                  <p className="type-caption tabular-nums">
                    Dining {formatDuration(now - new Date(r.occupiedSince).getTime())}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelected(r.tableId);
                  }}
                  aria-label={`Open details for table ${r.display}, ${statusLabel(r.opStatus)}`}
                  aria-haspopup="dialog"
                  className="mt-1 h-9 rounded-xl bg-cream-100 text-[0.8125rem] font-semibold text-espresso-700 transition-colors hover:bg-cream-200"
                >
                  View details
                </button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <p className="type-caption">
        Status is table-level operations (ordering → preparing → ready → bill → payment), distinct from per-order
        kitchen firing states on the pass.
      </p>

      <TableDetailSheet
        rollup={selectedRollup}
        now={now}
        onClose={() => {
          setSelected(null);
        }}
        onAcknowledgeBill={(requestId) => {
          acknowledgeRequest(requestId);
        }}
        onLogBill={() => {
          // Bill requests are created by the customer/waiter flow.
        }}
        onMarkAvailable={(tableId) => {
          markTableAvailable(tableId);
          setSelected(null);
        }}
      />
    </div>
  );
}
