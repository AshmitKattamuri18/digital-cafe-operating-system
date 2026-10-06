import { Link } from "react-router-dom";
import { Receipt } from "lucide-react";
import type { Order } from "../../types";
import { formatINR } from "../../lib/utils";
import { estimatePrepForOrder } from "../../lib/cart";
import { formatOrderTime, minsInStage, stageLabel } from "../../lib/orders";
import { Drawer } from "../ui/Drawer";
import type { MenuItem } from "../../types";
import { Badge } from "../ui/Badge";
import { StatusBadge } from "../ui/StatusBadge";
import { OrderStatusTimeline } from "./OrderStatusTimeline";

interface OrderDetailSheetProps {
  order: Order | null;
  tableDisplay: string | null;
  loaded: boolean;
  search: string;
  onClose: () => void;
  liveMenuItems?: MenuItem[];
}

/* Full order detail in a bottom sheet: timeline, items, totals, prep
   estimate. Real backend data — no demo/mock progression controls. */
export function OrderDetailSheet({
  order,
  tableDisplay,
  loaded,
  search,
  onClose,
  liveMenuItems,
}: OrderDetailSheetProps) {
  if (!order) return null;
  if (!loaded) {
    return (
      <Drawer open onClose={onClose} title="Order" side="bottom">
        <div className="flex flex-col items-center gap-3 py-8">
          <p className="type-body text-muted">Loading order details…</p>
        </div>
      </Drawer>
    );
  }

  const prep = estimatePrepForOrder(order, liveMenuItems);
  const elapsed = minsInStage(order);

  return (
    <Drawer open onClose={onClose} title={`Order ${order.orderNumber ?? order.id}`} side="bottom">
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={order.status} />
          <span className="type-caption">
            {tableDisplay ? `Table ${tableDisplay}` : "Takeaway"} · {formatOrderTime(new Date(order.placedAt))}
          </span>
          {order.status === "preparing" && <Badge variant="info">{elapsed} min elapsed</Badge>}
        </div>

        {order.status === "served" ? (
          <p className="type-body rounded-2xl bg-success-bg px-4 py-3 text-success">
            Your food has been delivered{tableDisplay ? ` to Table ${tableDisplay}` : ""}. Enjoy!
          </p>
        ) : (
          <div className="rounded-2xl border border-border px-4 pt-4">
            <OrderStatusTimeline
              status={order.status}
              placedAt={order.placedAt}
              statusHistory={order.statusHistory}
            />
          </div>
        )}

        <div className="rounded-2xl border border-border p-4">
          <ul className="type-body flex flex-col gap-2">
            {order.items.map((i) => (
              <li key={i.id}>
                <div className="flex justify-between gap-2">
                  <span>
                    {i.quantity} × {i.name}
                  </span>
                  <span className="type-price">{formatINR(i.unitPrice * i.quantity)}</span>
                </div>
                {i.notes && <p className="type-caption">Note: {i.notes}</p>}
              </li>
            ))}
          </ul>
          <dl className="type-body mt-3 flex flex-col gap-1.5 border-t border-border pt-3">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Subtotal</dt>
              <dd className="type-price">{formatINR(order.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">GST</dt>
              <dd className="type-price">{formatINR(order.tax)}</dd>
            </div>
            <div className="flex justify-between gap-2 text-base">
              <dt className="font-bold">Total</dt>
              <dd className="type-price text-lg">{formatINR(order.total)}</dd>
            </div>
          </dl>
          <p className="type-caption mt-2">
            Estimated preparation: {prep.loMins}–{prep.hiMins} min · Status: {stageLabel(order.status)}
          </p>

          {order.paymentStatus !== "paid" && (
            <Link
              to={`/customer/bill${search}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900 shadow-xs hover:border-amber-400/60 transition-colors"
            >
              <Receipt className="size-4" aria-hidden />
              View / pay running bill
            </Link>
          )}
        </div>
      </div>
    </Drawer>
  );
}
