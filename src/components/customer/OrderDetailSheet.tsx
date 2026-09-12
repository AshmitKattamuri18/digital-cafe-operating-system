import { FlaskConical } from "lucide-react";
import type { Order } from "../../types";
import { formatINR } from "../../lib/utils";
import { estimatePrepForOrder } from "../../lib/cart";
import { ORDER_STAGES, formatOrderTime, minsInStage, stageIndex, stageLabel } from "../../lib/orders";
import { useCart } from "../../store/cart";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { Drawer } from "../ui/Drawer";
import { StatusBadge } from "../ui/StatusBadge";
import { OrderStatusTimeline } from "./OrderStatusTimeline";

interface OrderDetailSheetProps {
  order: Order | null;
  tableDisplay: string | null;
  onClose: () => void;
}

/* Full order detail in a bottom sheet: timeline, items, totals, prep
   estimate and clearly-labeled demo progression control. */
export function OrderDetailSheet({ order, tableDisplay, onClose }: OrderDetailSheetProps) {
  const { advanceOrderStatus } = useCart();
  if (!order) return null;

  const prep = estimatePrepForOrder(order);
  const isLastStage = stageIndex(order.status) >= ORDER_STAGES.length - 1;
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
            <OrderStatusTimeline status={order.status} placedAt={order.placedAt} />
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
        </div>

        <div className="rounded-2xl bg-cream-100 p-4">
          <p className="type-label flex items-center gap-1.5">
            <FlaskConical className="size-4" aria-hidden />
            Demo controls — simulated kitchen
          </p>
          <p className="type-caption mt-1">
            No real kitchen is connected in Phase 4. Stepping the status only changes local mock state.
          </p>
          <Button
            variant="outline"
            size="md"
            disabled={isLastStage}
            onClick={() => {
              advanceOrderStatus(order.id);
            }}
            className="mt-2 w-full"
          >
            {isLastStage ? "Order served — journey complete" : "Simulate next kitchen step"}
          </Button>
        </div>
      </div>
    </Drawer>
  );
}
