import { Link, useLocation, useNavigate } from "react-router-dom";
import { Receipt, ArrowRight, LifeBuoy } from "lucide-react";
import { formatINR } from "../../lib/utils";
import { formatOrderTime } from "../../lib/orders";
import { restaurant } from "../../data/restaurant";
import { useCustomerSession } from "../../hooks/useCustomerSession";
import { useCustomerBill } from "../../hooks/useCustomerBill";
import { EmptyState } from "../../components/ui/States";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/Card";
import { Badge } from "../../components/ui/Badge";
import { useCart } from "../../store/cart";

/* Running bill: authoritative backend values — never computed from cart
   or menu data on the frontend. The backend is the sole authority for
   subtotal, GST and total. */
export function CustomerBillPage() {
  const { session } = useCustomerSession();
  const { bill, loading, error, refetch } = useCustomerBill();
  const { search } = useLocation();
  const navigate = useNavigate();
  const { lastPaid } = useCart();

  // No active session
  if (!session?.sessionToken) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Running bill" subtitle="Your outstanding orders at a glance." />
        <EmptyState
          icon={Receipt}
          title="No active session"
          message="Open checkout from your table's bill to review the final amount."
        />
      </div>
    );
  }

  // Loading
  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Running bill" subtitle="Your outstanding orders at a glance." />
        <Card>
          <CardContent className="flex items-center justify-center py-12">
            <div className="flex flex-col items-center gap-2">
              <div className="flex size-6 self-center items-center justify-center rounded-full border-2 border-amber-900/30 border-t-amber-900 animate-spin" />
              <p className="type-body text-muted">Loading running bill…</p>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // API error
  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Running bill" subtitle="Your outstanding orders at a glance." />
        <EmptyState
          icon={Receipt}
          title="Could not load running bill"
          message={error}
          actionLabel="Retry"
          onAction={refetch}
        />
      </div>
    );
  }

  // No bill response or no orders in session
  if (!bill || bill.orderCount === 0) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Running bill" subtitle="Your outstanding orders at a glance." />
        <EmptyState
          icon={Receipt}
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

  // Session ended/completed — show what we have, but no further actions
  if (bill.sessionStatus !== "ACTIVE") {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Running bill" subtitle="Your outstanding orders at a glance." />
        <EmptyState
          icon={LifeBuoy}
          title="This dining session has ended"
          message={`Status: ${bill.sessionStatus.toLowerCase()}.`}
        />
        {bill.finalized && bill.bill && (
          <Card>
            <CardContent className="flex flex-col items-center gap-2 py-4 text-center">
              <p className="type-body">
                Bill <span className="font-semibold">{bill.bill.billNumber}</span>{" "}
                {bill.bill.paidAt ? "has been paid" : "is ready for payment"}
              </p>
              {bill.bill.paidAt && (
                <p className="type-caption text-muted">
                  Paid at {formatOrderTime(new Date(bill.bill.paidAt))}
                </p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  // Active session — show the running bill
  const tableDisplay = bill.table?.tableNumber
    ? String(bill.table.tableNumber)
    : null;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Running bill"
        subtitle={`Your outstanding orders at a glance.${tableDisplay ? ` · Table ${tableDisplay}` : ""}`}
      />

      <div className="flex flex-col gap-4 lg:flex-row">
        <div className="flex flex-col gap-4 flex-1">
          {/* Final bill review card */}
          <Card>
            <CardHeader>
              <div className="text-center">
                <CardTitle className="font-display text-lg">{restaurant.name}</CardTitle>
                <p className="type-caption mt-0.5">{restaurant.address}</p>
                <p className="type-caption mt-0.5">GSTIN: {restaurant.GSTIN}</p>
                <p className="type-caption mt-2 flex items-center justify-center gap-2">
                  {bill.finalized && bill.bill ? (
                    <>
                      Bill{" "}
                      <span className="font-semibold">{bill.bill.billNumber}</span>
                      · {formatOrderTime(new Date(bill.bill.generatedAt))}
                      {bill.bill.paidAt ? (
                        <Badge variant="success" className="ml-2">Paid</Badge>
                      ) : (
                        <Badge variant="warning" className="ml-2">Ready for payment</Badge>
                      )}
                    </>
                  ) : (
                    <span className="text-muted">Running bill · not yet finalized</span>
                  )}
                </p>
              </div>
            </CardHeader>

            <CardContent>
              {/* Outstanding orders */}
              {bill.orders.length > 0 && (
                <ul className="flex flex-col gap-2.5">
                  {bill.orders.map((order) => (
                    <li key={order.id} className="rounded-2xl border border-border px-4 py-3">
                      <div className="flex items-center gap-2 mb-2">
                        <span className="font-semibold">{order.orderNumber}</span>
                        <Badge
                          variant={order.status === "served" ? "success" : order.status === "preparing" ? "info" : "outline"}
                          className="capitalize"
                        >
                          {order.status}
                        </Badge>
                        <span className="text-muted type-caption">
                          {order.itemCount} item{order.itemCount !== 1 ? "s" : ""}
                        </span>
                      </div>
                      <ul className="flex flex-col gap-1">
                        {order.items.map((item) => (
                          <li key={item.id} className="flex justify-between gap-2">
                            <span>
                              {item.quantity} × {item.name}
                              {item.notes ? ` — ${item.notes}` : ""}
                              {item.isVeg !== null && (
                                <span className="ml-1 text-muted type-caption">
                                  {item.isVeg ? "🌱" : "🥩"}
                                </span>
                              )}
                            </span>
                            <span className="type-price">{formatINR(item.itemTotal)}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-2 flex justify-end">
                        <span className="type-caption text-muted">
                          Subtotal {formatINR(order.subtotal)} · GST {formatINR(order.gst)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {/* Authoritative totals from backend */}
              <dl className="type-body mt-3 flex flex-col gap-1.5 border-t border-border pt-3">
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">Subtotal</dt>
                  <dd className="type-price">{formatINR(bill.subtotal)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-muted">GST ({restaurant.taxRatePct}%)</dt>
                  <dd className="type-price">{formatINR(bill.gst)}</dd>
                </div>
                <div className="flex justify-between gap-2 border-t border-border pt-2 text-base">
                  <dt className="font-bold">Grand total</dt>
                  <dd className="type-price text-lg">{formatINR(bill.total)}</dd>
                </div>
              </dl>

              {/* Actions */}
              <div className="mt-4 flex flex-col gap-2">
                <Link
                  to={`/customer/menu${search}`}
                  className="flex h-12 items-center justify-center rounded-xl border border-border bg-amber-50 text-sm font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
                >
                  <ArrowRight className="mr-1 size-4" aria-hidden />
                  Suggest more items
                </Link>
                {(bill.canFinalize || bill.finalized) && (
                  <Link
                    to={`/customer/checkout${search}`}
                    className="flex h-12 items-center justify-center rounded-xl bg-espresso-700 text-[0.9375rem] font-semibold text-amber-50 hover:bg-espresso-800"
                  >
                    Proceed to checkout · {formatINR(bill.total)}
                  </Link>
                )}
                {!bill.canFinalize && bill.finalized && (
                  <p className="type-caption text-center text-muted">
                    Bill is already finalized. Checkout is open for payment.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Recently placed orders sidebar */}
          {lastPaid && bill.bill && (
            <Card className="sm:mt-2">
              <CardHeader>
                <CardTitle className="text-base">Paid receipt</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col items-center gap-1 py-2 text-center">
                <p className="type-body">
                  {lastPaid.bill.billNumber} · Paid
                </p>
                <p className="type-caption text-muted">
                  {formatINR(lastPaid.bill.total)} · {formatOrderTime(new Date(lastPaid.paidAt))}
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
