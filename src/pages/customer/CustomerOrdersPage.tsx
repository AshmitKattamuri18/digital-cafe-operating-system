import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Receipt, UtensilsCrossed } from "lucide-react";
import type { Order } from "../../types";
import { formatINR } from "../../lib/utils";
import { formatOrderTime, stageLabel } from "../../lib/orders";
import { useTableContext } from "../../hooks/useTableContext";
import { useCustomerSession } from "../../hooks/useCustomerSession";
import { useCustomerOrders } from "../../hooks/useCustomerOrders";
import { useCustomerMenu } from "../../hooks/useCustomerMenu";
import { OrderDetailSheet } from "../../components/customer/OrderDetailSheet";
import { Badge } from "../../components/ui/Badge";
import { Card, CardContent } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/States";
import { PageHeader } from "../../components/ui/PageHeader";
import { StatusBadge } from "../../components/ui/StatusBadge";

/* Phase 4 session orders: every order of the active mock dining session with
   live-feeling mock status, detail drawer and timeline. */
export function CustomerOrdersPage() {
  const { tableDisplay } = useTableContext();
  const { search } = useLocation();
  const navigate = useNavigate();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { session } = useCustomerSession();
  const { orders, billing, loading, error, refetch } = useCustomerOrders();
  const { items: liveMenuItems } = useCustomerMenu();

  const selected: Order | null = orders.find((o) => o.id === selectedId) ?? null;

  if (!session?.sessionToken) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="My orders" subtitle="Your table's orders will appear here." />
        <EmptyState
          icon={Receipt}
          title="No active session"
          message="Open this page from your table's QR code (a link with ?table=) to see your orders."
        />
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="My orders" subtitle={`Table ${String(tableDisplay)}`} />
        <div className="flex flex-col items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-amber-200 border-t-amber-600" />
          <p className="mt-2 type-body text-muted">Loading your orders…</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="My orders" subtitle={`Table ${String(tableDisplay)}`} />
        <EmptyState
          icon={Receipt}
          title="Could not load orders"
          message={error}
          actionLabel="Retry"
          onAction={() => {
            void refetch();
          }}
        />
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="My orders" subtitle={`Table ${String(tableDisplay)}`} />
        <EmptyState
          icon={UtensilsCrossed}
          title="No orders yet"
          message="Browse the menu and order something delicious — it will show up here with live status."
          actionLabel="Browse menu"
          onAction={() => {
            void navigate(`/customer/menu${search}`);
          }}
        />
      </div>
    );
  }

  const activeCount = orders.filter((o) => o.status !== "served").length;

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="My orders"
        subtitle={`Table ${String(tableDisplay)} · ${String(orders.length)} order${orders.length === 1 ? "" : "s"}${activeCount > 0 ? ` · ${String(activeCount)} active` : " · all served"}`}
      />

      <div className="flex flex-col gap-3" aria-label="Session orders">
        {orders.map((order) => (
          <Card key={order.id}>
            <CardContent className="flex flex-col gap-2 pt-4">
              <div className="flex items-center justify-between gap-2">
                <p className="type-card-title">
                  Order {order.orderNumber ?? order.id}
                  <span className="type-caption ml-2 font-normal">{formatOrderTime(new Date(order.placedAt))}</span>
                </p>
                <StatusBadge status={order.status} />
              </div>
              <ul className="type-body flex flex-col gap-0.5 text-muted">
                {order.items.map((i) => (
                  <li key={i.id} className="flex justify-between gap-2">
                    <span className="min-w-0 truncate">
                      {i.quantity} × {i.name}
                    </span>
                    <span className="type-price shrink-0">{formatINR(i.unitPrice * i.quantity)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                <span className="type-caption">
                  {stageLabel(order.status)}
                  {billing?.paymentStatus === "SUCCESSFUL" ? " · Paid" : " · Unpaid"}
                </span>
                <div className="flex items-center gap-2">
                  <span className="type-price">{formatINR(order.total)}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(order.id);
                    }}
                    aria-label={`View details for order ${order.orderNumber ?? order.id}`}
                    className="h-8 rounded-lg bg-cream-100 px-3 text-[0.8125rem] font-semibold text-espresso-700 transition-colors hover:bg-cream-200"
                  >
                    View order
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Link
        to={`/customer/bill${search}`}
        className="inline-flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-3 text-[0.875rem] font-semibold text-espresso-700 shadow-xs hover:border-espresso-500/60"
      >
        <Receipt className="size-4" aria-hidden />
        View running bill
        <Badge variant="outline">{orders.length}</Badge>
      </Link>

      <OrderDetailSheet
        order={selected}
        tableDisplay={tableDisplay}
        loaded={!loading && !error && orders.length > 0}
        search={search}
        onClose={() => {
          setSelectedId(null);
        }}
        liveMenuItems={liveMenuItems}
      />
    </div>
  );
}
