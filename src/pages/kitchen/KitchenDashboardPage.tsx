import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlarmClock, CookingPot, HandPlatter, Inbox, PartyPopper } from "lucide-react";
import { useKitchen } from "../../store/kitchen";
import { useNow } from "../../hooks/useNow";
import { isTicketDelayed, minsAgo, queueOf } from "../../services/mockKitchenService";
import { KitchenDemoControls } from "../../components/kitchen/KitchenDemoControls";
import { KitchenOrderCard } from "../../components/kitchen/KitchenOrderCard";
import { Card, CardContent } from "../../components/ui/Card";
import { EmptyState } from "../../components/ui/States";
import { PageHeader } from "../../components/ui/PageHeader";
import { Skeleton } from "../../components/ui/Skeleton";

/* Operations overview: queue counts, live new arrivals, demo controls. */
export function KitchenDashboardPage() {
  const {
    staff,
    tickets,
    requests,
    startPreparing,
    markReady,
    markServed,
    simulateNewOrder,
    simulateRequest,
    simulateDelay,
    resetDemo,
    refreshCustomerTickets,
  } = useKitchen();
  const now = useNow(1000);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    refreshCustomerTickets();
    const t = window.setTimeout(() => {
      setLoading(false);
    }, 550);
    return () => {
      window.clearTimeout(t);
    };
  }, [refreshCustomerTickets]);

  const handleAction = (id: string) => {
    if (id.startsWith("delay:")) {
      simulateDelay(id.slice("delay:".length));
      return;
    }
    const ticket = tickets.find((t) => t.order.id === id);
    if (!ticket) return;
    if (ticket.order.status === "preparing") markReady(id);
    else if (ticket.order.status === "ready") markServed(id);
    else startPreparing(id);
  };

  if (loading) {
    return (
      <div className="flex flex-col gap-4" aria-label="Loading dashboard">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const counts = {
    fresh: tickets.filter((t) => queueOf(t.order.status) === "new").length,
    preparing: tickets.filter((t) => queueOf(t.order.status) === "preparing").length,
    ready: tickets.filter((t) => queueOf(t.order.status) === "ready").length,
    delayed: tickets.filter((t) => isTicketDelayed(t, now)).length,
    requests: requests.filter((r) => r.status === "open").length,
  };

  const cards = [
    {
      label: "New orders",
      value: counts.fresh,
      to: "/kitchen/orders?status=new",
      tone: "bg-espresso-700 text-amber-50",
      icon: Inbox,
    },
    {
      label: "Preparing",
      value: counts.preparing,
      to: "/kitchen/orders?status=preparing",
      tone: "bg-caramel-500 text-espresso-900",
      icon: CookingPot,
    },
    {
      label: "Ready",
      value: counts.ready,
      to: "/kitchen/orders?status=ready",
      tone: "bg-success text-white",
      icon: PartyPopper,
    },
    {
      label: "Delayed",
      value: counts.delayed,
      to: "/kitchen/orders?status=delayed",
      tone: "bg-error text-white",
      icon: AlarmClock,
    },
    {
      label: "Waiter requests",
      value: counts.requests,
      to: "/kitchen/requests",
      tone: "bg-info text-white",
      icon: HandPlatter,
    },
  ];

  const liveNew = tickets
    .filter((t) => queueOf(t.order.status) === "new")
    .sort((a, b) => a.order.placedAt.localeCompare(b.order.placedAt))
    .slice(0, 3);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={`Good shift, ${staff?.name.split(" ")[0] ?? "chef"}`}
        subtitle="The pass at a glance — counts update as tickets move."
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5" aria-label="Queue summary">
        {cards.map((c) => (
          <Link
            key={c.label}
            to={c.to}
            className="group rounded-2xl border border-border bg-card p-4 shadow-[0_1px_2px_rgb(42_25_11/0.05),0_4px_16px_-4px_rgb(42_25_11/0.1)] transition-all hover:-translate-y-0.5 hover:shadow-lg"
          >
            <span className={`flex size-10 items-center justify-center rounded-xl ${c.tone}`}>
              <c.icon className="size-5" aria-hidden />
            </span>
            <span className="type-price mt-2 block text-3xl tabular-nums" aria-live="polite">
              {c.value}
            </span>
            <span className="type-status text-muted">{c.label}</span>
          </Link>
        ))}
      </div>

      <section aria-label="New arrivals">
        <h2 className="type-section-heading mb-2">Firing next</h2>
        {liveNew.length === 0 ? (
          <EmptyState icon={Inbox} title="All caught up" message="No new orders are waiting for the kitchen." />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {liveNew.map((t) => (
              <div key={t.order.id}>
                <p className="type-caption mb-1">waiting {minsAgo(t.order.placedAt, now)} min</p>
                <KitchenOrderCard ticket={t} now={now} onAction={handleAction} />
              </div>
            ))}
          </div>
        )}
      </section>

      <KitchenDemoControls onNewOrder={simulateNewOrder} onNewRequest={simulateRequest} onReset={resetDemo} />

      <Card>
        <CardContent className="type-caption pt-4">
          Customer-placed orders stream in automatically when the customer app runs in this browser — no refresh needed
          beyond navigation. Status changes here write back to the customer timeline.
        </CardContent>
      </Card>
    </div>
  );
}
