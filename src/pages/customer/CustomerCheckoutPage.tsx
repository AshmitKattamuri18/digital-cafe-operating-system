import { useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Receipt, UtensilsCrossed } from "lucide-react";
import { formatINR } from "../../lib/utils";
import { mockSessionId } from "../../lib/cart";
import { formatOrderTime } from "../../lib/orders";
import { useCart } from "../../store/cart";
import { useTableContext } from "../../hooks/useTableContext";
import { restaurant } from "../../data/restaurant";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/States";
import { PageHeader } from "../../components/ui/PageHeader";

/* Final-bill review: frozen snapshot of all unpaid session orders.
   Proceeding moves to /customer/payment; nothing is charged here. */
export function CustomerCheckoutPage() {
  const { checkout, lastPaid, ensureDemoSession, ensureCheckout } = useCart();
  const { tableNumber, tableDisplay } = useTableContext();
  const { search } = useLocation();
  const navigate = useNavigate();

  const sessionId = tableDisplay ? mockSessionId(tableDisplay) : null;
  const tableId = tableNumber ? `t-${tableNumber.padStart(2, "0")}` : "t-00";

  useEffect(() => {
    if (sessionId) {
      ensureDemoSession(sessionId, tableId);
      ensureCheckout(sessionId, tableId, String(tableDisplay));
    }
  }, [sessionId, tableId, tableDisplay, ensureDemoSession, ensureCheckout]);

  if (!sessionId) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Final bill" subtitle="Review before payment." />
        <EmptyState
          icon={Receipt}
          title="No active session"
          message="Open checkout from your table's bill to review the final amount."
        />
      </div>
    );
  }

  if (!checkout) {
    if (lastPaid && lastPaid.bill.sessionId === sessionId) {
      return (
        <div className="flex flex-col gap-4">
          <PageHeader title="Final bill" subtitle={`Table ${String(tableDisplay)}`} />
          <EmptyState
            icon={Receipt}
            title="Already paid"
            message={`${lastPaid.bill.billNumber} is settled — view your paid receipt instead of checking out again.`}
            actionLabel="View paid receipt"
            onAction={() => {
              void navigate(`/customer/receipt${search}`);
            }}
          />
        </div>
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Final bill" subtitle={`Table ${String(tableDisplay)}`} />
        <EmptyState
          icon={UtensilsCrossed}
          title="There is nothing to bill"
          message="No unpaid orders in this session — place an order first."
          actionLabel="Browse menu"
          onAction={() => {
            void navigate(`/customer/menu${search}`);
          }}
        />
      </div>
    );
  }

  const groups = checkout.orderIds.map((id) => ({
    orderNumber: checkout.orderNumbers[checkout.orderIds.indexOf(id)] ?? id,
    items: checkout.items.filter((i) => i.orderId === id),
  }));

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title="Final bill" subtitle={`Table ${checkout.tableDisplay} · ${checkout.billNumber}`} />

      <Card aria-label="Final bill review">
        <CardHeader>
          <div className="text-center">
            <CardTitle className="font-display text-lg">{restaurant.name}</CardTitle>
            <p className="type-caption mt-0.5">{restaurant.address}</p>
            <p className="type-caption mt-2">
              Bill {checkout.billNumber} · {formatOrderTime(new Date(checkout.generatedAt))}
            </p>
          </div>
        </CardHeader>
        <CardContent>
          {groups.map((g) => (
            <section key={g.orderNumber} aria-label={`Order ${g.orderNumber}`} className="mb-3">
              <h3 className="type-label text-muted">Order {g.orderNumber}</h3>
              <ul className="type-body mt-1 flex flex-col gap-1">
                {g.items.map((item, i) => (
                  <li key={`${item.menuItemId}-${String(i)}`}>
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
            </section>
          ))}

          <dl aria-live="polite" className="type-body flex flex-col gap-1.5 border-t border-border pt-3">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Subtotal</dt>
              <dd className="type-price">{formatINR(checkout.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">GST ({restaurant.taxRatePct}%)</dt>
              <dd className="type-price">{formatINR(checkout.tax)}</dd>
            </div>
            <div className="flex justify-between gap-2 border-t border-border pt-2 text-base">
              <dt className="font-bold">Grand total</dt>
              <dd className="type-price text-lg">{formatINR(checkout.total)}</dd>
            </div>
          </dl>

          <div className="mt-4 flex flex-col gap-2">
            <Link
              to={`/customer/payment${search}`}
              className="flex h-12 items-center justify-center rounded-xl bg-espresso-700 text-[0.9375rem] font-semibold text-amber-50 hover:bg-espresso-800"
            >
              Proceed to payment · {formatINR(checkout.total)}
            </Link>
            <Link
              to={`/customer/bill${search}`}
              className="type-body py-1 text-center font-semibold text-espresso-700 hover:underline"
            >
              Back to running bill
            </Link>
          </div>
        </CardContent>
      </Card>

      <p className="type-caption text-center">
        Locked for review — new orders refresh this bill only before payment starts.
      </p>
    </div>
  );
}
