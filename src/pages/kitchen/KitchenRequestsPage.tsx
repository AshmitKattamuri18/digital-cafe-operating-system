import { useMemo, useState } from "react";
import { BellRing, CheckCheck, ChevronDown, Flag, Search } from "lucide-react";
import type { StaffRequest } from "../../types/kitchen";
import { useKitchen } from "../../store/kitchen";
import { formatOrderTime } from "../../lib/orders";
import { cn } from "../../lib/utils";
import { tableDisplayFromTableId } from "../../services/mockKitchenService";
import { Badge } from "../../components/ui/Badge";
import { Card, CardContent } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/States";
import { PageHeader } from "../../components/ui/PageHeader";
import { StatusBadge } from "../../components/ui/StatusBadge";

type RequestFilter = "all" | "open" | "acknowledged" | "resolved";

function RequestRow({
  request,
  onAck,
  onResolve,
}: {
  request: StaffRequest;
  onAck: () => void;
  onResolve: () => void;
}) {
  const table = tableDisplayFromTableId(request.tableId);
  const pending = request.status === "open";
  const high = request.priority === "high";
  return (
    <Card className={pending ? "border-warning/50" : undefined}>
      <CardContent className="flex items-start gap-3 pt-4">
        <span
          aria-hidden
          className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${pending ? "bg-warning-bg text-warning" : "bg-cream-100 text-muted"}`}
        >
          <Flag className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="type-card-title">
              Table {table} · <span className="capitalize">{request.type.replace("_", " ")}</span>
            </p>
            <StatusBadge status={request.status} />
            <Badge variant={high ? "error" : "outline"}>
              <Flag className="size-3" aria-hidden />
              {high ? "High priority" : "Normal priority"}
            </Badge>
          </div>
          <p className="type-body mt-0.5">{request.note ?? "No message."}</p>
          <dl className="type-caption mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
            <span>
              <dt className="sr-only">Request ID</dt>
              <dd>{request.id}</dd>
            </span>
            <span>
              <dt className="sr-only">Created</dt>
              <dd>Created {formatOrderTime(new Date(request.createdAt))}</dd>
            </span>
            {request.acknowledgedAt && (
              <span>
                <dt className="sr-only">Acknowledged</dt>
                <dd>Acked {formatOrderTime(new Date(request.acknowledgedAt))}</dd>
              </span>
            )}
            {request.resolvedAt && (
              <span>
                <dt className="sr-only">Resolved</dt>
                <dd>Resolved {formatOrderTime(new Date(request.resolvedAt))}</dd>
              </span>
            )}
          </dl>
          {(pending || request.status === "acknowledged") && (
            <div className="mt-2 flex gap-2">
              {pending && (
                <button
                  type="button"
                  onClick={onAck}
                  aria-label={`Acknowledge ${request.type} request from table ${table}`}
                  className="h-9 rounded-xl bg-espresso-700 px-4 text-[0.8125rem] font-semibold text-amber-50 hover:bg-espresso-800"
                >
                  Acknowledge
                </button>
              )}
              <button
                type="button"
                onClick={onResolve}
                aria-label={`Resolve ${request.type} request from table ${table}`}
                className="h-9 rounded-xl bg-cream-100 px-4 text-[0.8125rem] font-semibold text-espresso-700 hover:bg-cream-200"
              >
                Resolve
              </button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

/* Waiter/staff requests: priority, lifecycle timestamps, search and status
   filters — pending queue plus same-session history. */
export function KitchenRequestsPage() {
  const kitchen = useKitchen();
  const { requests, acknowledgeRequest, resolveRequest } = kitchen;
  const [filter, setFilter] = useState<RequestFilter>("all");
  const [query, setQuery] = useState("");

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return requests
      .filter((r) => filter === "all" || r.status === filter)
      .filter(
        (r) =>
          !q ||
          [r.id, r.note ?? "", r.type, `table ${tableDisplayFromTableId(r.tableId)}`]
            .join(" ")
            .toLowerCase()
            .includes(q),
      )
      .sort((a, b) => {
        if (a.status === "open" && b.status !== "open") return -1;
        if (b.status === "open" && a.status !== "open") return 1;
        if (a.priority !== b.priority) return a.priority === "high" ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [requests, filter, query]);

  const pending = kitchen.requests.filter((r) => r.status === "open");

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Waiter requests"
        subtitle={`${String(pending.length)} pending · ${String(kitchen.requests.length - pending.length)} handled this session`}
        actions={
          <button
            type="button"
            disabled
            className="flex h-10 items-center gap-1.5 rounded-xl border border-dashed border-warning/60 px-3 text-[0.8125rem] font-semibold text-warning hover:bg-warning-bg/50"
          >
            <BellRing className="size-4" aria-hidden />
            Demo: new request
          </button>
        }
      />

      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div role="search" className="relative flex-1">
          <Search
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted"
          />
          <label htmlFor="request-search" className="sr-only">
            Search requests by table, message or ID
          </label>
          <input
            id="request-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
            placeholder="Search table, message or request ID…"
            autoComplete="off"
            className="h-11 w-full rounded-2xl border border-border bg-card pr-4 pl-10 text-[0.9375rem] placeholder:text-muted/70 hover:border-espresso-500/60 [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
        <label className="type-caption flex items-center gap-2">
          Status
          <span className="relative">
            <select
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value as RequestFilter);
              }}
              aria-label="Filter requests by status"
              className="h-10 appearance-none rounded-xl border border-border bg-card pr-8 pl-3 text-[0.875rem] font-medium text-foreground"
            >
              <option value="all">All</option>
              <option value="open">Pending</option>
              <option value="acknowledged">Acknowledged</option>
              <option value="resolved">Resolved</option>
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted"
            />
          </span>
        </label>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={CheckCheck}
          title={query ? "No requests match your search" : "No requests in this view"}
          message={
            query
              ? "Try a different table number, message or request ID."
              : filter === "open"
                ? "The floor is quiet — new calls will land here."
                : "Acknowledged and resolved requests stay visible here for the session."
          }
        />
      ) : (
        <div className={cn("flex flex-col gap-3", filter === "all" && "pt-1")}>
          {visible.map((r) => (
            <RequestRow
              key={r.id}
              request={r}
              onAck={() => {
                acknowledgeRequest(r.id);
              }}
              onResolve={() => {
                resolveRequest(r.id);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
