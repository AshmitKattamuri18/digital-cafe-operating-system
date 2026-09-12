import { useState } from "react";
import { Clock, Coffee, Plus } from "lucide-react";
import type { DietaryTag, MenuItem } from "../../types";
import { cn, formatINR } from "../../lib/utils";
import { useCart } from "../../store/cart";
import { Badge } from "../ui/Badge";

export function VegMark({ dietary, className }: { dietary: DietaryTag; className?: string }) {
  const veg = dietary !== "non_veg";
  const label =
    dietary === "non_veg"
      ? "Non-vegetarian"
      : dietary === "vegan"
        ? "Vegan"
        : dietary === "egg"
          ? "Contains egg"
          : "Vegetarian";
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded border-2",
        veg ? "border-success text-success" : "border-error text-error",
        className,
      )}
    >
      <span aria-hidden className={cn("size-1.5 rounded-full bg-current", !veg && "rotate-45 rounded-none")} />
    </span>
  );
}

export function FoodImage({
  item,
  sizes,
  eager = false,
}: {
  item: Pick<MenuItem, "name" | "imageUrl">;
  sizes: string;
  eager?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  if (!item.imageUrl || failed) {
    return (
      <span
        className="flex h-full w-full items-center justify-center bg-cream-100 text-espresso-500"
        role="img"
        aria-label={`${item.name} photo unavailable`}
      >
        <Coffee className="size-8" aria-hidden />
      </span>
    );
  }
  return (
    <img
      src={item.imageUrl}
      alt={item.name}
      sizes={sizes}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      onError={() => {
        setFailed(true);
      }}
      className="h-full w-full object-cover"
    />
  );
}

interface FoodCardProps {
  item: MenuItem;
  onDetails: (item: MenuItem) => void;
}

export function FoodCard({ item, onDetails }: FoodCardProps) {
  const soldOut = !item.isAvailable;
  const { addItem } = useCart();
  return (
    <article
      aria-label={item.name}
      className={cn(
        "group flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-[0_1px_2px_rgb(42_25_11/0.05),0_4px_16px_-4px_rgb(42_25_11/0.1)] transition-all",
        !soldOut && "hover:-translate-y-0.5 hover:shadow-lg",
        soldOut && "opacity-90",
      )}
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-cream-100">
        <div className={cn(soldOut && "grayscale")}>
          <FoodImage item={item} sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" />
        </div>
        {item.badge && !soldOut && (
          <Badge variant="secondary" className="absolute top-2 left-2 shadow-sm">
            {item.badge}
          </Badge>
        )}
        {soldOut && (
          <span className="absolute inset-0 flex items-center justify-center bg-espresso-900/45">
            <span className="type-status rounded-full bg-card px-4 py-1.5 text-foreground shadow">Sold out</span>
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-1 p-3.5">
        <div className="flex items-start gap-1.5">
          <VegMark dietary={item.dietary} className="mt-1" />
          <h3 className="type-card-title min-w-0 flex-1">{item.name}</h3>
        </div>
        <p className="type-caption line-clamp-2">{item.description}</p>
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="type-price">{formatINR(item.price)}</span>
          <span className="type-caption inline-flex items-center gap-1">
            <Clock className="size-3.5" aria-hidden />
            {item.prepTimeMins} min
          </span>
        </div>
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            onClick={() => {
              onDetails(item);
            }}
            aria-label={soldOut ? `View details for ${item.name} (sold out)` : `View details for ${item.name}`}
            className={cn(
              "h-9 flex-1 rounded-xl text-[0.8125rem] font-semibold transition-colors",
              soldOut
                ? "bg-cream-100 text-muted hover:text-foreground"
                : "bg-cream-100 text-espresso-700 hover:bg-cream-200",
            )}
          >
            View details
          </button>
          {!soldOut && (
            <button
              type="button"
              onClick={() => {
                addItem(item, 1, "");
              }}
              aria-label={`Add one ${item.name} to cart`}
              className="flex h-9 flex-1 items-center justify-center gap-1 rounded-xl bg-espresso-700 text-[0.8125rem] font-semibold text-amber-50 transition-colors hover:bg-espresso-800"
            >
              <Plus className="size-4" aria-hidden />
              Add
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
