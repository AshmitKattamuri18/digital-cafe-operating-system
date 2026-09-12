import { useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Receipt, ShoppingBag } from "lucide-react";
import { formatINR } from "../../lib/utils";
import { mockSessionId } from "../../lib/cart";
import { sessionBill } from "../../lib/orders";
import { useCart } from "../../store/cart";
import { useTableContext } from "../../hooks/useTableContext";
import { restaurant } from "../../data/restaurant";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/States";
import { PageHeader } from "../../components/ui/PageHeader";

/* Running bill: all UNPAID orders of the active mock dining session.
   Generate Bill now opens the Phase 5 checkout flow. */
export function CustomerBillPage() {
  const { orders, lastPaid, ensureDemoSession } = useCart();
  const { tableNumber, tableDisplay } = useTableContext();
  const { search } = useLocation();
  const navigate = useNavigate();

  const sessionId = tableDisplay ? mockSessionId(tableDisplay) : null;
  const tableId = tableNumber ? `t-${tableNumber.padStart(2, "0")}` : "t-00";

  useEffect(() => {
    if (sessionId) ensureDemoSession(sessionId, tableId);
  }, [sessionId, tableId, ensureDemoSession]);

  if (!sessionId) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Running bill" subtitle="Your table's bill will appear here." />
        <EmptyState
          icon={Receipt}
          title="No active session"
          message="Open this page from your table's QR code (a link with ?table=) to see the running bill."
        />
      </div>
    );
  }

  const bill = sessionBill(orders, sessionId);

  if (bill.orders.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Running bill" subtitle={`Table ${String(tableDisplay)}`} />
        <EmptyState
          icon={ShoppingBag}
          title="No unpaid items"
          message="Nothing on the bill yet — browse the menu and place your first order."
        />
        <Link
          to={`/customer/menu${search}`}
          className="flex h-12 items-center justify-center rounded-xl bg-espresso-700 text-[0.9375rem] font-semibold text-amber-50 hover:bg-espresso-800"
        >
          Browse menu
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Running bill"
        subtitle={`Table ${String(tableDisplay)} · ${String(bill.orders.length)} unpaid order${bill.orders.length === 1 ? "" : "s"}`}
      />

      <div className="flex flex-col gap-3" aria-label="Unpaid orders">
        {bill.orders.map((order) => (
          <Card key={order.id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>Order {order.orderNumber ?? order.id}</CardTitle>
                <span className="type-price">{formatINR(order.total)}</span>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="type-body flex flex-col gap-1 text-muted">
                {order.items.map((i) => (
                  <li key={i.id} className="flex justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {i.quantity} × {i.name}
                    </span>
                    <span className="shrink-0 tabular-nums">{formatINR(i.unitPrice * i.quantity)}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card aria-label="Running total">
        <CardContent className="pt-4">
          <dl aria-live="polite" className="type-body flex flex-col gap-1.5">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Subtotal</dt>
              <dd className="type-price">{formatINR(bill.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">GST ({restaurant.taxRatePct}%)</dt>
              <dd className="type-price">{formatINR(bill.tax)}</dd>
            </div>
            <div className="flex justify-between gap-2 border-t border-border pt-2 text-base">
              <dt className="font-bold">Current total</dt>
              <dd className="type-price text-lg">{formatINR(bill.total)}</dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-col gap-2">
            <Link
              to={`/customer/menu${search}`}
              className="flex h-12 items-center justify-center rounded-xl bg-espresso-700 text-[0.9375rem] font-semibold text-amber-50 hover:bg-espresso-800"
            >
              Continue ordering
            </Link>
            <Button
              variant="outline"
              size="lg"
              onClick={() => {
                void navigate(`/customer/checkout${search}`);
              }}
              className="w-full"
            >
              Generate bill
            </Button>
            {lastPaid && lastPaid.bill.sessionId === sessionId && (
              <Link
                to={`/customer/receipt${search}`}
                className="type-body py-1 text-center font-semibold text-success hover:underline"
              >
                View last paid receipt ({lastPaid.bill.billNumber})
              </Link>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
