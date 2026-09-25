import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { CheckCircle2, Clock, ShoppingBag, TriangleAlert } from "lucide-react";
import { useCart } from "../../store/cart";
import { useTableContext } from "../../hooks/useTableContext";
import { useCustomerSession } from "../../hooks/useCustomerSession";
import { useCustomerMenu } from "../../hooks/useCustomerMenu";
import { restaurant } from "../../data/restaurant";
import { formatINR } from "../../lib/utils";
import { cartSubtotal, cartTax, cartTotal, estimatePrepForOrder } from "../../lib/cart";
import { CartLine } from "../../components/customer/CartLine";
import { Button } from "../../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/States";
import { PageHeader } from "../../components/ui/PageHeader";
import type { MenuItem } from "../../types";

/* Phase 3 cart + mock order placement. The confirmation renders here once
   the cart clears; full order tracking arrives in Phase 4. */
export function CustomerCartPage() {
  const { lines, lastOrder, placeOrder, dismissOrder } = useCart();
  const { tableNumber, tableDisplay } = useTableContext();
  const { search } = useLocation();
  const navigate = useNavigate();
  const [problems, setProblems] = useState<string[]>([]);
  const [placing, setPlacing] = useState(false);

  const { session } = useCustomerSession();
  const { items: liveMenuItems, loading: menuLoading } = useCustomerMenu();

  useEffect(() => {
    if (lines.length > 0) setPlacing(false);
  }, [lines.length]);

  const handlePlaceOrder = async () => {
    if (placing) return;
    if (!session?.sessionToken) {
      setProblems(["No active session — please start a dining session first."]);
      return;
    }
    if (menuLoading) {
      setProblems(["Menu is still loading. Please wait a moment and try again."]);
      return;
    }
    if (problems.some((p) => p.startsWith("Menu is still loading"))) return;
    setPlacing(true);
    const result = await placeOrder({ sessionToken: session.sessionToken, tableNumber, tableDisplay, liveMenuItems });
    if (result.ok) {
      setProblems([]);
    } else {
      setProblems(result.problems);
      setPlacing(false);
    }
  };

  if (lastOrder && lines.length === 0) {
    return (
      <OrderConfirmationView
        onBack={() => {
          dismissOrder();
          void navigate(`/customer/menu${search}`);
        }}
        liveMenuItems={liveMenuItems}
      />
    );
  }

  if (lines.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Your cart" subtitle={tableDisplay ? `Table ${tableDisplay}` : restaurant.tagline} />
        <EmptyState
          icon={ShoppingBag}
          title="Your cart is empty"
          message="Add something delicious from the menu — your table's cart will show up here."
          actionLabel="Browse menu"
          onAction={() => {
            void navigate(`/customer/menu${search}`);
          }}
        />
      </div>
    );
  }

  const subtotal = cartSubtotal(lines);
  const tax = cartTax(subtotal);
  const total = cartTotal(subtotal);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Your cart"
        subtitle={
          tableDisplay
            ? `Table ${tableDisplay} · ${String(lines.length)} line${lines.length === 1 ? "" : "s"}`
            : undefined
        }
      />

      {problems.length > 0 && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-error/30 bg-error-bg px-4 py-3">
          <TriangleAlert className="mt-0.5 size-5 shrink-0 text-error" aria-hidden />
          <div>
            <p className="type-card-title text-error">Can&apos;t place this order yet</p>
            <ul className="type-body mt-1 list-disc pl-5 text-foreground">
              {problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3" aria-label="Cart items">
        {lines.map((line) => (
          <CartLine key={line.lineId} line={line} />
        ))}
      </div>

      <Card aria-label="Order summary">
        <CardHeader>
          <CardTitle>Bill summary</CardTitle>
        </CardHeader>
        <CardContent>
          <dl aria-live="polite" className="type-body flex flex-col gap-1.5">
            <div className="flex justify-between gap-2">
              <dt className="text-muted">Subtotal</dt>
              <dd className="type-price">{formatINR(subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">GST ({restaurant.taxRatePct}%)</dt>
              <dd className="type-price">{formatINR(tax)}</dd>
            </div>
            <div className="flex justify-between gap-2 border-t border-border pt-2 text-base">
              <dt className="font-bold">Total</dt>
              <dd className="type-price text-lg">{formatINR(total)}</dd>
            </div>
          </dl>
          <div className="mt-4 flex flex-col gap-2">
            <Button variant="primary" size="lg" onClick={handlePlaceOrder} disabled={placing} className="w-full">
              {placing ? "Placing order…" : `Place order · ${formatINR(total)}`}
            </Button>
            <Link
              to={`/customer/menu${search}`}
              className="type-body py-1 text-center font-semibold text-espresso-700 hover:underline"
            >
              Continue browsing
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function OrderConfirmationView({ onBack, liveMenuItems }: { onBack: () => void; liveMenuItems?: MenuItem[] }) {
  const { lastOrder } = useCart();
  const { tableDisplay } = useTableContext();
  const { search } = useLocation();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  if (!lastOrder) return null;
  const prep = estimatePrepForOrder(lastOrder, liveMenuItems);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-2 rounded-3xl bg-espresso-800 px-5 py-8 text-center text-amber-50">
        <span className="flex size-14 items-center justify-center rounded-full bg-success" aria-hidden>
          <CheckCircle2 className="size-7 text-white" />
        </span>
        <h1 ref={headingRef} tabIndex={-1} className="font-display text-2xl font-semibold">
          Order placed
        </h1>
        <p className="text-[0.875rem] text-amber-50/75">Your order has been sent to the kitchen.</p>
        <p className="type-status mt-1 text-caramel-400">
          {lastOrder.orderNumber ?? lastOrder.id} · {tableDisplay ? `Table ${tableDisplay}` : "Takeaway"}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Order detail</CardTitle>
        </CardHeader>
        <CardContent>
          <ul className="type-body flex flex-col gap-2">
            {lastOrder.items.map((i) => (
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
              <dd className="type-price">{formatINR(lastOrder.subtotal)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-muted">GST</dt>
              <dd className="type-price">{formatINR(lastOrder.tax)}</dd>
            </div>
            <div className="flex justify-between gap-2 text-base">
              <dt className="font-bold">Total</dt>
              <dd className="type-price text-lg">{formatINR(lastOrder.total)}</dd>
            </div>
          </dl>
          <p className="type-body mt-3 inline-flex items-center gap-1.5 rounded-xl bg-cream-100 px-3 py-2">
            <Clock className="size-4 text-espresso-600" aria-hidden />
            Estimated preparation: {prep.loMins}–{prep.hiMins} min
          </p>
        </CardContent>
      </Card>

      <div className="flex flex-col gap-2">
        <Link
          to={`/customer/orders${search}`}
          className="flex h-12 items-center justify-center rounded-xl bg-espresso-700 text-[0.9375rem] font-semibold text-amber-50 hover:bg-espresso-800"
        >
          View order
        </Link>
        <Button variant="outline" size="lg" onClick={onBack} className="w-full">
          Back to menu
        </Button>
      </div>
    </div>
  );
}
