import { Clock, Timer } from "lucide-react";
import type { KitchenTicket } from "../../types/kitchen";
import { cn } from "../../lib/utils";
import { formatINR } from "../../lib/utils";
import { formatOrderTime } from "../../lib/orders";
import {
  formatElapsed,
  kitchenActionFor,
  minsAgo,
  prepElapsedSecs,
  queueOf,
  ticketDelay,
} from "../../services/mockKitchenService";
import { Badge } from "../ui/Badge";
import { StatusBadge } from "../ui/StatusBadge";
import { DelayBadge } from "./DelayBadge";

interface KitchenOrderCardProps {
  ticket: KitchenTicket;
  now: number;
  onAction: (orderId: string) => void;
}

/* Dense operational order card. Order + table dominate; timer and delay
   state stay visible while preparing; timers are visual-only (aria-hidden)
   with a static screen-reader summary. */
export function KitchenOrderCard({ ticket, now, onAction }: KitchenOrderCardProps) {
  const { order } = ticket;
  const queue = queueOf(order.status);
  const action = kitchenActionFor(order.status);
  const delay = ticketDelay(ticket, now);
  const elapsedSecs = prepElapsedSecs(ticket.prepStartedAt, now);
  const isNew = queue === "new";
  const done = queue === "served";

  return (
    <article
      aria-label={`Order ${order.orderNumber ?? order.id}, table ${ticket.tableDisplay}, ${order.status}`}
      className={cn(
        "flex flex-col gap-2.5 rounded-2xl border bg-card p-4 shadow-[0_1px_2px_rgb(42_25_11/0.05),0_4px_16px_-4px_rgb(42_25_11/0.1)]",
        ticket.fresh ? "border-caramel-500 ring-2 ring-caramel-500/40" : "border-border",
        done && "opacity-75",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="type-price text-lg leading-tight">
            {order.orderNumber ?? order.id.replace("ord-", "#")}
            {ticket.fresh && (
              <span className="type-status ml-2 rounded-full bg-caramel-500 px-2 py-0.5 align-middle text-espresso-900">
                New
              </span>
            )}
          </p>
          <p className="type-caption">
            Placed {formatOrderTime(new Date(order.placedAt))} · {minsAgo(order.placedAt, now)} min ago
            {ticket.source === "customer" && " · from customer app"}
          </p>
        </div>
        <span className="flex shrink-0 flex-col items-center rounded-xl bg-espresso-700 px-3 py-1.5 text-amber-50">
          <span className="text-[0.625rem] font-bold tracking-[0.14em]">TABLE</span>
          <span className="type-price text-xl leading-none">{ticket.tableDisplay}</span>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge status={order.status} />
        <Badge variant="outline">
          <Clock className="size-3" aria-hidden />
          est {ticket.estPrepMins} min
        </Badge>
        <DelayBadge state={delay} />
      </div>

      {(queue === "preparing" || queue === "ready") && ticket.prepStartedAt && (
        <p
          aria-hidden
          className={cn(
            "type-price inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 tabular-nums",
            delay === "delayed" ? "bg-error-bg text-error" : "bg-cream-100 text-espresso-700",
          )}
        >
          <Timer className="size-4" aria-hidden />
          {formatElapsed(elapsedSecs)}
          <span className="font-sans text-[0.75rem] font-medium text-muted">/ {ticket.estPrepMins}:00</span>
        </p>
      )}
      <span className="sr-only">
        {queue === "preparing"
          ? `Preparing for about ${String(Math.floor(elapsedSecs / 60))} minutes.`
          : `Status ${order.status}.`}
      </span>

      <ul className="type-body flex flex-col gap-1 border-t border-border pt-2">
        {order.items.map((i) => (
          <li key={i.id}>
            <div className="flex justify-between gap-2">
              <span className="font-semibold">
                {i.quantity} × {i.name}
              </span>
              <span className="type-price shrink-0">{formatINR(i.unitPrice * i.quantity)}</span>
            </div>
            {i.notes && (
              <p className="type-caption mt-0.5 rounded-lg bg-warning-bg/60 px-2 py-1 text-warning">
                Special: {i.notes}
              </p>
            )}
          </li>
        ))}
      </ul>

      {isNew && (
        <p className="type-caption -mb-1">
          {order.items.reduce((n, i) => n + i.quantity, 0)} items · fire starters first, confirm shakes last.
        </p>
      )}

      {action && !done && (
        <button
          type="button"
          onClick={() => {
            onAction(order.id);
          }}
          aria-label={`${action} for order ${order.orderNumber ?? order.id}, table ${ticket.tableDisplay}`}
          className={cn(
            "mt-1 flex h-11 items-center justify-center rounded-xl text-[0.875rem] font-bold transition-colors",
            isNew
              ? "bg-espresso-700 text-amber-50 hover:bg-espresso-800"
              : queue === "preparing"
                ? "bg-caramel-500 text-espresso-900 hover:bg-caramel-400"
                : "bg-success text-white hover:brightness-110",
          )}
        >
          {action}
        </button>
      )}
      {done && <p className="type-status text-success">✓ Completed — cleared from the pass</p>}

      {queue === "preparing" && (
        <button
          type="button"
          onClick={() => {
            onAction(`delay:${order.id}`);
          }}
          aria-label={`Simulate a delay for order ${order.orderNumber ?? order.id} (demo)`}
          className="type-caption self-start rounded-md border border-dashed border-warning/60 px-2 py-0.5 text-warning hover:bg-warning-bg/50"
        >
          Demo: simulate delay
        </button>
      )}
    </article>
  );
}
