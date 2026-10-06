import { Check, Circle } from "lucide-react";
import type { OrderStatus } from "../../types";
import { cn } from "../../lib/utils";
import {
  ORDER_STAGES,
  formatOrderTime,
  stageIndex,
  stageTimestamps,
  stageTimestampsFromHistory,
} from "../../lib/orders";

interface OrderStatusTimelineProps {
  status: OrderStatus;
  placedAt: string;
  statusHistory?: Array<{
    status: string;
    timestamp: string;
  }>;
}

/* Vertical 5-stage progress timeline. Completed / current / upcoming states
   use icon + label + time (never color alone). Screen readers get an
   ordered list with aria-current on the active step.

   When statusHistory is provided, real backend timestamps are used for
   stages that have a matching history entry. Stages without a history
   entry show "Pending" — never fabricate a historical timestamp. */
export function OrderStatusTimeline({
  status,
  placedAt,
  statusHistory,
}: OrderStatusTimelineProps) {
  const current = stageIndex(status);
  const stamps = statusHistory && statusHistory.length > 0
    ? stageTimestampsFromHistory(statusHistory)
    : stageTimestamps(placedAt);

  return (
    <ol aria-label="Order progress" className="flex flex-col">
      {ORDER_STAGES.map((stage, i) => {
        const done = i < current;
        const active = i === current;
        const last = i === ORDER_STAGES.length - 1;
        return (
          <li key={stage.status} aria-current={active ? "step" : undefined} className="flex gap-3">
            <span className="flex flex-col items-center" aria-hidden>
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full border-2",
                  done && "border-success bg-success text-white",
                  active && "border-espresso-700 bg-espresso-700 text-amber-50",
                  !done && !active && "border-border bg-card text-muted",
                )}
              >
                {done ? (
                  <Check className="size-4" />
                ) : active ? (
                  <span className="size-2 rounded-full bg-current" />
                ) : (
                  <Circle className="size-3" />
                )}
              </span>
              {!last && (
                <span aria-hidden className={cn("w-0.5 flex-1 py-0.5", i < current ? "bg-success" : "bg-border")} />
              )}
            </span>
            <span className={cn("pb-5", !done && !active && "opacity-70")}>
              <span className="type-card-title flex items-center gap-2">
                {stage.label}
                {active && (
                  <span className="type-status rounded-full bg-espresso-700 px-2 py-0.5 text-amber-50">Current</span>
                )}
              </span>
              <span className="type-caption block">
                {done || active ? (
                  stamps[i] ? formatOrderTime(stamps[i]) : "Pending"
                ) : (
                  "Pending"
                )}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
