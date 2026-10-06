import { Link } from "react-router-dom";
import { AlarmClock, CheckCircle2, Clock, Receipt } from "lucide-react";
import type { TableRollup } from "../../types/kitchen";
import { formatINR } from "../../lib/utils";
import { formatOrderTime } from "../../lib/orders";
import { formatDuration, statusLabel } from "../../services/mockTableService";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Drawer } from "../ui/Drawer";
import { StatusBadge } from "../ui/StatusBadge";

interface TableDetailSheetProps {
  rollup: TableRollup | null;
  now: number;
  onClose: () => void;
  onLogBill: (tableDisplay: string) => void;
  onAcknowledgeBill: (requestId: string) => void;
  onMarkAvailable: (tableId: string) => void;
}

function badgeFor(status: TableRollup["opStatus"]): Parameters<typeof StatusBadge>[0]["status"] {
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

/* Full table detail in a side sheet: session, orders, running bill (shared
   Phase 5 math), payment state and state-appropriate actions. */
export function TableDetailSheet({
  rollup,
  now,
  onClose,
  onLogBill,
  onAcknowledgeBill,
  onMarkAvailable,
}: TableDetailSheetProps) {
  if (!rollup) return null;
  const hasUnpaid = rollup.total > 0;
  const canLogBill =
    hasUnpaid && !rollup.billRequested && rollup.payment !== "pending" && rollup.opStatus !== "completed";

  return (
    <Drawer open onClose={onClose} title={`Table ${rollup.display}`} side="right">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={badgeFor(rollup.opStatus)} />
          <span className="type-caption">
            {statusLabel(rollup.opStatus)} · {rollup.seats} seats · {rollup.area}
          </span>
        </div>

        {rollup.attention.length > 0 && (
          <div role="status" className="flex items-start gap-2 rounded-2xl bg-warning-bg/60 px-3.5 py-2.5">
            <AlarmClock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            <p className="type-body">
              <strong>Attention:</strong> {rollup.attention.join(" · ")}
            </p>
          </div>
        )}

        <section aria-label="Dining session" className="rounded-2xl border border-border p-4">
          <h3 className="type-label text-muted">Dining session</h3>
          {rollup.sessionId ? (
            <dl className="type-body mt-1.5 flex flex-col gap-1">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Session</dt>
                <dd className="font-mono text-[0.8125rem] font-semibold">{rollup.sessionId}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Dining for</dt>
                <dd className="type-price tabular-nums">
                  {rollup.occupiedSince ? formatDuration(now - new Date(rollup.occupiedSince).getTime()) : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Active orders</dt>
                <dd className="type-price tabular-nums">{rollup.activeCount}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Payment</dt>
                <dd>
                  <Badge
                    variant={
                      rollup.payment === "pending" ? "warning" : rollup.payment === "paid" ? "success" : "outline"
                    }
                  >
                    {(rollup.payment ?? "no bill").toUpperCase()}
                  </Badge>
                </dd>
              </div>
            </dl>
          ) : (
            <p className="type-body mt-1 text-muted">Table {rollup.display} is currently available.</p>
          )}
        </section>

        {rollup.activeTickets.length > 0 && (
          <section aria-label="Table orders" className="rounded-2xl border border-border p-4">
            <h3 className="type-label text-muted">Active orders</h3>
            <ul className="mt-2 flex flex-col gap-3">
              {rollup.activeTickets.map((t) => (
                <li key={t.order.id} className="border-b border-border pb-2 last:border-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="type-card-title">
                      Order {t.order.orderNumber ?? t.order.id}
                      <span className="type-caption ml-2 font-normal">
                        {formatOrderTime(new Date(t.order.placedAt))}
                      </span>
                    </p>
                    <StatusBadge status={t.order.status} />
                  </div>
                  <ul className="type-body mt-1 flex flex-col gap-0.5 text-muted">
                    {t.order.items.map((i) => (
                      <li key={i.id} className="flex justify-between gap-2">
                        <span>
                          {i.quantity} × {i.name}
                        </span>
                        <span className="tabular-nums">{formatINR(i.unitPrice * i.quantity)}</span>
                      </li>
                    ))}
                  </ul>
                  {t.order.items.some((i) => i.notes) && (
                    <p className="type-caption mt-1 rounded-lg bg-warning-bg/60 px-2 py-1 text-warning">
                      {t.order.items
                        .filter((i) => i.notes)
                        .map((i) => `${i.name}: ${i.notes ?? ""}`)
                        .join(" · ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        {hasUnpaid && (
          <section aria-label="Table running bill" className="rounded-2xl border border-border p-4">
            <h3 className="type-label flex items-center gap-1.5 text-muted">
              <Receipt className="size-4" aria-hidden />
              Running bill
            </h3>
            <dl aria-live="polite" className="type-body mt-1.5 flex flex-col gap-1">
              <div className="flex justify-between gap-2">
                <dt className="text-muted">Subtotal</dt>
                <dd className="type-price">{formatINR(rollup.subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted">GST</dt>
                <dd className="type-price">{formatINR(rollup.tax)}</dd>
              </div>
              <div className="flex justify-between gap-2 border-t border-border pt-1.5 text-base">
                <dt className="font-bold">Current total</dt>
                <dd className="type-price text-lg">{formatINR(rollup.total)}</dd>
              </div>
            </dl>
          </section>
        )}

        <div className="flex flex-col gap-2">
          {rollup.billRequested && !rollup.billRequested.acknowledged && (
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                onAcknowledgeBill(rollup.billRequested?.requestId ?? "");
              }}
              className="w-full"
            >
              <CheckCircle2 className="size-4" aria-hidden />
              Acknowledge bill request
            </Button>
          )}
          {canLogBill && (
            <Button
              variant="outline"
              size="md"
              onClick={() => {
                onLogBill(rollup.display);
              }}
              className="w-full"
            >
              Log bill request (demo)
            </Button>
          )}
          {rollup.opStatus === "completed" && rollup.sessionId && (
            <Button
              variant="outline"
              size="md"
              disabled={!rollup.tableId}
              onClick={() => {
                onMarkAvailable(rollup.tableId ?? "");
              }}
              className="w-full"
            >
              Mark available
            </Button>
          )}
          <Link
            to="/kitchen/orders"
            className="type-body inline-flex items-center justify-center gap-1.5 py-1 font-semibold text-espresso-700 hover:underline"
          >
            <Clock className="size-4" aria-hidden />
            View orders on the pass
          </Link>
        </div>
      </div>
    </Drawer>
  );
}
