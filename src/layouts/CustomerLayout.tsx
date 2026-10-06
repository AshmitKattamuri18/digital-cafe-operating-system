import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { SocketProvider } from "../hooks/useSocket";
import { Bell, Coffee, Receipt, ShoppingBag, Soup, UtensilsCrossed } from "lucide-react";
import { cn } from "../lib/utils";
import { cartCount } from "../lib/cart";
import { useCart } from "../store/cart";
import { restaurant } from "../data/restaurant";
import { useToast } from "../components/ui/Toast";
import {
  CustomerSessionProvider,
  useCustomerSession,
} from "../hooks/useCustomerSession";

const nav = [
  { to: "/customer/menu", label: "Menu", icon: Soup },
  { to: "/customer/cart", label: "Cart", icon: ShoppingBag },
  { to: "/customer/orders", label: "Orders", icon: UtensilsCrossed },
  { to: "/customer/bill", label: "Bill", icon: Receipt },
];

const withTable = (to: string, search: string) => `${to}${search}`;

function CustomerHeaderTable({
  search,
  count,
  notify,
}: {
  search: string;
  count: number;
  notify: (type: "success" | "error" | "info", title: string, message?: string) => void;
}) {
  const { session } = useCustomerSession();

  const tableDisplay = session?.tableNumber
    ? String(session.tableNumber).padStart(2, "0")
    : null;

  return (
    <>
      <span
        aria-live="polite"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-cream-100 px-3 py-1.5 text-[0.75rem] font-bold text-espresso-700"
      >
        <span aria-hidden className="size-1.5 rounded-full bg-current" />
        {tableDisplay ? `Table ${tableDisplay}` : "Welcome guest"}
      </span>

      <Link
        to={`/customer/cart${search}`}
        aria-label={count > 0 ? `Open your cart, ${String(count)} items` : "Open your cart"}
        className="relative flex size-10 shrink-0 items-center justify-center rounded-xl border border-border text-espresso-700 transition-colors hover:bg-cream-100"
      >
        <ShoppingBag className="size-4" aria-hidden />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute -top-1.5 -right-1.5 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-caramel-500 px-1 text-[0.6875rem] font-bold text-espresso-900 tabular-nums shadow-sm"
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </Link>

      <button
        type="button"
        aria-label="Call for assistance"
        onClick={() => {
          notify(
            "info",
            "Assistance requested",
            "A crew member will stop by your table shortly.",
          );
        }}
        className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border text-espresso-700 transition-colors hover:bg-cream-100"
      >
        <Bell className="size-4" aria-hidden />
      </button>
    </>
  );
}

export function CustomerLayout() {
  const { search } = useLocation();
  const { notify } = useToast();
  const { lines } = useCart();
  const count = cartCount(lines);

  return (
    <SocketProvider guest={true}>
      <CustomerSessionProvider>
        <div className="mx-auto flex min-h-svh w-full max-w-xl flex-col bg-background sm:border-x sm:border-border md:max-w-3xl xl:max-w-5xl">
          <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-espresso-700 text-amber-50">
                <Coffee className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg leading-tight font-semibold">{restaurant.name}</p>
                <p className="type-caption truncate">{restaurant.tagline}</p>
              </div>
              <CustomerHeaderTable
                search={search}
                count={count}
                notify={notify}
              />
            </div>
          </header>

          <main className="flex-1 px-4 pt-5 pb-28">
            <Outlet />
          </main>

          <nav
            aria-label="Customer"
            className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur"
          >
            <div className="mx-auto grid max-w-xl grid-cols-4 px-2 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:max-w-3xl xl:max-w-5xl">
              {nav.map((item) => (
                <NavLink
                  key={item.to}
                  to={withTable(item.to, search)}
                  className={({ isActive }) =>
                    cn(
                      "flex flex-col items-center gap-1 rounded-xl px-2 py-2 text-[0.6875rem] font-semibold transition-colors",
                      isActive ? "text-espresso-700" : "text-muted hover:text-foreground",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={cn(
                          "relative flex size-9 items-center justify-center rounded-xl transition-colors",
                          isActive && "bg-espresso-700 text-amber-50",
                        )}
                      >
                        <item.icon className="size-[18px]" aria-hidden />
                        {item.to === "/customer/cart" && count > 0 && (
                          <span
                            aria-hidden
                            className="absolute -top-1 -right-2 flex min-h-4 min-w-4 items-center justify-center rounded-full bg-caramel-500 px-0.5 text-[0.625rem] font-bold text-espresso-900 tabular-nums"
                          >
                            {count > 99 ? "99+" : count}
                          </span>
                        )}
                      </span>
                      {item.label}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </nav>
        </div>
      </CustomerSessionProvider>
    </SocketProvider>
  );
}
