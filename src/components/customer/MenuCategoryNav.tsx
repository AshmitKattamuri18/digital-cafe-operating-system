import { useEffect, useRef } from "react";
import type { MenuCategory } from "../../types";
import { cn } from "../../lib/utils";

export const ALL_CATEGORIES = "all";

interface MenuCategoryNavProps {
  categories: MenuCategory[];
  counts: Record<string, number>;
  value: string;
  onChange: (value: string) => void;
}

/* Horizontally scrollable category tabs. `All` is pinned first, the active
   tab scrolls into view, arrow keys move between tabs. */
export function MenuCategoryNav({ categories, counts, value, onChange }: MenuCategoryNavProps) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    active?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [value]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const order = [ALL_CATEGORIES, ...categories.map((c) => c.id)];
    const i = order.indexOf(value);
    const next = e.key === "ArrowRight" ? order[(i + 1) % order.length] : order[(i - 1 + order.length) % order.length];
    onChange(next);
  };

  const tab = (id: string, label: string, count?: number) => {
    const active = id === value;
    return (
      <button
        key={id}
        type="button"
        role="tab"
        aria-selected={active}
        onClick={() => {
          onChange(id);
        }}
        className={cn(
          "flex shrink-0 snap-start items-center gap-1.5 rounded-full px-4 py-2 text-[0.8125rem] font-semibold whitespace-nowrap transition-all",
          active
            ? "bg-espresso-700 text-amber-50 shadow-sm"
            : "bg-card text-muted ring-1 ring-border ring-inset hover:text-foreground hover:ring-espresso-500/50",
        )}
      >
        {label}
        {typeof count === "number" && (
          <span
            aria-hidden
            className={cn(
              "rounded-full px-1.5 text-[0.6875rem] font-bold tabular-nums",
              active ? "bg-amber-50/20 text-amber-50" : "bg-cream-100 text-muted",
            )}
          >
            {count}
          </span>
        )}
      </button>
    );
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label="Menu categories"
      onKeyDown={onKeyDown}
      className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pt-1 pb-2"
    >
      {tab(ALL_CATEGORIES, "All")}
      {categories.map((c) => tab(c.id, c.name, counts[c.id] ?? 0))}
    </div>
  );
}
