import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PackageCheck, Search, Soup } from "lucide-react";
import type { KitchenQueue } from "../../types/kitchen";
import { useKitchen } from "../../store/kitchen";
import { useNow } from "../../hooks/useNow";
import { cn } from "../../lib/utils";
import { filterTickets, isTicketDelayed, queueOf, sortTickets } from "../../services/mockKitchenService";
import { KitchenDemoControls } from "../../components/kitchen/KitchenDemoControls";
import { KitchenOrderCard } from "../../components/kitchen/KitchenOrderCard";
import { EmptyState } from "../../components/ui/States";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";

const FILTERS: Array<{ value: KitchenQueue; label: string }> = [
  { value: "all", label: "All" },
  { value: "new", label: "New" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready" },
  { value: "served", label: "Served" },
  { value: "delayed", label: "Delayed" },
];

const EMPTY_COPY: Record<KitchenQueue, { title: string; message: string }> = {
  all: { title: "No orders on the pass", message: "New tickets will land here as customers order." },
  new: { title: "All caught up", message: "No new orders are waiting for the kitchen." },
  preparing: { title: "Nothing firing", message: "No orders are currently being prepared." },
  ready: { title: "Pass is clear", message: "No orders are waiting to be served." },
  served: { title: "Nothing served yet", message: "Completed tickets will stack up here." },
  delayed: { title: "No delays", message: "Every ticket is on pace. Nice line work." },
};

/* Full order management: four queue columns (or a focused filtered list),
   search, sort, timers, delays and one-tap status actions. */
export function KitchenOrdersPage() {
  const {
    tickets,
    startPreparing,
    markReady,
    markServed,
    simulateNewOrder,
    simulateRequest,
    simulateDelay,
    resetDemo,
    refreshCustomerTickets,
  } = useKitchen();
  const now = useNow(1000);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<"auto" | "oldest" | "newest" | "delayed" | "table">("auto");
  const [loading, setLoading] = useState(true);

  const statusParam = params.get("status");
  const queue: KitchenQueue =
    statusParam === "new" ||
    statusParam === "preparing" ||
    statusParam === "ready" ||
    statusParam === "served" ||
    statusParam === "delayed"
      ? statusParam
      : "all";

  useEffect(() => {
    refreshCustomerTickets();
    const t = window.setTimeout(() => {
      setLoading(false);
    }, 550);
    return () => {
      window.clearTimeout(t);
    };
  }, [refreshCustomerTickets]);

  const setQueue = (q: KitchenQueue) => {
    if (q === "all") setParams({}, { replace: true });
    else setParams({ status: q }, { replace: true });
  };

  const visible = useMemo(() => filterTickets(tickets, { queue, query }, now), [tickets, queue, query, now]);

  const ordered = useMemo(() => {
    if (queue !== "all" || sort !== "auto") {
      const rows = [...visible];
      switch (sort) {
        case "newest":
          return rows.sort((a, b) => b.order.placedAt.localeCompare(a.order.placedAt));
        case "delayed":
          return rows.sort(
            (a, b) =>
              now -
              new Date(a.prepStartedAt ?? a.order.placedAt).getTime() -
              (now - new Date(b.prepStartedAt ?? b.order.placedAt).getTime()),
          );
        case "table":
          return rows.sort((a, b) => a.tableDisplay.localeCompare(b.tableDisplay));
        case "oldest":
          return rows.sort((a, b) => a.order.placedAt.localeCompare(b.order.placedAt));
        default:
          return sortTickets(visible, queue, now);
      }
    }
    return visible;
  }, [visible, queue, sort, now]);

  const handleAction = (id: string) => {
    if (id.startsWith("delay:")) {
      simulateDelay(id.slice("delay:".length));
      return;
    }
    const ticket = tickets.find((t) => t.order.id === id);
    if (!ticket) return;
    if (ticket.order.status === "preparing") markReady(id);
    else if (ticket.order.status === "ready") markServed(id);
    else startPreparing(id);
  };

  const columns: Array<{ key: Exclude<KitchenQueue, "all" | "delayed">; title: string }> = [
    { key: "new", title: "New" },
    { key: "preparing", title: "Preparing" },
    { key: "ready", title: "Ready" },
    { key: "served", title: "Served" },
  ];

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Orders"
        subtitle={`${String(visible.length)} ticket${visible.length === 1 ? "" : "s"} in view`}
      />

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div role="search" className="relative flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
          />
          <label htmlFor="kitchen-order-search" className="sr-only">
            Search by order, table or dish
          </label>
          <input
            id="kitchen-order-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            placeholder="Search order #, table or dish…"
            autoComplete="off"
            className="h-11 w-full rounded-2xl border border-border bg-card pr-4 pl-10 text-[0.9375rem] placeholder:text-muted/70 hover:border-espresso-500/60 [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
        {queue !== "all" && (
          <label className="type-caption flex items-center gap-2">
            Sort
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as typeof sort);
              }}
              className="h-10 rounded-xl border border-border bg-card px-2 text-[0.875rem] font-medium text-foreground"
              aria-label="Sort filtered orders"
            >
              <option value="auto">Kitchen order</option>
              <option value="oldest">Oldest first</option>
              <option value="newest">Newest first</option>
              <option value="delayed">Most delayed</option>
              <option value="table">Table number</option>
            </select>
          </label>
        )}
      </div>

      <div role="tablist" aria-label="Order queues" className="flex gap-2 overflow-x-auto pb-1">
        {FILTERS.map((f) => {
          const active = f.value === queue;
          const count =
            f.value === "all"
              ? tickets.length
              : f.value === "delayed"
                ? tickets.filter((t) => isTicketDelayed(t, now)).length
                : tickets.filter((t) => queueOf(t.order.status) === f.value).length;
          return (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setQueue(f.value);
              }}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-[0.8125rem] font-semibold whitespace-nowrap transition-all",
                active
                  ? "bg-espresso-700 text-amber-50 shadow-sm"
                  : "bg-card text-muted ring-1 ring-border ring-inset hover:text-foreground",
              )}
            >
              {f.label}
              <span
                aria-hidden
                className={cn(
                  "rounded-full px-1.5 text-[0.6875rem] font-bold tabular-nums",
                  active ? "bg-amber-50/20 text-amber-50" : "bg-cream-100 text-muted",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <LoadingState message="Loading the pass…" />
      ) : ordered.length === 0 ? (
        <EmptyState
          icon={queue === "served" ? PackageCheck : Soup}
          title={EMPTY_COPY[queue].title}
          message={EMPTY_COPY[queue].message}
        />
      ) : queue === "all" ? (
        <div className="grid items-start gap-4 xl:grid-cols-4 lg:grid-cols-2">
          {columns.map((col) => {
            const rows = sortTickets(
              visible.filter((t) => queueOf(t.order.status) === col.key),
              col.key,
              now,
            );
            return (
              <section
                key={col.key}
                aria-label={`${col.title} queue`}
                className="flex min-w-0 flex-col gap-3 rounded-2xl bg-cream-100/50 p-3"
              >
                <h2 className="type-status flex items-center justify-between px-1 text-muted">
                  {col.title}
                  <span className="rounded-full bg-card px-2 py-0.5 tabular-nums ring-1 ring-border ring-inset">
                    {rows.length}
                  </span>
                </h2>
                {rows.length === 0 ? (
                  <p className="type-caption rounded-xl bg-card px-3 py-4 text-center">Nothing here.</p>
                ) : (
                  rows.map((t) => <KitchenOrderCard key={t.order.id} ticket={t} now={now} onAction={handleAction} />)
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label={`${queue} tickets`}>
          {ordered.map((t) => (
            <KitchenOrderCard key={t.order.id} ticket={t} now={now} onAction={handleAction} />
          ))}
        </div>
      )}

      <KitchenDemoControls onNewOrder={simulateNewOrder} onNewRequest={simulateRequest} onReset={resetDemo} />
    </div>
  );
}
