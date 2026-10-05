import type { PaidReceipt } from "../../types";
import { formatDate, formatINR } from "../../lib/utils";
import { formatOrderTime } from "../../lib/orders";
import { restaurant } from "../../data/restaurant";

interface ReceiptViewProps {
  receipt: PaidReceipt;
}

/* Official-looking paid receipt. Rendered inside #paid-receipt so print CSS
   isolates exactly this block; screen-only controls carry .no-print. */
export function ReceiptView({ receipt }: { receipt: ReceiptViewProps["receipt"] }) {
  const { bill, txnId, paidAt } = receipt;
  const paidDate = new Date(paidAt);

  return (
    <article
      id="paid-receipt"
      aria-label={`Paid receipt for bill ${bill.billNumber}`}
      className="overflow-hidden rounded-3xl border border-border bg-card"
    >
      <div className="flex flex-col items-center gap-1 border-b-2 border-dashed border-border px-5 py-6 text-center">
        <p className="font-display text-xl font-semibold">{restaurant.name}</p>
        <p className="type-caption">{restaurant.address}</p>
        <p className="type-caption">GSTIN: {restaurant.GSTIN}</p>
        <p className="type-caption">{restaurant.phone}</p>
        <p className="type-status mt-3 rounded-full bg-success px-5 py-1.5 text-white">PAID</p>
      </div>

      <dl className="type-body grid grid-cols-2 gap-x-4 gap-y-1 px-5 py-4">
        <dt className="text-muted">Table</dt>
        <dd className="text-right font-semibold">{bill.tableDisplay}</dd>
        <dt className="text-muted">Bill no.</dt>
        <dd className="text-right font-semibold">{bill.billNumber}</dd>
        <dt className="text-muted">Orders</dt>
        <dd className="text-right font-semibold">{bill.orderNumbers.join(", ")}</dd>
        <dt className="text-muted">Date</dt>
        <dd className="text-right font-semibold">{formatDate(paidDate)}</dd>
        <dt className="text-muted">Time</dt>
        <dd className="text-right font-semibold">{formatOrderTime(paidDate)}</dd>
      </dl>

      <ul className="type-body flex flex-col gap-1.5 border-t border-dashed border-border px-5 py-4">
        {bill.items.map((item, i) => (
          <li key={`${item.orderId}-${item.menuItemId}-${String(i)}`}>
            <div className="flex justify-between gap-2">
              <span>
                {item.name} × {String(item.quantity)}
              </span>
              <span className="type-price">{formatINR(item.lineTotal)}</span>
            </div>
            {item.notes && <p className="type-caption">Note: {item.notes}</p>}
          </li>
        ))}
      </ul>

      <dl className="type-body flex flex-col gap-1.5 border-t border-dashed border-border px-5 py-4">
        <div className="flex justify-between gap-2">
          <dt className="text-muted">Subtotal</dt>
          <dd className="type-price">{formatINR(bill.subtotal)}</dd>
        </div>
        <div className="flex justify-between gap-2">
          <dt className="text-muted">GST</dt>
          <dd className="type-price">{formatINR(bill.tax)}</dd>
        </div>
        <div className="flex justify-between gap-2 text-base">
          <dt className="font-bold">Grand total</dt>
          <dd className="type-price text-lg">{formatINR(bill.total)}</dd>
        </div>
      </dl>

      <dl className="type-body grid grid-cols-2 gap-x-4 gap-y-1 border-t border-dashed border-border bg-cream-100/60 px-5 py-4">
        <dt className="text-muted">Payment method</dt>
        <dd className="text-right font-semibold">UPI</dd>
        <dt className="text-muted">Transaction ID</dt>
        <dd className="text-right font-mono text-[0.8125rem] font-semibold break-all">{txnId}</dd>
      </dl>

      <p className="type-body border-t-2 border-dashed border-border px-5 py-4 text-center font-semibold">
        Please show this paid receipt to security at exit.
      </p>
    </article>
  );
}
