import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BookOpenText,
  ChartColumn,
  Coffee,
  LayoutDashboard,
  LogOut,
  QrCode,
  Receipt,
  ScrollText,
  Search,
  Table2,
  Users,
  Wallet,
} from 'lucide-react';
import { cn, formatDay } from '../lib/utils';
import { OwnerProvider, useOwner } from '../store/owner';
import { useAuth } from '../hooks/useAuth';

const nav = [
  { to: "/owner/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/owner/menu", label: "Menu", icon: BookOpenText },
  { to: "/owner/orders", label: "Orders", icon: ScrollText },
  { to: "/owner/tables", label: "Tables", icon: Table2 },
  { to: "/owner/sessions", label: "Sessions", icon: Users },
  { to: "/owner/bills", label: "Bills", icon: Receipt },
  { to: "/owner/expenses", label: "Expenses", icon: Wallet },
  { to: "/owner/qr", label: "QR Codes", icon: QrCode },
  { to: "/owner/reports", label: "Reports", icon: ChartColumn },
];

export function OwnerLayout() {
  const auth = useAuth();
  const owner = useOwner();
  const { pathname } = useLocation();

  // Real auth guard: require an OWNER-role JWT.
  if (!auth.authenticated || auth.role !== 'OWNER') {
    return <Navigate to="/owner/login" replace state={{ from: pathname }} />;
  }

  return (
    <OwnerProvider>
      <GuardedShell owner={owner} />
    </OwnerProvider>
  );
}

function GuardedShell({ owner }: { owner: ReturnType<typeof useOwner> }) {
  const { logout } = owner;
  const today = formatDay(new Date());
  return (
    <div className="flex min-h-svh bg-background">
      <aside
        className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r border-border bg-card lg:flex"
        aria-label="Owner navigation"
      >
        <div className="flex items-center gap-2.5 px-5 pt-6 pb-5">
          <span className="flex size-10 items-center justify-center rounded-2xl bg-espresso-700 text-amber-50">
            <Coffee className="size-5" aria-hidden />
          </span>
          <div>
            <p className="font-display text-base leading-tight font-semibold">Brew &amp; Bean</p>
            <p className="text-[0.6875rem] font-semibold tracking-[0.14em] text-muted uppercase">Owner console</p>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 px-3" aria-label="Management sections">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-[0.875rem] font-medium transition-colors",
                  isActive
                    ? "bg-espresso-700 text-amber-50 shadow-sm"
                    : "text-muted hover:bg-cream-100 hover:text-foreground",
                )
              }
            >
              <item.icon className="size-[18px]" aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-border p-4">
          <div className="flex items-center gap-3">
            <span
              className="flex size-9 shrink-0 items-center justify-center rounded-full bg-caramel-500/20 text-[0.8125rem] font-bold text-espresso-700"
              aria-hidden
            >
              {owner.staff!.name
                .split(" ")
                .map((w: string) => w[0])
                .join("")
                .slice(0, 2)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.875rem] font-semibold">{owner.staff!.name}</p>
              <p className="type-caption truncate">Owner · signed in</p>
            </div>
            <button
              type="button"
              onClick={() => {
                logout();
              }}
              aria-label="Sign out"
              className="flex size-9 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-error-bg hover:text-error"
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur">
          <div className="flex items-center gap-3 px-4 py-3 md:px-6">
            <div className="hidden min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-muted md:flex md:max-w-sm">
              <Search className="size-4 shrink-0" aria-hidden />
              <span className="truncate text-[0.875rem]">Search orders, items, tables…</span>
            </div>
            <div className="flex-1 md:hidden">
              <p className="type-label text-muted">Brew &amp; Bean · Owner · {today}</p>
            </div>
            <span className="hidden items-center gap-1.5 rounded-full bg-success-bg px-3 py-1.5 text-[0.75rem] font-bold text-success sm:inline-flex">
              <span className="size-1.5 rounded-full bg-current" aria-hidden />
              Café open
            </span>
            <Link
              to="/owner/dashboard"
              className="hidden items-center gap-1.5 rounded-xl border border-border px-3 py-2 text-[0.8125rem] font-medium transition-colors hover:border-espresso-500/60 md:inline-flex"
            >
              <Receipt className="size-4 text-muted" aria-hidden />
              {today} · Overview
            </Link>
            <button
              type="button"
              onClick={() => {
                logout();
              }}
              aria-label="Sign out"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border text-muted transition-colors hover:bg-error-bg hover:text-error lg:hidden"
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-4 pb-2 lg:hidden" aria-label="Management sections">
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
              </NavLink>
            ))}
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
