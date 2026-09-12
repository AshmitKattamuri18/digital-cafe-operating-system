import { Link } from "react-router-dom";
import { ArrowRight, ChefHat, Coffee, CookingPot, Crown } from "lucide-react";
import { restaurant } from "../data/restaurant";
import { Card, CardContent } from "../components/ui/Card";

const areas = [
  {
    to: "/customer",
    icon: Coffee,
    title: "Customer",
    blurb: "Mobile-first menu, cart, orders and running bill — opened from the table QR.",
    accent: "bg-espresso-700 text-amber-50",
  },
  {
    to: "/kitchen",
    icon: CookingPot,
    title: "Kitchen",
    blurb: "Order queue, table status and waiter requests for the pass and line.",
    accent: "bg-caramel-500 text-espresso-900",
  },
  {
    to: "/owner",
    icon: Crown,
    title: "Owner",
    blurb: "Menu, orders, tables, expenses, QR codes and reports console.",
    accent: "bg-espresso-800 text-amber-50",
  },
];

export function LandingPage() {
  return (
    <div className="min-h-svh bg-background">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 py-10">
        <header className="flex flex-col items-start gap-4">
          <span className="flex size-14 items-center justify-center rounded-3xl bg-espresso-700 text-amber-50">
            <ChefHat className="size-7" aria-hidden />
          </span>
          <div>
            <p className="type-status text-caramel-600">Digital Café Operating System</p>
            <h1 className="type-page-title mt-1">{restaurant.name}</h1>
            <p className="type-body mt-2 max-w-xl text-muted">
              {restaurant.tagline} One café, three experiences — pick an area to preview its Phase 1 foundation.
            </p>
          </div>
        </header>

        <div className="grid gap-4 sm:grid-cols-3">
          {areas.map((a) => (
            <Link key={a.to} to={a.to} className="group rounded-2xl focus-visible:outline-2">
              <Card className="h-full transition-all group-hover:-translate-y-0.5 group-hover:shadow-lg">
                <CardContent className="flex h-full flex-col gap-3 pt-5">
                  <span className={`flex size-11 items-center justify-center rounded-2xl ${a.accent}`}>
                    <a.icon className="size-5" aria-hidden />
                  </span>
                  <p className="type-card-title text-lg">{a.title}</p>
                  <p className="type-body flex-1 text-muted">{a.blurb}</p>
                  <span className="inline-flex items-center gap-1 text-[0.875rem] font-semibold text-espresso-700">
                    Open preview{" "}
                    <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
                  </span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        <footer className="type-caption">
          {restaurant.address} · {restaurant.openingHours}
        </footer>
      </div>
    </div>
  );
}
