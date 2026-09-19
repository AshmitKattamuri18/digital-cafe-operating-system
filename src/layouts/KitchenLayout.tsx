import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Bell, CookingPot, HandPlatter, LayoutDashboard, LogOut, ScrollText, Table2 } from 'lucide-react';
import { cn, formatDay, formatTime } from '../lib/utils';
import { KitchenProvider, useKitchen } from '../store/kitchen';
import { useAuth } from '../hooks/useAuth';
import { queueOf } from '../services/mockKitchenService';
import { useNow } from '../hooks/useNow';

const nav = [
  { to: "/kitchen/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/kitchen/orders", label: "Orders", icon: ScrollText },
  { to: "/kitchen/tables", label: "Tables", icon: Table2 },
  { to: "/kitchen/requests", label: "Requests", icon: HandPlatter },
];

function GuardedShell() {
  const auth = useAuth();
  const kitchen = useKitchen();
  const { pathname } = useLocation();
  const now = useNow(1000);

  // Real auth guard: require a KITCHEN-role JWT. Fall back to mock staff
  // only during the transition period where both auth systems coexist.
  if (!auth.authenticated || auth.role !== 'KITCHEN') {
    if (kitchen.staff) {
      // Staff exists in mock store but auth is missing — trigger re-auth via
      // the login page, which will call the backend.
      return <Navigate to="/kitchen/login" replace state={{ from: pathname }} />;
    }
    return <Navigate to="/kitchen/login" replace state={{ from: pathname }} />;
  }

  const { tickets, requests, logout } = kitchen;

  const activeOrders = tickets.filter((t) => queueOf(t.order.status) !== "served").length;
  const pendingRequests = requests.filter((r) => r.status === "open").length;
  const clock = formatTime(now);
  const today = formatDay(now);

  return (
    <div className="flex min-h-svh bg-background">
      <aside
        className="sticky top-0 hidden h-svh w-60 shrink-0 flex-col border-r border-border bg-espresso-900 text-amber-50 md:flex"
        aria-label="Kitchen navigation"
      >
        <div className="flex items-center gap-2.5 px-5 pt-6 pb-5">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-caramel-500 text-espresso-900">
            <CookingPot className="size-5" aria-hidden />
          </span>
          <div>
            <p className="font-display text-base leading-tight font-semibold">Brew &amp; Bean</p>
            <p className="text-[0.6875rem] font-semibold tracking-[0.14em] text-amber-50/60 uppercase">Kitchen</p>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="Kitchen sections">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.875rem] font-medium transition-colors",
                  isActive
                    ? "bg-amber-50/10 text-amber-50"
                    : "text-amber-50/60 hover:bg-amber-50/5 hover:text-amber-50",
                )
              }
            >
              <item.icon className="size-[18px]" aria-hidden />
              <span className="flex-1">{item.label}</span>
              {item.to === "/kitchen/requests" && pendingRequests > 0 && (
                <span
                  aria-label={`${String(pendingRequests)} pending requests`}
                  className="rounded-full bg-error px-2 py-0.5 text-[0.6875rem] font-bold text-white tabular-nums"
                >
                  {pendingRequests}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="space-y-2 p-4">
          <div className="rounded-xl bg-amber-50/5 p-3 text-[0.75rem] text-amber-50/70">
            <p className="font-semibold text-amber-50">{activeOrders} active orders</p>
            <p className="mt-0.5">on the pass right now</p>
          </div>
          <div className="flex items-center gap-2.5 rounded-xl bg-amber-50/5 p-3">
            <span
              className="flex size-8 shrink-0 items-center justify-center rounded-full bg-caramel-500/25 text-[0.75rem] font-bold text-amber-50"
              aria-hidden
            >
              {kitchen.staff!.name
                .split(" ")
                .map((w: string) => w[0])
                .join("")
                .slice(0, 2)}
            </span>
            <p className="min-w-0 flex-1 truncate text-[0.8125rem] font-semibold text-amber-50">{kitchen.staff!.name}</p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
          <div className="flex items-center gap-2 px-4 py-3 sm:gap-3 md:px-6">
            <div className="min-w-0 flex-1">
              <p className="type-label text-muted">
                Kitchen operations · {today} · <span className="tabular-nums">{clock}</span>
              </p>
              <p className="type-card-title truncate">Pass &amp; line · {kitchen.staff!.name}</p>
            </div>
            <span className="hidden items-center gap-1.5 rounded-full bg-success-bg px-3 py-1.5 text-[0.75rem] font-bold text-success sm:inline-flex">
              <span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden />
              Line open
            </span>
            <Link
              to="/kitchen/requests"
              aria-label={
                pendingRequests > 0 ? `Waiter requests, ${String(pendingRequests)} pending` : "Waiter requests"
              }
              className="relative flex size-10 shrink-0 items-center justify-center rounded-xl border border-border transition-colors hover:bg-cream-100"
            >
              <Bell className="size-4" aria-hidden />
              {pendingRequests > 0 && (
                <span
                  aria-hidden
                  className="absolute -top-1 -right-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-error px-1 text-[0.6875rem] font-bold text-white tabular-nums"
                >
                  {pendingRequests}
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => {
                logout();
              }}
              aria-label={`Sign out ${kitchen.staff!.name}`}
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border text-muted transition-colors hover:bg-error-bg hover:text-error"
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-4 pb-2 md:hidden" aria-label="Kitchen sections">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.8125rem] font-semibold whitespace-nowrap",
                    isActive ? "bg-espresso-700 text-amber-50" : "text-muted hover:text-foreground",
                  )
                }
              >
                <item.icon className="size-4" aria-hidden />
                {item.label}
                {item.to === "/kitchen/requests" && pendingRequests > 0 && (
                  <span
                    aria-hidden
                    className="rounded-full bg-error px-1.5 text-[0.6875rem] font-bold text-white tabular-nums"
                  >
                    {pendingRequests}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </header>
        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function KitchenLayout() {
  return (
    <KitchenProvider>
      <GuardedShell />
    </KitchenProvider>
  );
}
