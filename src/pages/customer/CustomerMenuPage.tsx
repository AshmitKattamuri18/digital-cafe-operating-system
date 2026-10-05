import { useMemo, useEffect, useState } from "react";
import { Coffee, SearchX, TriangleAlert } from "lucide-react";
import type { MenuItem } from "../../types";
import { restaurant } from "../../data/restaurant";
import { useCustomerSession } from "../../hooks/useCustomerSession";
import { useCustomerMenu } from "../../hooks/useCustomerMenu";
import { ALL_CATEGORIES, MenuCategoryNav } from "../../components/customer/MenuCategoryNav";
import { MenuSearch } from "../../components/customer/MenuSearch";
import { DietFilter, type DietFilterValue } from "../../components/customer/DietFilter";
import { FoodGrid } from "../../components/customer/FoodGrid";
import { FoodDetailsSheet } from "../../components/customer/FoodDetailsSheet";
import { EmptyState, ErrorState } from "../../components/ui/States";
import { Skeleton } from "../../components/ui/Skeleton";

type LoadStatus = "loading" | "ready" | "error";

const matchesDiet = (item: MenuItem, diet: DietFilterValue): boolean => {
  if (diet === "all") return true;
  if (diet === "veg") return item.dietary !== "non_veg";
  return item.dietary === "non_veg";
};

/* Phase 2 customer menu: mock data → search → category → diet → grid.
   Cart / ordering arrive in later phases; this page stays read-only. */
export function CustomerMenuPage() {
  const { session } = useCustomerSession();
  const tableDisplay =
    session?.tableNumber
      ? String(session.tableNumber).padStart(2, "0")
      : null;
  const { categories: apiCategories, items: apiItems, loading: apiLoading, error: apiError, refetch } = useCustomerMenu();
  const [status, setStatus] = useState<LoadStatus>("loading");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>(ALL_CATEGORIES);
  const [diet, setDiet] = useState<DietFilterValue>("all");
  const [selected, setSelected] = useState<MenuItem | null>(null);

  useEffect(() => {
    if (!apiLoading && apiError) {
      setStatus("error");
    } else if (!apiLoading && !apiError) {
      setStatus("ready");
    }
  }, [apiLoading, apiError]);

  const counts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of apiItems) map[item.categoryId] = (map[item.categoryId] ?? 0) + 1;
    return map;
  }, [apiItems]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apiItems.filter((item) => {
      if (category !== ALL_CATEGORIES && item.categoryId !== category) return false;
      if (!matchesDiet(item, diet)) return false;
      if (!q) return true;
      const catName = apiCategories.find((c) => c.id === item.categoryId)?.name ?? "";
      return [item.name, item.description, catName, ...item.tags].some((f) => f.toLowerCase().includes(q));
    });
  }, [query, category, diet, apiItems, apiCategories]);

  const searching = query.trim().length > 0;

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label={`Welcome to ${restaurant.name}`}
        className="overflow-hidden rounded-3xl bg-espresso-800 px-5 py-6 text-amber-50"
      >
        <p className="type-status text-caramel-400">Welcome to {restaurant.name}</p>
        <h1 className="font-display mt-1 text-[1.65rem] leading-tight font-semibold">
          Freshly prepared food &amp; beverages{tableDisplay ? ` for Table ${tableDisplay}` : ""}
        </h1>
        <p className="mt-1 text-[0.875rem] text-amber-50/70">{restaurant.tagline}</p>
      </section>

      <div className="sticky top-[65px] z-20 -mx-4 bg-background/95 px-4 pt-2 pb-1 backdrop-blur">
        <MenuSearch value={query} onChange={setQuery} />
        <div className="mt-2">
          <MenuCategoryNav categories={apiCategories} counts={counts} value={category} onChange={setCategory} />
        </div>
        <div className="mt-1 pb-1">
          <DietFilter value={diet} onChange={setDiet} />
        </div>
      </div>

      <section aria-label="Menu items" aria-live="polite">
        {status === "loading" && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4" aria-label="Loading menu">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-border bg-card">
                <Skeleton className="aspect-[16/10] w-full rounded-none" />
                <div className="flex flex-col gap-2 p-3.5">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-full" />
                  <Skeleton className="h-8 w-full" />
                </div>
              </div>
            ))}
          </div>
        )}

        {status === "error" && (
          <ErrorState
            icon={TriangleAlert}
            title="Something went wrong"
            message="We couldn't load the menu. Check your connection and try again."
            actionLabel="Try again"
            onRetry={() => {
              refetch();
            }}
          />
        )}

        {status === "ready" && visible.length === 0 && searching && (
          <EmptyState
            icon={SearchX}
            title="No dishes found"
            message={`Nothing matches "${query.trim()}". Try another search or category.`}
            actionLabel="Clear search"
            onAction={() => {
              setQuery("");
            }}
          />
        )}

        {status === "ready" && visible.length === 0 && !searching && (
          <EmptyState
            icon={Coffee}
            title="No items in this view"
            message="Try a different category or dietary filter to see what's cooking."
          />
        )}

        {status === "ready" && visible.length > 0 && (
          <>
            <p className="type-caption mb-2" role="status">
              {visible.length} {visible.length === 1 ? "dish" : "dishes"}
              {searching ? ` for "${query.trim()}"` : ""}
            </p>
            <FoodGrid items={visible} onDetails={setSelected} />
          </>
        )}
      </section>

      <FoodDetailsSheet
        item={selected}
        onClose={() => {
          setSelected(null);
        }}
      />
    </div>
  );
}
