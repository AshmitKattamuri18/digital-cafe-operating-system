import { useState } from "react";
import { Link } from "react-router-dom";
import { BellRing, CheckCircle2, ChevronDown, Clock, Lightbulb, Receipt, UtensilsCrossed } from "lucide-react";
import type {
  ActivityEvent,
  BusinessInsight,
  RecentOrder,
  StatusCount,
  TableUtilization,
  TopSellingItem,
} from "../../types/analytics";
import { formatOrderTime } from "../../lib/orders";
import { cn } from "../../lib/utils";
import { StatusBadge } from "../ui/StatusBadge";
import { formatINR, formatInt } from "./format";

/* Ranked items with expandable list. */
export function TopItemsList({ items }: { items: TopSellingItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? items : items.slice(0, 5);
  const max = Math.max(1, ...items.map((i) => i.quantity));
  return (
    <div>
      <ol className="flex flex-col gap-3">
        {shown.map((item, i) => (
          <li key={item.menuItemId} className="flex items-center gap-3">
            <span aria-hidden className="type-price w-6 shrink-0 text-center text-muted tabular-nums">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <p className="type-card-title truncate">{item.itemName}</p>
                <p className="type-price shrink-0 tabular-nums">{formatINR(item.revenue)}</p>
              </div>
              <div
                className="mt-1 h-1.5 overflow-hidden rounded-full bg-cream-100"
                role="img"
                aria-label={`${item.itemName}: ${String(item.quantity)} sold`}
              >
                <div
                  className="h-full rounded-full bg-caramel-500"
                  style={{ width: `${String((item.quantity / max) * 100)}%` }}
                />
              </div>
              <p className="type-caption mt-0.5">
                {formatInt(item.quantity)} sold · {item.categoryName}
              </p>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex items-center gap-3">
        {items.length > 5 && (
          <button
            type="button"
            onClick={() => {
              setExpanded((v) => !v);
            }}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-espresso-700 hover:underline"
          >
            {expanded ? "Show less" : `View all ${String(items.length)}`}
            <ChevronDown aria-hidden className={cn("size-4 transition-transform", expanded && "rotate-180")} />
          </button>
        )}
        <Link
          to="/owner/menu"
          className="text-[0.8125rem] font-semibold text-muted hover:text-foreground hover:underline"
        >
          Manage menu
        </Link>
      </div>
    </div>
  );
}

/* Recent orders table (scrolls horizontally on small screens). */
export function RecentOrdersTable({ orders }: { orders: RecentOrder[] }) {
  return (
    <div className="overflow-x-auto" role="region" aria-label="Recent orders" tabIndex={0}>
      <table className="w-full min-w-[560px] border-collapse text-left">
        <thead>
          <tr className="type-status text-muted">
            <th scope="col" className="py-2 pr-3 font-semibold">
              Order
            </th>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Table
            </th>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Items
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">
              Amount
            </th>
            <th scope="col" className="py-2 pr-3 font-semibold">
              Status
            </th>
            <th scope="col" className="py-2 font-semibold">
              Time
            </th>
          </tr>
        </thead>
        <tbody>
          {orders.map((o) => (
            <tr key={o.orderId} className="border-t border-border type-body">
              <td className="py-2.5 pr-3 font-semibold">{o.orderNumber}</td>
              <td className="py-2.5 pr-3 tabular-nums">{o.tableDisplay}</td>
              <td className="py-2.5 pr-3 tabular-nums">{o.itemCount}</td>
              <td className="type-price py-2.5 pr-3 text-right tabular-nums">{formatINR(o.total)}</td>
              <td className="py-2.5 pr-3">
                <StatusBadge
                  status={
                    o.status === "Completed"
                      ? "closed"
                      : o.status === "Served"
                        ? "served"
                        : o.status === "Ready"
                          ? "ready"
                          : "preparing"
                  }
                />
              </td>
              <td className="type-caption py-2.5 whitespace-nowrap">{formatOrderTime(new Date(o.timestamp))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const ACTIVITY_ICON = {
  served: UtensilsCrossed,
  paid: Receipt,
  assistance: BellRing,
  completed: CheckCircle2,
} as const;

export function ActivityFeed({ events }: { events: ActivityEvent[] }) {
  return (
    <ol className="flex flex-col" aria-label="Recent activity">
      {events.map((e) => {
        const Icon = ACTIVITY_ICON[e.kind];
        return (
          <li key={e.id} className="flex gap-3 border-b border-border py-2.5 last:border-0">
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-cream-100 text-espresso-600"
              aria-hidden
            >
              <Icon className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="type-body">{e.message}</p>
              <p className="type-caption flex items-center gap-1">
                <Clock className="size-3" aria-hidden />
                {formatOrderTime(new Date(e.timestamp))}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function InsightsPanel({ insights }: { insights: BusinessInsight[] }) {
  return (
    <ul className="flex flex-col gap-2.5" aria-label="Business insights">
      {insights.map((ins) => (
        <li key={ins.id} className="flex items-start gap-2.5 rounded-2xl bg-cream-100/70 px-3.5 py-2.5">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-caramel-600" aria-hidden />
          <p className="type-body">{ins.message}</p>
        </li>
      ))}
    </ul>
  );
}

export function TableUtilCard({ util }: { util: TableUtilization }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end justify-between gap-2">
        <p className="type-price text-3xl tabular-nums">{util.utilizationPct}%</p>
        <p className="type-caption text-right">
          {util.occupiedNow} occupied · {util.availableNow} available · {util.totalTables} total
        </p>
      </div>
      <div
        className="h-2.5 overflow-hidden rounded-full bg-cream-100"
        role="img"
        aria-label={`Table utilization ${String(util.utilizationPct)} percent`}
      >
        <div className="h-full rounded-full bg-espresso-700" style={{ width: `${String(util.utilizationPct)}%` }} />
      </div>
      <div>
        <p className="type-label text-muted">Busiest tables</p>
        <ul className="mt-1 flex flex-col gap-1">
          {util.busiest.map((b) => (
            <li key={b.tableDisplay} className="type-body flex justify-between gap-2">
              <span>
                Table {b.tableDisplay} · {b.sharePct.toFixed(1)}% of revenue
              </span>
              <span className="type-price tabular-nums">{formatINR(b.revenue)}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const DOT: Record<string, string> = {
  "Order Placed": "bg-muted",
  Preparing: "bg-info",
  Ready: "bg-caramel-500",
  Served: "bg-success",
  Completed: "bg-espresso-700",
};

export function StatusOverviewGrid({ counts }: { counts: StatusCount[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="Order status overview, today">
      {counts.map((c) => (
        <li key={c.status} className="rounded-2xl border border-border bg-card px-3 py-2.5 text-center">
          <span aria-hidden className={cn("mx-auto mb-1 block size-2 rounded-full", DOT[c.status] ?? "bg-muted")} />
          <p className="type-price text-xl tabular-nums">{formatInt(c.count)}</p>
          <p className="type-status text-muted">{c.status}</p>
        </li>
      ))}
    </ul>
  );
}
